export const SECTION_META = {
  overview: {
    title: 'SYSTEM ARCHITECTURE',
    subtitle: 'HFT-01 // LOCK-FREE PIPELINE',
    description: 'End-to-end signal-to-execution pipeline designed for deterministic sub-microsecond latency. Every component on the critical path is lock-free, zero-allocation, and pinned to an isolated CPU core.',
  },
  marketData: {
    title: 'MARKET DATA INGESTION',
    subtitle: 'NASDAQ ITCH 5.0 // CME MDP3 // BINARY PROTOCOL',
    description: 'The market data pipeline is the first and most latency-critical component. Raw exchange feeds are received via kernel bypass networking (DPDK/ef_vi), parsed using a zero-allocation binary decoder, and fed into a deterministic Limit Order Book. Every nanosecond saved here propagates through the entire signal chain.',
    keyPoints: [
      'Kernel bypass via DPDK/ef_vi: packets move from NIC to user-space via DMA, bypassing the entire OS network stack. Eliminates ~10-50us of kernel overhead per packet.',
      'Binary protocol parsing: wire-format structs map byte-for-byte to ITCH messages. reinterpret_cast replaces parsing. Zero copy, zero allocation.',
      'Template-based dispatch: compile-time polymorphism eliminates virtual function overhead (~5ns per indirect call). The compiler inlines handler methods directly.',
      'Deterministic LOB: all order nodes pre-allocated from hugepage pool. O(1) add/cancel via intrusive linked lists and flat hash map lookup.',
    ],
  },
  execution: {
    title: 'ORDER EXECUTION ENGINE',
    subtitle: 'SMART ORDER ROUTER // BINARY ENCODING // DPDK TX',
    description: 'The execution engine receives approved orders from the risk manager and routes them to the optimal venue. Orders are encoded in binary format (direct memcpy, no string formatting) and transmitted via kernel bypass networking for minimal wire-to-wire delay.',
    keyPoints: [
      'Binary encoding: order fields are memcpy\'d directly into the wire buffer. No sprintf, no JSON, no FIX string formatting on the hot path.',
      'SPSC outbound queue: strategy thread pushes encoded orders, TX thread pops and sends via DPDK rte_eth_tx_burst. Zero contention.',
      'Sequence number tracking: per-venue sequence numbers for gap detection, replay, and recovery.',
      'Multi-venue routing: orders can be simultaneously sent to exchanges, dark pools, and alternative venues.',
    ],
  },
  risk: {
    title: 'REAL-TIME RISK MANAGEMENT',
    subtitle: 'PRE-TRADE CHECKS // KILL SWITCH // < 50ns TARGET',
    description: 'Pre-trade risk checks are integrated directly into the critical path as inline, branchless validations. The entire risk check pipeline must complete in under 50 nanoseconds. A hardware-level kill switch can halt all trading in a single CPU cycle.',
    keyPoints: [
      'Kill switch: single atomic<bool> with relaxed ordering. Checked every order at ~1 cycle cost. Can be triggered by monitoring thread or FPGA watchdog.',
      'Position limits: per-instrument net position tracked in flat array. Array lookup by instrument_id is L1-cache friendly (~1ns).',
      'Gross exposure: running notional exposure tracked per instrument. Hard limit prevents runaway losses.',
      'Rate limiting: per-instrument order count per second. Prevents exchange-imposed rate violations and self-inflicted message storms.',
    ],
  },
  pricing: {
    title: 'PRICING & QUOTING LOGIC',
    subtitle: 'SPREAD CALCULATION // INVENTORY SKEW // VOLATILITY SURFACE',
    description: 'The pricing engine calculates theoretical fair values and optimal bid/ask spreads in real-time. It uses fixed-point arithmetic, EMA-based fair value estimation, inventory skew adjustment, and volatility-responsive spread widening. The ML volatility strategy (Python) feeds regime detection signals into the C++ pricing core.',
    keyPoints: [
      'Fixed-point arithmetic: all prices scaled by 10000. Integer operations (~1 cycle) replace floating-point (~5 cycles) on the hot path.',
      'EMA via bit-shift: exponential moving average computed as (new - old) >> 4. One cycle vs 20 cycles for floating-point division.',
      'Inventory skew: linear function of net position. Positive inventory shifts quotes down to encourage selling. Negative shifts quotes up.',
      'Volatility spread: realized vol tracked via exponential moving variance. Spreads widen automatically in high-volatility regimes.',
      'ML integration: Python-based RandomForest model provides regime classification signals via shared memory or IPC.',
    ],
  },
  optimization: {
    title: 'EXTREME LATENCY OPTIMIZATION',
    subtitle: 'EVERY NANOSECOND COUNTS',
    description: 'These are the hardware and software techniques employed to minimize latency across the entire signal-to-execution pipeline.',
  },
  codeLab: {
    title: 'C++ IMPLEMENTATION',
    subtitle: 'PRODUCTION-READY HEADERS // CRITICAL PATH CODE',
    description: 'Browse the annotated C++ headers implementing the core critical path. Each file demonstrates specific low-latency programming patterns.',
  },
  analysis: {
    title: 'ARCHITECTURE ANALYSIS',
    subtitle: 'EVENT-DRIVEN vs LOCK-FREE PIPELINE',
    description: 'Why older event-driven models fail at scale, and how the modern lock-free pipeline eliminates those bottlenecks.',
  },
};

