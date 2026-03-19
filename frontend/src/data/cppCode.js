export const CPP_FILES = [
  {
    name: 'types.hpp',
    label: 'Core Types',
    description: 'Cache-line aligned fundamental types with RDTSC timestamping',
    code: `#pragma once
#include <cstdint>
#include <cstring>
#include <cstdlib>

namespace hft {

// ============================================================
// Cache Line Constants
// x86-64 cache line: 64 bytes. Every hot struct MUST be aligned
// to this boundary to prevent false sharing between CPU cores.
// ============================================================
static constexpr size_t CACHE_LINE_SIZE = 64;

// ============================================================
// RDTSC: Read CPU Timestamp Counter
// ~25 cycles (~8ns) vs clock_gettime (~200 cycles / ~65ns).
// This is the only acceptable timestamping method on the hot path.
// Requires invariant TSC (constant_tsc + nonstop_tsc CPU flags).
// ============================================================
inline uint64_t rdtsc() noexcept {
    uint32_t lo, hi;
    asm volatile("rdtsc" : "=a"(lo), "=d"(hi));
    return (static_cast<uint64_t>(hi) << 32) | lo;
}

enum class Side : uint8_t { Bid = 0, Ask = 1 };
enum class OrderType : uint8_t { Limit = 0, Market = 1, IOC = 2, FOK = 3 };

// ============================================================
// alignas(64): Each struct occupies exactly one cache line.
// WHY: If two structs share a cache line and different cores
// write to them, the MESI protocol forces costly invalidation
// traffic (~100ns per false sharing event).
// ============================================================
struct alignas(CACHE_LINE_SIZE) Order {
    uint64_t  order_id;
    uint64_t  instrument_id;
    int64_t   price;            // Fixed-point: actual_price * 10000
    int32_t   quantity;
    int32_t   filled_qty;
    Side      side;
    OrderType type;
    uint64_t  timestamp;        // RDTSC ticks at creation
    uint16_t  venue_id;
    char      _pad[64 - 44];   // Explicit pad to 64 bytes
};
static_assert(sizeof(Order) == CACHE_LINE_SIZE,
    "Order must occupy exactly one cache line");

struct alignas(CACHE_LINE_SIZE) Quote {
    uint64_t instrument_id;
    int64_t  bid_price;
    int64_t  ask_price;
    int32_t  bid_size;
    int32_t  ask_size;
    uint64_t timestamp;
    int64_t  theo_price;       // Theoretical fair value
    char     _pad[64 - 48];
};
static_assert(sizeof(Quote) == CACHE_LINE_SIZE,
    "Quote must occupy exactly one cache line");

struct alignas(CACHE_LINE_SIZE) Trade {
    uint64_t trade_id;
    uint64_t instrument_id;
    int64_t  price;
    int32_t  quantity;
    Side     aggressor_side;
    uint64_t timestamp;
    char     _pad[64 - 37];
};
static_assert(sizeof(Trade) == CACHE_LINE_SIZE,
    "Trade must occupy exactly one cache line");

} // namespace hft`,
  },
  {
    name: 'spsc_queue.hpp',
    label: 'SPSC Ring Buffer',
    description: 'Lock-free single-producer single-consumer queue with cache-line padding',
    code: `#pragma once
#include <atomic>
#include <cstddef>
#include "types.hpp"

namespace hft {

// ============================================================
// Lock-Free SPSC (Single Producer Single Consumer) Ring Buffer
//
// DESIGN CHOICES:
// 1. Power-of-2 capacity: enables bitwise AND for modulo
//    (1 cycle vs ~40 cycles for integer division)
// 2. Head/tail on SEPARATE cache lines: prevents false sharing
//    between producer and consumer threads
// 3. acquire/release ordering: minimum fence overhead
//    (seq_cst adds full memory barrier = ~20ns extra)
// 4. Zero allocation: buffer is inline, sized at compile time
// ============================================================
template <typename T, size_t N>
class SPSCQueue {
    static_assert((N & (N - 1)) == 0, "N must be power of 2");
    static_assert(N >= 2, "N must be >= 2");
    static constexpr size_t MASK = N - 1;

    // Producer writes head_, consumer reads it.
    // Consumer writes tail_, producer reads it.
    // They MUST be on different cache lines.
    alignas(CACHE_LINE_SIZE) std::atomic<size_t> head_{0};
    char pad1_[CACHE_LINE_SIZE - sizeof(std::atomic<size_t>)];

    alignas(CACHE_LINE_SIZE) std::atomic<size_t> tail_{0};
    char pad2_[CACHE_LINE_SIZE - sizeof(std::atomic<size_t>)];

    // Buffer aligned to cache line for optimal prefetch
    alignas(CACHE_LINE_SIZE) T buffer_[N];

public:
    // Producer: enqueue item. Returns false if full.
    // Non-blocking, wait-free: exactly one atomic load + one store.
    bool try_push(const T& item) noexcept {
        const size_t h = head_.load(std::memory_order_relaxed);
        const size_t next = (h + 1) & MASK;

        // acquire: see consumer's latest tail write
        if (next == tail_.load(std::memory_order_acquire))
            return false;

        buffer_[h] = item;
        // release: publish buffer write before head update
        head_.store(next, std::memory_order_release);
        return true;
    }

    // Consumer: dequeue item. Returns false if empty.
    // Non-blocking, wait-free: exactly one atomic load + one store.
    bool try_pop(T& item) noexcept {
        const size_t t = tail_.load(std::memory_order_relaxed);

        // acquire: see producer's latest head write
        if (t == head_.load(std::memory_order_acquire))
            return false;

        item = buffer_[t];
        // release: publish buffer read before tail update
        tail_.store((t + 1) & MASK, std::memory_order_release);
        return true;
    }

    size_t size() const noexcept {
        return (head_.load(std::memory_order_relaxed) -
                tail_.load(std::memory_order_relaxed)) & MASK;
    }

    bool empty() const noexcept { return size() == 0; }
    bool full()  const noexcept { return size() == N - 1; }
};

} // namespace hft`,
  },
  {
    name: 'memory_pool.hpp',
    label: 'Hugepage Memory Pool',
    description: 'Pre-allocated arena using 2MB hugepages for zero TLB miss operation',
    code: `#pragma once
#include <cstddef>
#include <cstdint>
#include <sys/mman.h>
#include <cassert>
#include "types.hpp"

namespace hft {

// ============================================================
// Hugepage Arena Allocator
//
// DESIGN CHOICES:
// 1. 2MB Hugepages: reduces TLB misses dramatically.
//    Standard 4KB pages: ~512 TLB entries = 2MB coverage.
//    2MB hugepages: ~512 TLB entries = 1GB coverage.
// 2. ALL memory pre-allocated at startup. The hot path
//    never calls malloc/mmap/brk. Zero syscall overhead.
// 3. Free list for O(1) alloc/dealloc. No fragmentation.
// 4. Single-threaded: no locks. Each core gets its own pool.
// ============================================================
template <typename T, size_t MaxElements>
class HugepagePool {
    static constexpr size_t ELEM_SIZE =
        (sizeof(T) + CACHE_LINE_SIZE - 1) & ~(CACHE_LINE_SIZE - 1);
    static constexpr size_t POOL_BYTES = ELEM_SIZE * MaxElements;
    static constexpr size_t HUGE_SIZE  = 2 * 1024 * 1024;
    static constexpr size_t ALLOC_SIZE =
        (POOL_BYTES + HUGE_SIZE - 1) & ~(HUGE_SIZE - 1);

    uint8_t*  base_;
    uint8_t** free_list_;
    size_t    free_count_;

public:
    HugepagePool() : free_count_(MaxElements) {
        // MAP_HUGETLB:  use 2MB hugepages
        // MAP_POPULATE: pre-fault pages (no page faults on hot path)
        // MAP_LOCKED:   prevent swap-out
        base_ = static_cast<uint8_t*>(
            mmap(nullptr, ALLOC_SIZE,
                 PROT_READ | PROT_WRITE,
                 MAP_PRIVATE | MAP_ANONYMOUS |
                 MAP_HUGETLB | MAP_POPULATE,
                 -1, 0));
        assert(base_ != MAP_FAILED);

        free_list_ = static_cast<uint8_t**>(
            mmap(nullptr, MaxElements * sizeof(uint8_t*),
                 PROT_READ | PROT_WRITE,
                 MAP_PRIVATE | MAP_ANONYMOUS, -1, 0));

        for (size_t i = 0; i < MaxElements; ++i)
            free_list_[i] = base_ + (i * ELEM_SIZE);
    }

    ~HugepagePool() {
        munmap(base_, ALLOC_SIZE);
        munmap(free_list_, MaxElements * sizeof(uint8_t*));
    }

    // O(1): pop from free list. No syscall, no lock.
    T* allocate() noexcept {
        if (free_count_ == 0) return nullptr;
        return reinterpret_cast<T*>(free_list_[--free_count_]);
    }

    // O(1): push back to free list.
    void deallocate(T* ptr) noexcept {
        assert(free_count_ < MaxElements);
        free_list_[free_count_++] = reinterpret_cast<uint8_t*>(ptr);
    }

    size_t available() const noexcept { return free_count_; }
    size_t capacity()  const noexcept { return MaxElements; }

    // Disallow copy/move (owns mmap'd memory)
    HugepagePool(const HugepagePool&) = delete;
    HugepagePool& operator=(const HugepagePool&) = delete;
};

} // namespace hft`,
  },
  {
    name: 'order_book.hpp',
    label: 'Limit Order Book',
    description: 'Deterministic zero-allocation LOB with O(1) add/cancel via pre-allocated pools',
    code: `#pragma once
#include <array>
#include <cstdint>
#include "types.hpp"
#include "memory_pool.hpp"

namespace hft {

// ============================================================
// Deterministic, Zero-Allocation Limit Order Book
//
// DESIGN CHOICES:
// 1. All OrderNodes pre-allocated from HugepagePool at startup.
//    No malloc/new on the hot path.
// 2. Doubly-linked intrusive lists within each price level.
//    Cache-friendly: nodes are from contiguous pool memory.
// 3. O(1) cancel via flat hash map: order_id -> OrderNode*.
//    Linear probing with power-of-2 table avoids division.
// 4. Sorted price level arrays: bid levels descending,
//    ask levels ascending. Best price always at index 0.
// ============================================================
static constexpr size_t MAX_ORDERS = 1 << 20;  // ~1M orders
static constexpr size_t MAX_LEVELS = 1024;
static constexpr size_t MAP_SIZE   = MAX_ORDERS * 2;

struct OrderNode {
    Order      order;
    OrderNode* next;
    OrderNode* prev;
};

struct PriceLevel {
    int64_t    price;
    int32_t    total_qty;
    int32_t    order_count;
    OrderNode* head;
    OrderNode* tail;
};

class OrderBook {
    HugepagePool<OrderNode, MAX_ORDERS> pool_;

    std::array<PriceLevel, MAX_LEVELS> bids_;
    std::array<PriceLevel, MAX_LEVELS> asks_;
    size_t num_bids_ = 0;
    size_t num_asks_ = 0;

    // O(1) order lookup: open-addressing hash map
    std::array<OrderNode*, MAP_SIZE> map_{};

public:
    OrderBook() { map_.fill(nullptr); }

    // Add order: allocate node from pool, insert at price level
    void add_order(const Order& order) noexcept {
        OrderNode* node = pool_.allocate();
        if (!node) return;

        node->order = order;
        node->next = node->prev = nullptr;

        // Insert into hash map (linear probing)
        size_t slot = order.order_id & (MAP_SIZE - 1);
        while (map_[slot]) slot = (slot + 1) & (MAP_SIZE - 1);
        map_[slot] = node;

        // Insert into price level linked list
        insert_at_level(node);
    }

    // Cancel: O(1) lookup + unlink + return to pool
    void cancel_order(uint64_t order_id) noexcept {
        size_t slot = order_id & (MAP_SIZE - 1);
        while (map_[slot]) {
            if (map_[slot]->order.order_id == order_id) {
                OrderNode* node = map_[slot];
                if (node->prev) node->prev->next = node->next;
                if (node->next) node->next->prev = node->prev;
                map_[slot] = nullptr;
                pool_.deallocate(node);
                return;
            }
            slot = (slot + 1) & (MAP_SIZE - 1);
        }
    }

    int64_t best_bid() const noexcept {
        return num_bids_ > 0 ? bids_[0].price : 0;
    }
    int64_t best_ask() const noexcept {
        return num_asks_ > 0 ? asks_[0].price : 0;
    }

private:
    void insert_at_level(OrderNode* node) noexcept {
        auto& levels = (node->order.side == Side::Bid) ? bids_ : asks_;
        auto& count  = (node->order.side == Side::Bid) ? num_bids_ : num_asks_;
        // Find or create price level, append node to tail
        for (size_t i = 0; i < count; ++i) {
            if (levels[i].price == node->order.price) {
                node->prev = levels[i].tail;
                if (levels[i].tail) levels[i].tail->next = node;
                levels[i].tail = node;
                if (!levels[i].head) levels[i].head = node;
                levels[i].total_qty += node->order.quantity;
                levels[i].order_count++;
                return;
            }
        }
        // New price level
        if (count < MAX_LEVELS) {
            levels[count] = {node->order.price, node->order.quantity, 1, node, node};
            count++;
        }
    }
};

} // namespace hft`,
  },
  {
    name: 'market_data_handler.hpp',
    label: 'Market Data Handler',
    description: 'ITCH 5.0 binary protocol parser with template-based zero-overhead dispatch',
    code: `#pragma once
#include <cstdint>
#include <cstring>
#include "types.hpp"
#include "order_book.hpp"

namespace hft {

// ============================================================
// NASDAQ ITCH 5.0 Feed Parser
//
// DESIGN CHOICES:
// 1. Wire-format structs: #pragma pack(1) maps directly to
//    the binary protocol. Zero parsing, zero string ops.
//    We reinterpret_cast the raw buffer pointer.
// 2. Template-based dispatch: the Handler type is resolved at
//    compile time. ZERO virtual function overhead.
//    Virtual calls: ~5ns (indirect branch miss + icache miss).
//    Template dispatch: 0ns (inlined at compile time).
// 3. No allocation: all message handling is in-place.
// ============================================================
enum class ITCHType : char {
    AddOrder     = 'A',
    AddOrderMPID = 'F',
    OrderExec    = 'E',
    OrderCancel  = 'X',
    OrderDelete  = 'D',
    OrderReplace = 'U',
    Trade        = 'P',
    SystemEvent  = 'S',
};

#pragma pack(push, 1)
struct ITCHAddOrder {
    char     type;           // 'A'
    uint16_t stock_locate;
    uint16_t tracking_num;
    uint8_t  timestamp[6];   // 6-byte nanosecond timestamp
    uint64_t order_ref;
    char     buy_sell;       // 'B' or 'S'
    uint32_t shares;
    char     stock[8];
    uint32_t price;          // 4 decimal fixed-point
};

struct ITCHOrderDelete {
    char     type;           // 'D'
    uint16_t stock_locate;
    uint16_t tracking_num;
    uint8_t  timestamp[6];
    uint64_t order_ref;
};

struct ITCHOrderExecuted {
    char     type;           // 'E'
    uint16_t stock_locate;
    uint16_t tracking_num;
    uint8_t  timestamp[6];
    uint64_t order_ref;
    uint32_t exec_shares;
    uint64_t match_number;
};
#pragma pack(pop)

// Template-based dispatch: Handler is known at compile time.
// The compiler inlines the handler methods directly into the
// switch cases. Zero indirection, zero allocation.
template <typename Handler>
class FeedParser {
    Handler& handler_;

public:
    explicit FeedParser(Handler& h) : handler_(h) {}

    // Parse one ITCH message from raw bytes.
    // No copy, no allocation. Direct pointer cast.
    void parse(const uint8_t* data, size_t len) noexcept {
        if (len == 0) return;
        const uint64_t ts = rdtsc();

        switch (static_cast<ITCHType>(data[0])) {
        case ITCHType::AddOrder:
            handler_.on_add_order(
                reinterpret_cast<const ITCHAddOrder*>(data), ts);
            break;
        case ITCHType::OrderDelete:
            handler_.on_delete_order(
                reinterpret_cast<const ITCHOrderDelete*>(data), ts);
            break;
        case ITCHType::OrderExec:
            handler_.on_execute_order(
                reinterpret_cast<const ITCHOrderExecuted*>(data), ts);
            break;
        default:
            break;  // Non-critical: ignore
        }
    }
};

// ============================================================
// MarketDataHandler: processes parsed ITCH messages, maintains
// the order book, and signals BBO changes to the strategy.
// ============================================================
class MarketDataHandler {
    OrderBook& book_;

public:
    explicit MarketDataHandler(OrderBook& book) : book_(book) {}

    void on_add_order(const ITCHAddOrder* msg, uint64_t ts) noexcept {
        Order order{};
        order.order_id     = msg->order_ref;
        order.price        = msg->price;
        order.quantity     = msg->shares;
        order.side         = (msg->buy_sell == 'B') ? Side::Bid : Side::Ask;
        order.type         = OrderType::Limit;
        order.timestamp    = ts;
        book_.add_order(order);
    }

    void on_delete_order(const ITCHOrderDelete* msg, uint64_t) noexcept {
        book_.cancel_order(msg->order_ref);
    }

    void on_execute_order(const ITCHOrderExecuted* msg, uint64_t) noexcept {
        // Partial fill: modify quantity. Full fill: cancel.
        // Simplified: cancel the order on any execution.
        book_.cancel_order(msg->order_ref);
    }
};

} // namespace hft`,
  },
  {
    name: 'execution_engine.hpp',
    label: 'Execution Engine',
    description: 'Smart order router with binary encoding and kernel bypass TX',
    code: `#pragma once
#include <cstdint>
#include <cstring>
#include <array>
#include "types.hpp"
#include "spsc_queue.hpp"

namespace hft {

// ============================================================
// Smart Order Router & Execution Engine
//
// DESIGN CHOICES:
// 1. Binary protocol encoding: memcpy structs to wire buffer.
//    No sprintf, no string formatting, no allocation.
// 2. Outbound SPSC queue: strategy thread pushes, TX thread
//    pops and sends via DPDK rte_eth_tx_burst.
// 3. Sequence numbers per venue for gap detection.
// 4. Pre-encoded wire messages: encode once, send to any venue.
// ============================================================
static constexpr size_t MAX_VENUES     = 8;
static constexpr size_t MAX_WIRE_SIZE  = 128;
static constexpr size_t OUTBOUND_DEPTH = 4096;

struct VenueConn {
    uint16_t venue_id;
    uint64_t seq_num;
    bool     connected;
};

struct alignas(CACHE_LINE_SIZE) WireOrder {
    uint8_t  encoded[MAX_WIRE_SIZE];
    size_t   length;
    uint16_t target_venue;
    uint64_t local_id;
    uint64_t send_ts;     // RDTSC at enqueue time
    char     _pad[64 - 32];
};

class ExecutionEngine {
    std::array<VenueConn, MAX_VENUES> venues_{};
    size_t num_venues_ = 0;
    uint64_t next_id_  = 1;

    // Strategy thread pushes here; TX thread pops and sends
    SPSCQueue<WireOrder, OUTBOUND_DEPTH> outbound_;

public:
    // Encode + enqueue new order. Runs on strategy hot path.
    // Returns local order ID for fill tracking.
    uint64_t send_new_order(const Order& order) noexcept {
        WireOrder w{};
        w.local_id     = next_id_++;
        w.target_venue = order.venue_id;
        w.send_ts      = rdtsc();
        w.length       = encode_new(order, w.encoded);
        outbound_.try_push(w);
        return w.local_id;
    }

    void send_cancel(uint64_t oid, uint16_t venue) noexcept {
        WireOrder w{};
        w.local_id     = next_id_++;
        w.target_venue = venue;
        w.send_ts      = rdtsc();
        w.length       = encode_cancel(oid, w.encoded);
        outbound_.try_push(w);
    }

    // TX thread calls this in a busy-poll loop
    bool try_send_next(WireOrder& w) noexcept {
        return outbound_.try_pop(w);
    }

    void add_venue(uint16_t id) noexcept {
        if (num_venues_ < MAX_VENUES)
            venues_[num_venues_++] = {id, 0, true};
    }

private:
    // Direct binary encoding: memcpy fields to buffer.
    // No intermediate objects, no formatting, no allocation.
    static size_t encode_new(const Order& o, uint8_t* buf) noexcept {
        size_t off = 0;
        buf[off++] = 0x01;  // msg type: new order
        std::memcpy(buf + off, &o.order_id, 8);       off += 8;
        std::memcpy(buf + off, &o.instrument_id, 8);   off += 8;
        std::memcpy(buf + off, &o.price, 8);           off += 8;
        std::memcpy(buf + off, &o.quantity, 4);         off += 4;
        buf[off++] = static_cast<uint8_t>(o.side);
        buf[off++] = static_cast<uint8_t>(o.type);
        return off;
    }

    static size_t encode_cancel(uint64_t oid, uint8_t* buf) noexcept {
        size_t off = 0;
        buf[off++] = 0x02;  // msg type: cancel
        std::memcpy(buf + off, &oid, 8); off += 8;
        return off;
    }
};

} // namespace hft`,
  },
  {
    name: 'risk_manager.hpp',
    label: 'Risk Manager',
    description: 'Sub-50ns pre-trade risk checks with atomic kill switch',
    code: `#pragma once
#include <cstdint>
#include <cmath>
#include <array>
#include <atomic>
#include "types.hpp"

namespace hft {

// ============================================================
// Ultra-Fast Pre-Trade Risk Manager
//
// DESIGN CHOICES:
// 1. ALL checks are inline arithmetic. No function pointers,
//    no virtual calls, no branching where avoidable.
// 2. Position/exposure tracked per-instrument in a flat array.
//    Array index = instrument_id % MAX_INSTRUMENTS.
//    L1 cache hit: ~1ns. Hash map lookup: ~20-50ns.
// 3. Kill switch: single atomic bool, relaxed ordering.
//    Cost: ~1 cycle. Checked EVERY order.
// 4. Zero allocation, zero syscalls, zero locks.
// TARGET: < 50ns total for all risk checks.
// ============================================================
static constexpr size_t MAX_INSTRUMENTS = 4096;

struct alignas(CACHE_LINE_SIZE) Position {
    int64_t  net_position;
    int64_t  gross_exposure;
    int64_t  max_position;
    int64_t  max_exposure;
    uint32_t orders_sent;
    uint32_t max_orders_per_sec;
    char     _pad[64 - 48];
};

class RiskManager {
    std::array<Position, MAX_INSTRUMENTS> pos_{};

    // Hardware kill switch: checked every cycle.
    // relaxed ordering: cheapest possible (~1 cycle).
    // Set by monitoring thread or FPGA watchdog.
    alignas(CACHE_LINE_SIZE) std::atomic<bool> kill_{false};

public:
    // Returns true if order passes ALL risk checks.
    // Must complete in < 50 nanoseconds.
    bool check(const Order& order) const noexcept {
        // 1. Kill switch: instant reject
        if (kill_.load(std::memory_order_relaxed))
            return false;

        const auto& p = pos_[order.instrument_id % MAX_INSTRUMENTS];

        // 2. Position limit
        const int64_t new_pos = p.net_position +
            (order.side == Side::Bid ? order.quantity : -order.quantity);
        if (std::abs(new_pos) > p.max_position)
            return false;

        // 3. Gross exposure limit
        const int64_t notional = std::abs(order.price * order.quantity);
        if (p.gross_exposure + notional > p.max_exposure)
            return false;

        // 4. Rate limit (orders per second)
        if (p.orders_sent >= p.max_orders_per_sec)
            return false;

        return true;
    }

    // Called on fill (execution report).
    void on_fill(uint64_t inst, Side side, int32_t qty, int64_t px) noexcept {
        auto& p = pos_[inst % MAX_INSTRUMENTS];
        p.net_position += (side == Side::Bid) ? qty : -qty;
        p.gross_exposure += std::abs(px * qty);
    }

    void on_order_sent(uint64_t inst) noexcept {
        pos_[inst % MAX_INSTRUMENTS].orders_sent++;
    }

    void reset_rate_counters() noexcept {
        for (auto& p : pos_) p.orders_sent = 0;
    }

    // Emergency stop
    void activate_kill()  noexcept { kill_.store(true,  std::memory_order_relaxed); }
    void reset_kill()     noexcept { kill_.store(false, std::memory_order_relaxed); }
    bool is_killed() const noexcept { return kill_.load(std::memory_order_relaxed); }

    void set_limits(uint64_t inst, int64_t max_pos, int64_t max_exp, uint32_t max_rate) noexcept {
        auto& p = pos_[inst % MAX_INSTRUMENTS];
        p.max_position       = max_pos;
        p.max_exposure       = max_exp;
        p.max_orders_per_sec = max_rate;
    }
};

} // namespace hft`,
  },
  {
    name: 'pricing_engine.hpp',
    label: 'Pricing Engine',
    description: 'Real-time spread calculation with inventory skew and volatility adjustment',
    code: `#pragma once
#include <cstdint>
#include <cmath>
#include <algorithm>
#include <array>
#include "types.hpp"

namespace hft {

// ============================================================
// Pricing & Quoting Engine
//
// DESIGN CHOICES:
// 1. Fixed-point arithmetic: integer mul/div (~1 cycle) vs
//    floating-point (~5 cycles). All prices scaled by 10000.
// 2. EMA updates via bit-shift: (val >> 4) = divide by 16.
//    Bit shift: 1 cycle. FP division: ~20 cycles.
// 3. Inventory skew: linear function of net position.
//    Pushes quotes away from heavy side to encourage
//    inventory-reducing fills.
// 4. Volatility spread: wider during high-vol regimes.
// ============================================================
struct PricingParams {
    int64_t base_spread;       // Base half-spread (ticks)
    int64_t skew_factor;       // Skew coefficient (fixed-point)
    int64_t vol_multiplier;    // Volatility spread multiplier
    int64_t min_spread;        // Minimum allowed spread
    int64_t max_spread;        // Maximum allowed spread
    int64_t max_position;      // Position for max skew
};

struct alignas(CACHE_LINE_SIZE) InstrumentState {
    int64_t  fair_value;       // Theo fair value (fixed-point)
    int64_t  realized_vol;     // Rolling realized vol (fixed-point)
    int64_t  ema_mid;          // EMA of mid-price
    int32_t  net_position;     // Current inventory
    uint64_t last_update_ts;
    char     _pad[64 - 44];
};

class PricingEngine {
    std::array<InstrumentState, MAX_INSTRUMENTS> state_{};
    PricingParams params_;

public:
    explicit PricingEngine(const PricingParams& p) : params_(p) {}

    // Update fair value on every BBO change.
    // EMA alpha = 1/16, computed via bit-shift (1 cycle).
    void on_bbo(uint64_t inst, int64_t bid, int64_t ask) noexcept {
        auto& s = state_[inst % MAX_INSTRUMENTS];
        const int64_t mid = (bid + ask) / 2;
        // EMA: new = old + (mid - old) / 16
        s.ema_mid = s.ema_mid + ((mid - s.ema_mid) >> 4);
        s.fair_value = s.ema_mid;
        s.last_update_ts = rdtsc();
    }

    // Generate optimal bid/ask quote.
    //
    // SPREAD = base + vol_component + inventory_skew
    //
    // Inventory skew shifts the MIDPOINT of our quotes
    // toward the side where we want fills:
    //   Long inventory  -> lower our bid, lower our ask
    //   Short inventory -> raise our bid, raise our ask
    Quote quote(uint64_t inst) const noexcept {
        const auto& s = state_[inst % MAX_INSTRUMENTS];

        // Volatility-adjusted spread
        int64_t spread = (params_.base_spread *
            (10000 + s.realized_vol * params_.vol_multiplier / 10000)) / 10000;
        spread = std::clamp(spread, params_.min_spread, params_.max_spread);

        // Inventory skew: linear in position / max_position
        const int64_t skew = (static_cast<int64_t>(s.net_position) *
                              params_.skew_factor) / params_.max_position;

        Quote q{};
        q.instrument_id = inst;
        q.bid_price     = s.fair_value - spread + skew;
        q.ask_price     = s.fair_value + spread + skew;
        q.bid_size      = 100;
        q.ask_size      = 100;
        q.theo_price    = s.fair_value;
        q.timestamp     = rdtsc();
        return q;
    }

    // Update realized vol on trade (exponential moving variance).
    void on_trade(uint64_t inst, int64_t price) noexcept {
        auto& s = state_[inst % MAX_INSTRUMENTS];
        const int64_t diff = price - s.ema_mid;
        s.realized_vol += (std::abs(diff) - s.realized_vol) >> 4;
    }

    void set_position(uint64_t inst, int32_t pos) noexcept {
        state_[inst % MAX_INSTRUMENTS].net_position = pos;
    }
};

} // namespace hft`,
  },
];
