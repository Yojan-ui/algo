# HFT-01: The Quant Terminal - PRD

## Problem Statement
Build an interactive web dashboard documenting a production-ready C++ High-Frequency Trading system architecture. Visualize system architecture diagrams, display annotated C++ headers with syntax highlighting, analyze old vs modern HFT models, and showcase the Market Data -> Strategy -> Execution critical path.

## Architecture
- **Backend**: FastAPI (Python) - serves metrics, ML volatility code
- **Frontend**: React + Tailwind CSS + Mermaid.js + react-syntax-highlighter
- **Database**: MongoDB (available but not actively used - static content platform)
- **Styling**: Dark terminal/cyberpunk aesthetic, JetBrains Mono font

## User Personas
- Quantitative developers evaluating HFT system designs
- C++ engineers studying low-latency programming patterns
- Systems architects reviewing lock-free pipeline architectures

## Core Requirements (Static)
- System architecture diagrams (Mermaid.js)
- Annotated C++ headers with syntax highlighting
- Analysis: old event-driven vs modern lock-free pipeline
- Sections: Overview, Market Data, Execution, Risk, Pricing, Optimization, Code Lab, Analysis

## What's Been Implemented (Jan 2026)
- [x] Backend API: /api/, /api/hft/metrics, /api/hft/volatility-code
- [x] 8-section dashboard with sidebar navigation
- [x] Overview: Stats cards, system pipeline diagram, latency histogram, order book depth, throughput charts, thread architecture
- [x] Market Data: ITCH 5.0 description, data flow diagram, market_data_handler.hpp + order_book.hpp code
- [x] Execution: Smart order router description, execution flow diagram, execution_engine.hpp code
- [x] Risk: Pre-trade risk checks, risk flow diagram, risk_manager.hpp code
- [x] Pricing: Spread/quoting logic, pricing_engine.hpp code, ML volatility Python code
- [x] Optimization: 6 technique cards (DPDK, SPSC, Hugepages, Cache-Line, CPU Isolation, Zero-Alloc)
- [x] Code Lab: File browser with 8 C++ headers (types.hpp, spsc_queue.hpp, memory_pool.hpp, order_book.hpp, market_data_handler.hpp, execution_engine.hpp, risk_manager.hpp, pricing_engine.hpp)
- [x] Analysis: Old vs new architecture comparison with diagrams + metrics table
- [x] Dark terminal aesthetic with JetBrains Mono, neon green accents

## Backlog
- P1: Downloadable ZIP of all C++ headers
- P1: Search/filter within code viewer
- P2: Interactive order book visualization with real-time simulation
- P2: Latency benchmark simulation tool
- P3: Additional exchange protocol support (NYSE Arca, Eurex T7)
- P3: FPGA acceleration section