export const ANALYSIS_DATA = {
  old: {
    title: 'Event-Driven Architecture',
    subtitle: 'Traditional approach - multiple sources of non-deterministic latency',
    problems: [
      'Kernel network stack adds 10-50us per packet due to context switches, interrupt handling, and buffer copies through multiple kernel layers.',
      'Mutex contention: threads block waiting for shared state. Each lock acquisition costs ~100ns minimum, with unbounded worst-case under contention.',
      'Dynamic allocation: malloc/free on the hot path causes 200ns+ jitter from heap management, fragmentation, and potential page faults.',
      'Event queue overhead: virtual dispatch per event, heap allocation for event objects, and cache-unfriendly pointer chasing.',
      'False sharing: shared mutable state accessed by multiple threads causes constant cache-line invalidation traffic between cores.',
      'Non-deterministic latency: garbage collection pauses, page faults, and OS scheduler interference make performance unpredictable.',
    ],
  },
  new: {
    title: 'Lock-Free Pipeline',
    subtitle: 'Modern architecture - deterministic, bounded latency',
    solutions: [
      'Kernel bypass (DPDK/ef_vi): packets delivered from NIC to user-space in <100ns via DMA. Zero kernel involvement.',
      'SPSC ring buffers: lock-free, wait-free data passing between threads. Bounded latency: <50ns per transfer.',
      'Hugepage memory pools: all memory pre-allocated at startup from 2MB hugepages. Zero allocation, zero TLB misses on hot path.',
      'Single-threaded hot path: strategy/pricing/risk on one isolated core. No context switches, no cache misses, no lock contention.',
      'Cache-line alignment (alignas(64)): every hot struct on its own cache line. Zero false sharing between cores.',
      'CPU isolation (isolcpus): dedicated cores removed from OS scheduler. No interrupts, no competing processes.',
    ],
  },
  comparison: [
    { metric: 'Tick-to-Trade Latency', old: '50-100 us', new: '0.3-2 us', improvement: '50-100x' },
    { metric: 'Message Throughput', old: '500K msg/s', new: '4.2M msg/s', improvement: '8x' },
    { metric: 'Latency Jitter (p99-p50)', old: '40+ us', new: '< 1 us', improvement: '40x' },
    { metric: 'Hot Path Allocations', old: 'malloc per event', new: 'Zero', improvement: 'Eliminated' },
    { metric: 'Lock Contention', old: 'Mutex/Spinlock', new: 'Lock-Free SPSC', improvement: 'Eliminated' },
    { metric: 'Network Stack', old: 'Kernel TCP/UDP', new: 'DPDK User-Space', improvement: '100x' },
    { metric: 'Memory Model', old: 'Heap (variable)', new: 'Hugepages (fixed)', improvement: 'Deterministic' },
    { metric: 'Context Switches', old: 'OS-scheduled', new: 'Zero (isolcpus)', improvement: 'Eliminated' },
    { metric: 'TLB Misses', old: 'Frequent (4KB pages)', new: 'Near-zero (2MB)', improvement: '~500x coverage' },
  ],
};

