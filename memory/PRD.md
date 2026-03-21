# StockForge - AI-Powered Stock Price Predictor & Trading App

## Overview
Full-stack mobile trading application built with React Native Expo (frontend), FastAPI (backend), and MongoDB (database). Features AI-powered stock predictions using GPT-5.2, paper trading engine, backtesting, and comprehensive risk management.

## Tech Stack
- **Frontend**: React Native Expo (SDK 54), Expo Router, react-native-gifted-charts
- **Backend**: FastAPI, yfinance (market data), scikit-learn (ML predictions)
- **Database**: MongoDB (users, portfolios, positions, orders, backtests, settings)
- **AI**: OpenAI GPT-5.2 via Emergent LLM Key for market analysis
- **Security**: JWT auth, Fernet encryption for API keys

## Core Features

### 1. Authentication (JWT)
- Register/Login with email and password
- JWT tokens with 7-day expiry
- $100,000 paper trading balance on registration

### 2. Dashboard
- Total portfolio value with real-time updates
- Daily P&L and total P&L tracking
- Active positions list with per-position P&L
- Cash balance display
- Pull-to-refresh

### 3. Stock Search & Detail
- Search any stock by ticker symbol
- Popular stock suggestions (AAPL, MSFT, GOOGL, etc.)
- Interactive price charts (1M, 3M, 6M, 1Y, 2Y periods)
- Technical indicators: RSI, MACD, Signal, SMA 20/50, EMA 12/26
- Quick buy/sell from stock detail screen
- Company info (sector, market cap, P/E, 52-week range)

### 4. AI Predictions (GPT-5.2)
- 7-day price forecast using linear regression + AI analysis
- Confidence intervals with upper/lower bounds
- Trend detection (bullish/bearish)
- AI-generated market analysis from GPT-5.2
- Technical indicator integration in analysis

### 5. Paper Trading Engine
- Market order execution (buy/sell)
- Position tracking with average price
- Portfolio balance management
- Order history with full audit trail
- Paper/Live mode toggle

### 6. Backtesting Engine
- **SMA Crossover**: 10/20-day moving average crossover strategy
- **RSI Strategy**: Buy oversold (RSI<30), sell overbought (RSI>70)
- **MACD Strategy**: MACD signal line crossover
- Historical performance comparison vs buy-and-hold
- Trade log with entry/exit prices
- Equity curve tracking

### 7. Risk Management
- **Kill Switch**: Emergency halt that liquidates all positions instantly
- **Daily Loss Limit**: Configurable (default 5%), auto-halts trading
- **Paper Mode**: Mandatory toggle before going live
- **Encrypted API Keys**: Fernet encryption for Alpaca credentials

## API Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Register new user |
| POST | /api/auth/login | Login user |
| GET | /api/stocks/search?q= | Search stocks |
| GET | /api/stocks/{ticker}/history | Historical price data |
| GET | /api/stocks/{ticker}/info | Stock company info |
| GET | /api/stocks/{ticker}/indicators | Technical indicators |
| POST | /api/stocks/predict | AI prediction |
| GET | /api/portfolio | Portfolio overview |
| POST | /api/orders | Place order |
| GET | /api/orders | Order history |
| POST | /api/backtest | Run backtest |
| GET | /api/backtests | Backtest history |
| GET | /api/settings | Get settings |
| PUT | /api/settings | Update settings |
| POST | /api/settings/kill-switch | Toggle kill switch |

## Navigation Structure
- **Auth Screen** → index.tsx (login/register)
- **Tab Navigation** → (tabs)/_layout.tsx
  - Dashboard → (tabs)/index.tsx
  - Search → (tabs)/search.tsx
  - Trade → (tabs)/trade.tsx
  - HFT Monitor → (tabs)/hft.tsx ← NEW (quant-arch integration)
  - Backtest → (tabs)/backtest.tsx
  - Settings → (tabs)/settings.tsx
- **Stock Detail** → stock/[ticker].tsx (modal)

## Quant-Arch HFT Integration
- **Source**: https://quant-arch.preview.emergentagent.com
- **Backend Proxy**: `/api/hft/status` (public), `/api/hft/metrics` (authenticated)
- **Data Flow**: quant-arch API → FastAPI proxy → React Native frontend
- **HFT Tab Sub-views**:
  - **Metrics**: Latency distribution histogram, message throughput chart, P999 latency, feed handlers
  - **Order Book**: L2 depth with bid/ask size bars, 10 price levels
  - **Pipeline**: Full NIC-to-NIC critical path visualization with 21 stages, architecture info cards (Kernel Bypass, Lock-Free SPSC, CPU Isolation, Hugepage Memory)
- **Real-time Stats**: 340ns median latency, 2100ns P99, 4.2M msgs/s, 85K orders/s, 6 venues

## Business Enhancement
- **Premium Tier**: Offer real-time AI predictions and advanced backtesting strategies (pairs trading, options) as a subscription ($19.99/mo) to monetize the app
