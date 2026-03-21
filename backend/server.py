from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import hashlib
import jwt
import bcrypt
from cryptography.fernet import Fernet
import json
import numpy as np

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"

# Encryption for API keys
def get_fernet():
    key = os.environ.get('ENCRYPTION_KEY', '')
    if len(key) < 32:
        key = hashlib.sha256(key.encode()).digest()
    else:
        key = key.encode()[:32]
    import base64
    fernet_key = base64.urlsafe_b64encode(key)
    return Fernet(fernet_key)

fernet = get_fernet()

app = FastAPI()
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============ MODELS ============

class UserCreate(BaseModel):
    email: str
    password: str
    name: str

class UserLogin(BaseModel):
    email: str
    password: str

class TokenResponse(BaseModel):
    token: str
    user_id: str
    name: str
    email: str

class OrderCreate(BaseModel):
    ticker: str
    side: str  # "buy" or "sell"
    qty: float
    order_type: str = "market"
    limit_price: Optional[float] = None

class BacktestRequest(BaseModel):
    ticker: str
    strategy: str  # "sma_crossover", "rsi", "macd"
    start_date: str
    end_date: str
    initial_capital: float = 10000.0

class SettingsUpdate(BaseModel):
    kill_switch: Optional[bool] = None
    daily_loss_limit: Optional[float] = None
    paper_mode: Optional[bool] = None
    alpaca_api_key: Optional[str] = None
    alpaca_secret_key: Optional[str] = None

class PredictionRequest(BaseModel):
    ticker: str
    days: int = 7

# ============ AUTH HELPERS ============

