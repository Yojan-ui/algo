from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

@api_router.get("/")
async def root():
    return {"message": "HFT-01 Architecture Platform", "status": "OPERATIONAL"}

@api_router.get("/hft/metrics")
async def get_metrics():
    return {
        "latency_histogram": [
            {"bucket": "0-100ns", "count": 45},
            {"bucket": "100-200ns", "count": 180},
            {"bucket": "200-500ns", "count": 320},
            {"bucket": "500ns-1us", "count": 150},
            {"bucket": "1-2us", "count": 60},
            {"bucket": "2-5us", "count": 25},
            {"bucket": "5-10us", "count": 8},
            {"bucket": ">10us", "count": 2},
        ],
        "orderbook": [
            {"price": "100.05", "bid_size": 0, "ask_size": 1200},
            {"price": "100.04", "bid_size": 0, "ask_size": 2800},
            {"price": "100.03", "bid_size": 0, "ask_size": 5100},
            {"price": "100.02", "bid_size": 0, "ask_size": 8500},
            {"price": "100.01", "bid_size": 0, "ask_size": 12000},
            {"price": "100.00", "bid_size": 15000, "ask_size": 0},
            {"price": "99.99", "bid_size": 11000, "ask_size": 0},
            {"price": "99.98", "bid_size": 7500, "ask_size": 0},
            {"price": "99.97", "bid_size": 4200, "ask_size": 0},
            {"price": "99.96", "bid_size": 1800, "ask_size": 0},
        ],
        "throughput": [
            {"time": "09:30", "msgs": 3200000},
            {"time": "09:45", "msgs": 4100000},
            {"time": "10:00", "msgs": 3800000},
            {"time": "10:15", "msgs": 4500000},
            {"time": "10:30", "msgs": 4200000},
            {"time": "10:45", "msgs": 3900000},
            {"time": "11:00", "msgs": 3600000},
            {"time": "11:15", "msgs": 3400000},
            {"time": "11:30", "msgs": 3100000},
        ],
        "stats": {
            "median_latency_ns": 340,
            "p99_latency_ns": 2100,
            "p999_latency_ns": 8500,
            "messages_per_second": 4200000,
            "orders_per_second": 85000,
            "feed_handlers_active": 4,
            "venues_connected": 6,
            "uptime_hours": 2847.3
        }
    }

@api_router.get("/hft/volatility-code")
async def get_volatility_code():
    vol_file = ROOT_DIR / "ml_volatility.py.txt"
    if vol_file.exists():
        return {
            "code": vol_file.read_text(),
            "language": "python",
            "filename": "ml_volatility.py"
        }
    return {
        "code": "# ML Volatility Strategy - File not available",
        "language": "python",
        "filename": "ml_volatility.py"
    }

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