export const OPTIMIZATIONS = [
  {
    title: 'Kernel Bypass (DPDK/ef_vi)',
    latency: '< 100ns per packet',
    color: '#00E5FF',
    description: 'DPDK and Solarflare ef_vi bypass the OS kernel entirely. Packets are DMA\'d directly from the NIC to user-space hugepage memory. This eliminates context switches (~5us), interrupt handling (~2us), and buffer copies through kernel layers (~10us).',
    codeSnippet: '// DPDK: poll mode driver in user-space\nrte_eth_rx_burst(port_id, queue_id, mbufs, burst_size);\n// ef_vi: Solarflare zero-copy API\nef_vi_receive(&vi, &ev, 1);',
  },
  {
    title: 'Lock-Free SPSC Queues',
    latency: '< 50ns per transfer',
    color: '#BD00FF',
    description: 'Single-Producer Single-Consumer ring buffers pass data between threads with zero mutex contention. Head and tail pointers are on separate cache lines to prevent false sharing. Acquire/release memory ordering provides the minimum necessary fence overhead.',
    codeSnippet: '// Producer: one atomic store\nhead_.store(next, std::memory_order_release);\n// Consumer: one atomic load\nif (t == head_.load(std::memory_order_acquire))\n    return false; // empty',
  },
  {
    title: '2MB Hugepage Memory',
    latency: 'Eliminates TLB misses',
    color: '#00FF94',
    description: 'All hot-path memory is pre-allocated from 2MB hugepages at startup. Standard 4KB pages give ~2MB TLB coverage (512 entries). With 2MB hugepages, the same 512 TLB entries cover ~1GB. MAP_POPULATE pre-faults pages to prevent page faults on the hot path.',
    codeSnippet: 'mmap(nullptr, size,\n     PROT_READ | PROT_WRITE,\n     MAP_PRIVATE | MAP_ANONYMOUS |\n     MAP_HUGETLB | MAP_POPULATE,\n     -1, 0);',
  },
  {
    title: 'Cache-Line Alignment',
    latency: 'Prevents ~100ns false sharing',
    color: '#FFB800',
    description: 'Every hot struct is padded to exactly 64 bytes (one cache line) using alignas(64). This prevents false sharing: when two cores write to adjacent memory on the same cache line, the MESI coherence protocol forces costly invalidation traffic (~100ns per event).',
    codeSnippet: 'struct alignas(64) Order {\n    uint64_t order_id;\n    int64_t  price;\n    // ... fields ...\n    char _pad[64 - sizeof_fields];\n};\nstatic_assert(sizeof(Order) == 64);',
  },
  {
    title: 'CPU Core Isolation',
    latency: 'Zero context switches',
    color: '#FF0055',
    description: 'Critical threads are pinned to isolated CPU cores (isolcpus kernel parameter). The OS scheduler never places other processes on these cores. Combined with IRQ affinity, this guarantees zero context switches and warm L1/L2 caches at all times.',
    codeSnippet: '// Boot param: isolcpus=2,3\n// Pin thread to core 2:\ncpu_set_t cpuset;\nCPU_ZERO(&cpuset);\nCPU_SET(2, &cpuset);\npthread_setaffinity_np(thread, sizeof(cpuset), &cpuset);',
  },
  {
    title: 'Zero-Allocation Hot Path',
    latency: 'No malloc/free overhead',
    color: '#00FF94',
    description: 'Every object used on the critical path (orders, messages, book nodes) is pre-allocated from fixed-size pools at startup. The hot path never calls malloc, new, or any system allocator. Free-list pools provide O(1) alloc/dealloc without locks or syscalls.',
    codeSnippet: '// O(1) allocate: pop from free list\nT* allocate() noexcept {\n    if (free_count_ == 0) return nullptr;\n    return reinterpret_cast<T*>(\n        free_list_[--free_count_]);\n}',
  },
];