def create_token(user_id: str):
    payload = {"user_id": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ")[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"user_id": payload["user_id"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ============ AUTH ROUTES ============

@api_router.post("/auth/register")
async def register(data: UserCreate):
    existing = await db.users.find_one({"email": data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    hashed = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
    user_id = str(uuid.uuid4())
    user = {
        "user_id": user_id,
        "email": data.email,
        "password": hashed,
        "name": data.name,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user)
    # Create default settings
    settings = {
        "user_id": user_id,
        "kill_switch": False,
        "daily_loss_limit": 5.0,
        "paper_mode": True,
        "alpaca_api_key_enc": "",
        "alpaca_secret_key_enc": "",
    }
    await db.settings.insert_one(settings)
    # Create portfolio with starting balance
    portfolio = {
        "user_id": user_id,
        "cash_balance": 100000.0,
        "starting_balance": 100000.0,
        "daily_starting_balance": 100000.0,
        "daily_pnl": 0.0,
        "total_pnl": 0.0,
        "last_reset": datetime.now(timezone.utc).isoformat(),
    }
    await db.portfolios.insert_one(portfolio)
    token = create_token(user_id)
    return {"token": token, "user_id": user_id, "name": data.name, "email": data.email}

@api_router.post("/auth/login")
async def login(data: UserLogin):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not bcrypt.checkpw(data.password.encode(), user["password"].encode()):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_token(user["user_id"])
    return {"token": token, "user_id": user["user_id"], "name": user["name"], "email": user["email"]}

# ============ STOCK DATA ============

def get_stock_history(ticker: str, period: str = "6mo", interval: str = "1d"):
    import yfinance as yf
    stock = yf.Ticker(ticker)
    hist = stock.history(period=period, interval=interval)
    if hist.empty:
        return []
    data = []
    for idx, row in hist.iterrows():
        data.append({
            "date": idx.strftime("%Y-%m-%d"),
            "open": round(float(row["Open"]), 2),
            "high": round(float(row["High"]), 2),
            "low": round(float(row["Low"]), 2),
            "close": round(float(row["Close"]), 2),
            "volume": int(row["Volume"]),
        })
    return data

def get_stock_info(ticker: str):
    import yfinance as yf
    stock = yf.Ticker(ticker)
    try:
        info = stock.info
        return {
            "name": info.get("longName", info.get("shortName", ticker)),
            "sector": info.get("sector", "N/A"),
            "industry": info.get("industry", "N/A"),
            "market_cap": info.get("marketCap", 0),
            "pe_ratio": info.get("trailingPE", 0),
            "fifty_two_week_high": info.get("fiftyTwoWeekHigh", 0),
            "fifty_two_week_low": info.get("fiftyTwoWeekLow", 0),
            "current_price": info.get("currentPrice", info.get("regularMarketPrice", 0)),
        }
    except Exception:
        return {"name": ticker, "current_price": 0}

def compute_indicators(prices: List[dict]):
    if len(prices) < 26:
        return {"rsi": None, "macd": None, "signal": None, "sma_20": None, "sma_50": None, "ema_12": None, "ema_26": None}
    closes = [p["close"] for p in prices]
    closes_np = np.array(closes, dtype=float)

    # SMA
    sma_20 = float(np.mean(closes_np[-20:])) if len(closes_np) >= 20 else None
    sma_50 = float(np.mean(closes_np[-50:])) if len(closes_np) >= 50 else None

    # EMA
    def ema(data, span):
        multiplier = 2 / (span + 1)
        ema_val = [data[0]]
        for i in range(1, len(data)):
            ema_val.append((data[i] * multiplier) + (ema_val[-1] * (1 - multiplier)))
        return ema_val

    ema_12_vals = ema(closes, 12)
    ema_26_vals = ema(closes, 26)
    ema_12 = round(ema_12_vals[-1], 2)
    ema_26 = round(ema_26_vals[-1], 2)

    # MACD
    macd_line = [ema_12_vals[i] - ema_26_vals[i] for i in range(len(ema_26_vals))]
    signal_line = ema(macd_line[-9:], 9) if len(macd_line) >= 9 else [0]
    macd_val = round(macd_line[-1], 4)
    signal_val = round(signal_line[-1], 4)

    # RSI
    deltas = np.diff(closes_np[-15:])
    gains = np.where(deltas > 0, deltas, 0)
    losses = np.where(deltas < 0, -deltas, 0)
    avg_gain = np.mean(gains) if len(gains) > 0 else 0
    avg_loss = np.mean(losses) if len(losses) > 0 else 0.0001
    rs = avg_gain / avg_loss if avg_loss != 0 else 100
    rsi = round(100 - (100 / (1 + rs)), 2)

    return {
        "rsi": rsi,
        "macd": macd_val,
        "signal": signal_val,
        "sma_20": round(sma_20, 2) if sma_20 else None,
        "sma_50": round(sma_50, 2) if sma_50 else None,
        "ema_12": ema_12,
        "ema_26": ema_26,
    }

@api_router.get("/stocks/search")
async def search_stocks(q: str, user: dict = Depends(get_current_user)):
    import yfinance as yf
    try:
        ticker = yf.Ticker(q.upper())
        info = ticker.info
        if info and info.get("regularMarketPrice") or info.get("currentPrice"):
            return {"results": [{
                "ticker": q.upper(),
                "name": info.get("longName", info.get("shortName", q.upper())),
                "price": info.get("currentPrice", info.get("regularMarketPrice", 0)),
                "change": info.get("regularMarketChangePercent", 0),
                "sector": info.get("sector", "N/A"),
            }]}
    except Exception:
        pass
    # Provide popular tickers as suggestions
    popular = [
        {"ticker": "AAPL", "name": "Apple Inc.", "sector": "Technology"},
        {"ticker": "MSFT", "name": "Microsoft Corporation", "sector": "Technology"},
        {"ticker": "GOOGL", "name": "Alphabet Inc.", "sector": "Technology"},
        {"ticker": "AMZN", "name": "Amazon.com Inc.", "sector": "Consumer Cyclical"},
        {"ticker": "TSLA", "name": "Tesla Inc.", "sector": "Consumer Cyclical"},
        {"ticker": "NVDA", "name": "NVIDIA Corporation", "sector": "Technology"},
        {"ticker": "META", "name": "Meta Platforms Inc.", "sector": "Technology"},
    ]
    filtered = [s for s in popular if q.upper() in s["ticker"] or q.lower() in s["name"].lower()]
    return {"results": filtered[:5]}

@api_router.get("/stocks/{ticker}/history")
async def stock_history(ticker: str, period: str = "6mo", user: dict = Depends(get_current_user)):
    try:
        data = get_stock_history(ticker.upper(), period)
        if not data:
            raise HTTPException(status_code=404, detail="No data found for ticker")
        return {"ticker": ticker.upper(), "data": data}
    except Exception as e:
        logger.error(f"Error fetching history for {ticker}: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/stocks/{ticker}/info")
async def stock_info(ticker: str, user: dict = Depends(get_current_user)):
    try:
        info = get_stock_info(ticker.upper())
        return {"ticker": ticker.upper(), **info}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/stocks/{ticker}/indicators")
async def stock_indicators(ticker: str, user: dict = Depends(get_current_user)):
    try:
        data = get_stock_history(ticker.upper(), "6mo")
        if not data:
            raise HTTPException(status_code=404, detail="No data found")
        indicators = compute_indicators(data)
        return {"ticker": ticker.upper(), "indicators": indicators, "last_price": data[-1]["close"] if data else 0}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============ AI PREDICTION ============

@api_router.post("/stocks/predict")
async def predict_stock(req: PredictionRequest, user: dict = Depends(get_current_user)):
    try:
        data = get_stock_history(req.ticker.upper(), "1y")
        if not data or len(data) < 30:
            raise HTTPException(status_code=400, detail="Insufficient data for prediction")

        closes = [d["close"] for d in data]
        indicators = compute_indicators(data)

        # Pure numpy linear regression (no scikit-learn needed)
        X = np.arange(len(closes), dtype=float)
        y = np.array(closes, dtype=float)
        n = len(X)
        x_mean, y_mean = np.mean(X), np.mean(y)
        slope = np.sum((X - x_mean) * (y - y_mean)) / np.sum((X - x_mean) ** 2)
        intercept = y_mean - slope * x_mean

        future_X = np.arange(len(closes), len(closes) + req.days, dtype=float)
        ml_predictions = (slope * future_X + intercept).tolist()

        # Calculate R² confidence score
        y_pred = slope * X + intercept
        ss_res = np.sum((y - y_pred) ** 2)
        ss_tot = np.sum((y - y_mean) ** 2)
        r2 = 1 - (ss_res / ss_tot) if ss_tot != 0 else 0
        confidence = min(max(r2 * 100, 20), 85)

        # Moving average trend
        sma_20 = np.mean(closes[-20:])
        sma_50 = np.mean(closes[-50:]) if len(closes) >= 50 else sma_20
        trend = "bullish" if sma_20 > sma_50 else "bearish"

        # Prepare prediction data
        last_date = datetime.strptime(data[-1]["date"], "%Y-%m-%d")
        predictions = []
        for i, pred in enumerate(ml_predictions):
            pred_date = last_date + timedelta(days=i + 1)
            predictions.append({
                "date": pred_date.strftime("%Y-%m-%d"),
                "predicted_price": round(float(pred), 2),
                "lower_bound": round(float(pred * (1 - (1 - r2) * 0.5)), 2),
                "upper_bound": round(float(pred * (1 + (1 - r2) * 0.5)), 2),
            })

        # AI Analysis via GPT-5.2
        ai_analysis = ""
        try:
            from emergentintegrations.llm.chat import LlmChat, UserMessage
            llm_key = os.environ.get('EMERGENT_LLM_KEY', '')
            if llm_key:
                chat = LlmChat(
                    api_key=llm_key,
                    session_id=f"predict-{req.ticker}-{uuid.uuid4().hex[:8]}",
                    system_message="You are a concise stock analyst. Give a 3-4 sentence analysis with actionable insight. Include risk assessment."
                ).with_model("openai", "gpt-5.2")

                prompt = f"""Analyze {req.ticker.upper()}:
Current: ${closes[-1]:.2f} | 20-day SMA: ${sma_20:.2f} | 50-day SMA: ${sma_50:.2f}
RSI: {indicators.get('rsi', 'N/A')} | MACD: {indicators.get('macd', 'N/A')}
Trend: {trend} | ML {req.days}-day forecast: ${ml_predictions[-1]:.2f}
Last 5 closes: {[round(c,2) for c in closes[-5:]]}"""

                ai_analysis = await chat.send_message(UserMessage(text=prompt))
        except Exception as e:
            logger.warning(f"AI analysis failed: {e}")
            ai_analysis = f"ML trend analysis: {trend.upper()} momentum detected. The {req.days}-day forecast suggests a {'positive' if ml_predictions[-1] > closes[-1] else 'negative'} trajectory."

        return {
            "ticker": req.ticker.upper(),
            "current_price": closes[-1],
            "predictions": predictions,
            "trend": trend,
            "confidence": round(confidence, 1),
            "indicators": indicators,
            "ai_analysis": ai_analysis,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Prediction error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ============ PORTFOLIO & TRADING ============

@api_router.get("/portfolio")
async def get_portfolio(user: dict = Depends(get_current_user)):
    portfolio = await db.portfolios.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")

    positions = await db.positions.find(
        {"user_id": user["user_id"]},
        {"_id": 0, "ticker": 1, "qty": 1, "avg_price": 1, "current_price": 1, "current_value": 1, "pnl": 1, "pnl_pct": 1}
    ).limit(100).to_list(None)

    # Calculate total portfolio value
    total_value = portfolio["cash_balance"]
    for pos in positions:
        total_value += pos.get("current_value", 0)

    # Check daily loss limit
    settings = await db.settings.find_one({"user_id": user["user_id"]}, {"_id": 0})
    daily_loss_pct = 0
    if portfolio.get("daily_starting_balance", 0) > 0:
        daily_loss_pct = ((total_value - portfolio["daily_starting_balance"]) / portfolio["daily_starting_balance"]) * 100

    return {
        "cash_balance": round(portfolio["cash_balance"], 2),
        "total_value": round(total_value, 2),
        "daily_pnl": round(total_value - portfolio.get("daily_starting_balance", portfolio["starting_balance"]), 2),
        "daily_pnl_pct": round(daily_loss_pct, 2),
        "total_pnl": round(total_value - portfolio["starting_balance"], 2),
        "total_pnl_pct": round(((total_value - portfolio["starting_balance"]) / portfolio["starting_balance"]) * 100, 2),
        "positions": positions,
        "loss_limit_triggered": daily_loss_pct <= -(settings.get("daily_loss_limit", 5) if settings else 5),
    }

@api_router.post("/orders")
async def place_order(order: OrderCreate, user: dict = Depends(get_current_user)):
    # Check kill switch
    settings = await db.settings.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if settings and settings.get("kill_switch"):
        raise HTTPException(status_code=403, detail="KILL SWITCH ACTIVE - All trading halted")

    # Check daily loss limit
    portfolio = await db.portfolios.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")

    total_value = portfolio["cash_balance"]
    positions = await db.positions.find(
        {"user_id": user["user_id"]},
        {"_id": 0, "current_value": 1}
    ).limit(100).to_list(None)
    for pos in positions:
        total_value += pos.get("current_value", 0)

    daily_loss_pct = ((total_value - portfolio.get("daily_starting_balance", portfolio["starting_balance"])) / portfolio.get("daily_starting_balance", portfolio["starting_balance"])) * 100
    if settings and daily_loss_pct <= -settings.get("daily_loss_limit", 5):
        raise HTTPException(status_code=403, detail=f"Daily loss limit of {settings['daily_loss_limit']}% reached. Trading halted.")

    # Get current price
    try:
        info = get_stock_info(order.ticker.upper())
        current_price = info.get("current_price", 0)
        if not current_price:
            data = get_stock_history(order.ticker.upper(), "5d")
            current_price = data[-1]["close"] if data else 0
    except Exception:
        raise HTTPException(status_code=400, detail="Could not fetch current price")

    if current_price <= 0:
        raise HTTPException(status_code=400, detail="Invalid price data")

    order_value = current_price * order.qty

    if order.side == "buy":
        if portfolio["cash_balance"] < order_value:
            raise HTTPException(status_code=400, detail="Insufficient funds")

        # Update cash
        await db.portfolios.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"cash_balance": -order_value}}
        )

        # Check if position exists
        existing = await db.positions.find_one({"user_id": user["user_id"], "ticker": order.ticker.upper()})
        if existing:
            new_qty = existing["qty"] + order.qty
            new_avg = ((existing["avg_price"] * existing["qty"]) + order_value) / new_qty
            await db.positions.update_one(
                {"user_id": user["user_id"], "ticker": order.ticker.upper()},
                {"$set": {"qty": new_qty, "avg_price": round(new_avg, 2), "current_price": current_price, "current_value": round(new_qty * current_price, 2)}}
            )
        else:
            position = {
                "user_id": user["user_id"],
                "ticker": order.ticker.upper(),
                "qty": order.qty,
                "avg_price": round(current_price, 2),
                "current_price": round(current_price, 2),
                "current_value": round(order_value, 2),
                "pnl": 0,
                "pnl_pct": 0,
            }
            await db.positions.insert_one(position)

    elif order.side == "sell":
        existing = await db.positions.find_one({"user_id": user["user_id"], "ticker": order.ticker.upper()})
        if not existing or existing["qty"] < order.qty:
            raise HTTPException(status_code=400, detail="Insufficient shares")

        sell_value = current_price * order.qty
        await db.portfolios.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"cash_balance": sell_value}}
        )

        new_qty = existing["qty"] - order.qty
        if new_qty <= 0:
            await db.positions.delete_one({"user_id": user["user_id"], "ticker": order.ticker.upper()})
        else:
            await db.positions.update_one(
                {"user_id": user["user_id"], "ticker": order.ticker.upper()},
                {"$set": {"qty": new_qty, "current_price": current_price, "current_value": round(new_qty * current_price, 2)}}
            )

    # Record order
    order_record = {
        "order_id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "ticker": order.ticker.upper(),
        "side": order.side,
        "qty": order.qty,
        "price": round(current_price, 2),
        "total": round(order_value if order.side == "buy" else current_price * order.qty, 2),
        "order_type": order.order_type,
        "status": "filled",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.orders.insert_one(order_record)

    return {
        "order_id": order_record["order_id"],
        "ticker": order_record["ticker"],
        "side": order_record["side"],
        "qty": order_record["qty"],
        "price": order_record["price"],
        "total": order_record["total"],
        "status": "filled",
    }

@api_router.get("/orders")
async def get_orders(user: dict = Depends(get_current_user)):
    orders = await db.orders.find(
        {"user_id": user["user_id"]},
        {"_id": 0, "order_id": 1, "ticker": 1, "side": 1, "qty": 1, "price": 1, "total": 1, "status": 1, "created_at": 1}
    ).sort("created_at", -1).limit(50).to_list(None)
    return {"orders": orders}

# ============ BACKTESTING ============

@api_router.post("/backtest")
async def run_backtest(req: BacktestRequest, user: dict = Depends(get_current_user)):
    import yfinance as yf
    try:
        stock = yf.Ticker(req.ticker.upper())
        hist = stock.history(start=req.start_date, end=req.end_date)
        if hist.empty or len(hist) < 30:
            raise HTTPException(status_code=400, detail="Insufficient data for backtesting")

        closes = hist["Close"].values.tolist()
        dates = [d.strftime("%Y-%m-%d") for d in hist.index]

        capital = req.initial_capital
        shares = 0
        trades = []
        equity_curve = []

        if req.strategy == "sma_crossover":
            sma_short = 10
            sma_long = 20
            for i in range(sma_long, len(closes)):
                short_avg = np.mean(closes[i - sma_short:i])
                long_avg = np.mean(closes[i - sma_long:i])
                prev_short = np.mean(closes[i - sma_short - 1:i - 1])
                prev_long = np.mean(closes[i - sma_long - 1:i - 1])

                if prev_short <= prev_long and short_avg > long_avg and shares == 0:
                    shares = int(capital / closes[i])
                    cost = shares * closes[i]
                    capital -= cost
                    trades.append({"date": dates[i], "action": "BUY", "price": round(closes[i], 2), "shares": shares})
                elif prev_short >= prev_long and short_avg < long_avg and shares > 0:
                    revenue = shares * closes[i]
                    capital += revenue
                    trades.append({"date": dates[i], "action": "SELL", "price": round(closes[i], 2), "shares": shares})
                    shares = 0

                equity_curve.append({"date": dates[i], "value": round(capital + shares * closes[i], 2)})

        elif req.strategy == "rsi":
            for i in range(14, len(closes)):
                deltas = np.diff(closes[i - 14:i + 1])
                gains = np.where(deltas > 0, deltas, 0)
                losses = np.where(deltas < 0, -deltas, 0)
                avg_gain = np.mean(gains)
                avg_loss = np.mean(losses) if np.mean(losses) != 0 else 0.0001
                rs = avg_gain / avg_loss
                rsi = 100 - (100 / (1 + rs))

                if rsi < 30 and shares == 0:
                    shares = int(capital / closes[i])
                    capital -= shares * closes[i]
                    trades.append({"date": dates[i], "action": "BUY", "price": round(closes[i], 2), "shares": shares, "rsi": round(rsi, 1)})
                elif rsi > 70 and shares > 0:
                    capital += shares * closes[i]
                    trades.append({"date": dates[i], "action": "SELL", "price": round(closes[i], 2), "shares": shares, "rsi": round(rsi, 1)})
                    shares = 0

                equity_curve.append({"date": dates[i], "value": round(capital + shares * closes[i], 2)})

        elif req.strategy == "macd":
            def ema_calc(data, span):
                mult = 2 / (span + 1)
                result = [data[0]]
                for val in data[1:]:
                    result.append(val * mult + result[-1] * (1 - mult))
                return result

            ema12 = ema_calc(closes, 12)
            ema26 = ema_calc(closes, 26)
            macd_line = [ema12[i] - ema26[i] for i in range(len(closes))]
            signal = ema_calc(macd_line, 9)

            for i in range(26, len(closes)):
                if macd_line[i] > signal[i] and macd_line[i - 1] <= signal[i - 1] and shares == 0:
                    shares = int(capital / closes[i])
                    capital -= shares * closes[i]
                    trades.append({"date": dates[i], "action": "BUY", "price": round(closes[i], 2), "shares": shares})
                elif macd_line[i] < signal[i] and macd_line[i - 1] >= signal[i - 1] and shares > 0:
                    capital += shares * closes[i]
                    trades.append({"date": dates[i], "action": "SELL", "price": round(closes[i], 2), "shares": shares})
                    shares = 0

                equity_curve.append({"date": dates[i], "value": round(capital + shares * closes[i], 2)})

        # Final liquidation
        final_value = capital + shares * closes[-1]
        total_return = ((final_value - req.initial_capital) / req.initial_capital) * 100

        # Buy & hold comparison
        bh_shares = int(req.initial_capital / closes[0])
        bh_value = bh_shares * closes[-1] + (req.initial_capital - bh_shares * closes[0])
        bh_return = ((bh_value - req.initial_capital) / req.initial_capital) * 100

        result = {
            "backtest_id": str(uuid.uuid4()),
            "ticker": req.ticker.upper(),
            "strategy": req.strategy,
            "period": f"{req.start_date} to {req.end_date}",
            "initial_capital": req.initial_capital,
            "final_value": round(final_value, 2),
            "total_return_pct": round(total_return, 2),
            "buy_hold_return_pct": round(bh_return, 2),
            "outperformance": round(total_return - bh_return, 2),
            "total_trades": len(trades),
            "trades": trades[-20:],
            "equity_curve": equity_curve[::max(1, len(equity_curve) // 50)],
        }

        # Save to DB
        result["user_id"] = user["user_id"]
        result["created_at"] = datetime.now(timezone.utc).isoformat()
        await db.backtests.insert_one({**result})
        result.pop("user_id", None)
        result.pop("created_at", None)

        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Backtest error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/backtests")
async def get_backtests(user: dict = Depends(get_current_user)):
    results = await db.backtests.find(
        {"user_id": user["user_id"]},
        {"_id": 0, "user_id": 0, "equity_curve": 0}
    ).sort("created_at", -1).limit(20).to_list(None)
    return {"backtests": results}

# ============ SETTINGS ============

@api_router.get("/settings")
async def get_settings(user: dict = Depends(get_current_user)):
    settings = await db.settings.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not settings:
        raise HTTPException(status_code=404, detail="Settings not found")
    has_alpaca = bool(settings.get("alpaca_api_key_enc"))
    return {
        "kill_switch": settings.get("kill_switch", False),
        "daily_loss_limit": settings.get("daily_loss_limit", 5.0),
        "paper_mode": settings.get("paper_mode", True),
        "has_alpaca_keys": has_alpaca,
    }

@api_router.put("/settings")
async def update_settings(data: SettingsUpdate, user: dict = Depends(get_current_user)):
    update = {}
    if data.kill_switch is not None:
        update["kill_switch"] = data.kill_switch
    if data.daily_loss_limit is not None:
        update["daily_loss_limit"] = data.daily_loss_limit
    if data.paper_mode is not None:
        update["paper_mode"] = data.paper_mode
    if data.alpaca_api_key:
        update["alpaca_api_key_enc"] = fernet.encrypt(data.alpaca_api_key.encode()).decode()
    if data.alpaca_secret_key:
        update["alpaca_secret_key_enc"] = fernet.encrypt(data.alpaca_secret_key.encode()).decode()

    if update:
        await db.settings.update_one({"user_id": user["user_id"]}, {"$set": update})
    return {"status": "updated"}

@api_router.post("/settings/kill-switch")
async def toggle_kill_switch(user: dict = Depends(get_current_user)):
    settings = await db.settings.find_one({"user_id": user["user_id"]}, {"_id": 0})
    new_state = not settings.get("kill_switch", False)
    await db.settings.update_one({"user_id": user["user_id"]}, {"$set": {"kill_switch": new_state}})

    if new_state:
        # Liquidate all positions
        positions = await db.positions.find(
            {"user_id": user["user_id"]},
            {"current_value": 1, "qty": 1, "current_price": 1}
        ).limit(100).to_list(None)
        total_liquidated = 0
        for pos in positions:
            value = pos.get("current_value", pos["qty"] * pos["current_price"])
            total_liquidated += value
        await db.positions.delete_many({"user_id": user["user_id"]})
        await db.portfolios.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"cash_balance": total_liquidated}}
        )
        return {"kill_switch": True, "message": f"KILL SWITCH ACTIVATED - All positions liquidated. ${total_liquidated:.2f} returned to cash."}

    return {"kill_switch": False, "message": "Kill switch deactivated. Trading resumed."}

