export const DIAGRAMS = {
  SYSTEM_OVERVIEW: `graph LR
    NIC[NIC Solarflare] -->|Kernel Bypass| DPDK[DPDK / ef_vi]
    DPDK -->|DMA to Hugepages| Q1[SPSC Queue]
    Q1 -->|Lock-Free| MD[Market Data Handler]
    MD -->|Parse ITCH 5.0| LOB[Limit Order Book]
    LOB -->|BBO Update| Q2[SPSC Queue]
    Q2 -->|Lock-Free| SE[Strategy Engine]
    SE -->|Inline Call| PE[Pricing Engine]
    PE -->|Inline Call| RM[Risk Manager]
    RM -->|Approved| EE[Execution Engine]
    EE -->|Kernel Bypass TX| TX[NIC Outbound]`,

  THREAD_ARCHITECTURE: `graph TB
    subgraph C0[CPU Core 0 - isolcpus]
        MD[Market Data Thread]
        LOB[Order Book Update]
    end
    subgraph C1[CPU Core 1 - isolcpus]
        ST[Strategy Thread]
        PR[Pricing + Risk]
        EX[Execution Encode]
    end
    subgraph HP[2MB Hugepage Memory Region]
        A1[Order Book Arena 256MB]
        A2[Message Pool 64MB]
        A3[Order Pool 128MB]
    end
    MD -->|SPSC Ring Buffer| ST
    C0 -.->|Pre-allocated at startup| HP
    C1 -.->|Pre-allocated at startup| HP`,

  MARKET_DATA_FLOW: `graph TD
    NIC[Network Interface Card] -->|Raw Ethernet Frames| PMD[DPDK Poll Mode Driver]
    PMD -->|Zero-Copy DMA| BUF[Hugepage Packet Buffer]
    BUF -->|Binary Cast| PARSER[ITCH 5.0 Template Parser]
    PARSER -->|AddOrder A| LOB[Limit Order Book]
    PARSER -->|DeleteOrder D| LOB
    PARSER -->|ExecuteOrder E| LOB
    PARSER -->|ReplaceOrder U| LOB
    LOB -->|BBO Change Detected| SIG[Signal to Strategy]
    SIG -->|SPSC Queue Push| STRAT[Strategy Thread]`,

  EXECUTION_FLOW: `graph LR
    SE[Strategy Engine] -->|New Quote| RM[Risk Manager]
    RM --> PC{Position OK?}
    PC -->|Yes| RC{Rate Limit OK?}
    PC -->|No| REJ1[REJECT]
    RC -->|Yes| EE[Execution Engine]
    RC -->|No| REJ2[THROTTLE]
    EE -->|Route| V1[Exchange A]
    EE -->|Route| V2[Exchange B]
    EE -->|Route| V3[Dark Pool]`,

  RISK_FLOW: `graph TD
    ORD[Incoming Order] --> KS{Kill Switch Active?}
    KS -->|YES| HALT[HALT ALL TRADING]
    KS -->|NO| PL{Position Limit}
    PL -->|EXCEEDED| R1[Reject: Position]
    PL -->|OK| EX{Exposure Check}
    EX -->|EXCEEDED| R2[Reject: Exposure]
    EX -->|OK| RL{Rate Limit}
    RL -->|EXCEEDED| R3[Reject: Rate]
    RL -->|OK| PASS[APPROVED - Send to Execution]`,

  NEW_ARCHITECTURE_COMPACT: `graph TD
    NIC[NIC Solarflare] -->|Kernel Bypass| DPDK[DPDK / ef_vi]
    DPDK -->|DMA Hugepages| MD[Market Data Handler]
    MD -->|SPSC Queue| ST[Strategy Engine]
    ST -->|Inline| PE[Pricing Engine]
    PE -->|Inline| RM[Risk Manager]
    RM -->|Approved| EE[Execution Engine]
    EE -->|Kernel Bypass TX| OUT[NIC Outbound]`,

  OLD_ARCHITECTURE: `graph TD
    NIC[Network Interface] -->|Kernel TCP/UDP Stack| OS[OS Network Layer]
    OS -->|Context Switch ~10us| APP[Application Thread]
    APP -->|Event Queue| EL[Event Loop]
    EL -->|Mutex Lock ~100ns| MD[Market Data Handler]
    EL -->|Mutex Lock ~100ns| ST[Strategy Engine]
    EL -->|Mutex Lock ~100ns| EX[Execution Engine]
    MD -->|Shared Memory + Lock| DB[(Shared Mutable State)]
    ST -->|Shared Memory + Lock| DB
    EX -->|Shared Memory + Lock| DB`,
};