# ============ HEALTH ============

@api_router.get("/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# ============ QUANT-ARCH HFT INTEGRATION ============

import httpx

QUANT_ARCH_URL = os.environ.get("QUANT_ARCH_URL", "")

@api_router.get("/hft/status")
async def hft_status():
    if not QUANT_ARCH_URL:
        raise HTTPException(status_code=503, detail="Quant-Arch not configured")
    try:
        async with httpx.AsyncClient(timeout=10) as client_http:
            res = await client_http.get(f"{QUANT_ARCH_URL}/api/")
            return res.json()
    except Exception as e:
        logger.error(f"HFT status error: {e}")
        raise HTTPException(status_code=503, detail="Quant-Arch unreachable")

@api_router.get("/hft/metrics")
async def hft_metrics(user: dict = Depends(get_current_user)):
    if not QUANT_ARCH_URL:
        raise HTTPException(status_code=503, detail="Quant-Arch not configured")
    try:
        async with httpx.AsyncClient(timeout=15) as client_http:
            res = await client_http.get(f"{QUANT_ARCH_URL}/api/hft/metrics")
            data = res.json()
            return {
                "stats": data.get("stats", {}),
                "latency_histogram": data.get("latency_histogram", []),
                "orderbook": data.get("orderbook", []),
                "throughput": data.get("throughput", []),
            }
    except Exception as e:
        logger.error(f"HFT metrics error: {e}")
        raise HTTPException(status_code=503, detail="Failed to fetch HFT metrics")

# Include router
app.include_router(api_router)

cors_origins = os.environ.get("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
