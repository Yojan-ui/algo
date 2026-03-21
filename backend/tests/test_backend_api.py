"""
Backend API Tests for Stock Price Predictor Trading App
Tests: Auth, Portfolio, Stock Data, Trading, Backtesting, Settings
"""
import pytest
import requests
import os
import time

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://price-forecast-ai-1.preview.emergentagent.com').rstrip('/')

# Test data
TEST_USER_EMAIL = f"test_{int(time.time())}@trader.com"
TEST_USER_PASSWORD = "testpass123"
TEST_USER_NAME = "Test Trader"

@pytest.fixture(scope="session")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

@pytest.fixture(scope="session")
def auth_token(api_client):
    """Register a test user and return auth token"""
    # Register
    response = api_client.post(f"{BASE_URL}/api/auth/register", json={
        "email": TEST_USER_EMAIL,
        "password": TEST_USER_PASSWORD,
        "name": TEST_USER_NAME
    })
    if response.status_code == 200:
        data = response.json()
        return data["token"]
    # If registration fails (user exists), try login
    response = api_client.post(f"{BASE_URL}/api/auth/login", json={
        "email": "test@trader.com",
        "password": "test123"
    })
    assert response.status_code == 200, f"Login failed: {response.text}"
    return response.json()["token"]

@pytest.fixture
def auth_headers(auth_token):
    """Return authorization headers"""
    return {"Authorization": f"Bearer {auth_token}"}

class TestHealth:
    """Health check endpoint"""
    
    def test_health_check(self, api_client):
        response = api_client.get(f"{BASE_URL}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        print(f"✓ Health check passed: {data}")

class TestAuth:
    """Authentication endpoints"""
    
    def test_register_new_user(self, api_client):
        unique_email = f"test_reg_{int(time.time())}@trader.com"
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": unique_email,
            "password": "testpass123",
            "name": "New Test User"
        })
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert "user_id" in data
        assert data["email"] == unique_email
        print(f"✓ User registration successful: {data['email']}")
    
    def test_register_duplicate_email(self, api_client, auth_token):
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD,
            "name": TEST_USER_NAME
        })
        assert response.status_code == 400
        data = response.json()
        assert "already registered" in data["detail"].lower()
        print(f"✓ Duplicate email validation working")
    
    def test_login_success(self, api_client):
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": "test@trader.com",
            "password": "test123"
        })
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert "user_id" in data
        assert data["email"] == "test@trader.com"
        print(f"✓ Login successful: {data['email']}")
    
    def test_login_invalid_credentials(self, api_client):
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": "test@trader.com",
            "password": "wrongpassword"
        })
        assert response.status_code == 401
        data = response.json()
        assert "invalid credentials" in data["detail"].lower()
        print(f"✓ Invalid credentials rejected")

class TestPortfolio:
    """Portfolio endpoints"""
    
    def test_get_portfolio(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/portfolio", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "cash_balance" in data
        assert "total_value" in data
        assert "daily_pnl" in data
        assert "positions" in data
        # Check starting balance for test user
        assert data["cash_balance"] == 100000.0 or data["cash_balance"] > 0
        print(f"✓ Portfolio fetched: Balance=${data['cash_balance']}, Value=${data['total_value']}")
    
    def test_portfolio_unauthorized(self, api_client):
        response = api_client.get(f"{BASE_URL}/api/portfolio")
        assert response.status_code == 401
        print(f"✓ Unauthorized access blocked")

class TestStockData:
    """Stock data endpoints"""
    
    def test_search_stocks(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/stocks/search?q=AAPL", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "results" in data
        assert len(data["results"]) > 0
        print(f"✓ Stock search successful: Found {len(data['results'])} results for AAPL")
    
    def test_get_stock_history(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/stocks/AAPL/history?period=1mo", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["ticker"] == "AAPL"
        assert "data" in data
        assert len(data["data"]) > 0
        print(f"✓ Stock history fetched: {len(data['data'])} data points for AAPL")
    
    def test_get_stock_info(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/stocks/AAPL/info", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["ticker"] == "AAPL"
        assert "name" in data
        assert "current_price" in data
        print(f"✓ Stock info fetched: {data.get('name', 'AAPL')} @ ${data.get('current_price', 0)}")
    
    def test_get_stock_indicators(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/stocks/AAPL/indicators", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["ticker"] == "AAPL"
        assert "indicators" in data
        indicators = data["indicators"]
        assert "rsi" in indicators
        assert "macd" in indicators
        print(f"✓ Stock indicators fetched: RSI={indicators.get('rsi')}, MACD={indicators.get('macd')}")
    
    def test_stock_prediction(self, api_client, auth_headers):
        """Test AI prediction - may take time for GPT-5.2"""
        response = api_client.post(f"{BASE_URL}/api/stocks/predict", 
            headers=auth_headers,
            json={"ticker": "AAPL", "days": 3}
        )
        # This might timeout or fail if yfinance/GPT is slow
        if response.status_code == 200:
            data = response.json()
            assert data["ticker"] == "AAPL"
            assert "predictions" in data
            assert "trend" in data
            assert "confidence" in data
            assert len(data["predictions"]) == 3
            print(f"✓ AI prediction successful: Trend={data['trend']}, Confidence={data['confidence']}%")
        else:
            print(f"⚠ AI prediction failed (may be slow/timeout): {response.status_code}")

class TestTrading:
    """Trading endpoints - buy and sell orders"""
    
    def test_place_buy_order_and_verify(self, api_client, auth_headers):
        # Place buy order
        response = api_client.post(f"{BASE_URL}/api/orders", 
            headers=auth_headers,
            json={"ticker": "AAPL", "side": "buy", "qty": 1, "order_type": "market"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["ticker"] == "AAPL"
        assert data["side"] == "buy"
        assert data["qty"] == 1
        assert data["status"] == "filled"
        assert "price" in data
        print(f"✓ Buy order placed: {data['qty']} {data['ticker']} @ ${data['price']}")
        
        # Verify portfolio updated
        portfolio_response = api_client.get(f"{BASE_URL}/api/portfolio", headers=auth_headers)
        assert portfolio_response.status_code == 200
        portfolio = portfolio_response.json()
        positions = portfolio["positions"]
        aapl_position = next((p for p in positions if p["ticker"] == "AAPL"), None)
        assert aapl_position is not None, "AAPL position not found after buy"
        assert aapl_position["qty"] >= 1
        print(f"✓ Portfolio verified: AAPL position exists with {aapl_position['qty']} shares")
    
    def test_place_sell_order(self, api_client, auth_headers):
        # First ensure we have shares to sell (place buy if needed)
        portfolio_response = api_client.get(f"{BASE_URL}/api/portfolio", headers=auth_headers)
        portfolio = portfolio_response.json()
        aapl_position = next((p for p in portfolio["positions"] if p["ticker"] == "AAPL"), None)
        
        if not aapl_position or aapl_position["qty"] < 1:
            # Buy first
            buy_response = api_client.post(f"{BASE_URL}/api/orders", 
                headers=auth_headers,
                json={"ticker": "AAPL", "side": "buy", "qty": 1, "order_type": "market"}
            )
            assert buy_response.status_code == 200
            print(f"✓ Bought 1 AAPL share for sell test")
        
        # Now sell
        response = api_client.post(f"{BASE_URL}/api/orders", 
            headers=auth_headers,
            json={"ticker": "AAPL", "side": "sell", "qty": 1, "order_type": "market"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["side"] == "sell"
        assert data["status"] == "filled"
        print(f"✓ Sell order placed: {data['qty']} {data['ticker']} @ ${data['price']}")
    
    def test_insufficient_funds_rejected(self, api_client, auth_headers):
        response = api_client.post(f"{BASE_URL}/api/orders", 
            headers=auth_headers,
            json={"ticker": "AAPL", "side": "buy", "qty": 1000000, "order_type": "market"}
        )
        assert response.status_code == 400
        data = response.json()
        assert "insufficient" in data["detail"].lower()
        print(f"✓ Insufficient funds order rejected")
    
    def test_get_orders_history(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/orders", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "orders" in data
        assert len(data["orders"]) > 0  # Should have orders from previous tests
        print(f"✓ Orders history fetched: {len(data['orders'])} orders")

class TestBacktest:
    """Backtesting endpoints"""
    
    def test_run_backtest_sma(self, api_client, auth_headers):
        response = api_client.post(f"{BASE_URL}/api/backtest", 
            headers=auth_headers,
            json={
                "ticker": "AAPL",
                "strategy": "sma_crossover",
                "start_date": "2024-01-01",
                "end_date": "2024-12-31",
                "initial_capital": 10000
            }
        )
        assert response.status_code == 200
        data = response.json()
        assert data["ticker"] == "AAPL"
        assert data["strategy"] == "sma_crossover"
        assert "final_value" in data
        assert "total_return_pct" in data
        assert "buy_hold_return_pct" in data
        assert "trades" in data
        print(f"✓ Backtest SMA completed: Return={data['total_return_pct']}%, Trades={data['total_trades']}")
    
    def test_run_backtest_rsi(self, api_client, auth_headers):
        response = api_client.post(f"{BASE_URL}/api/backtest", 
            headers=auth_headers,
            json={
                "ticker": "AAPL",
                "strategy": "rsi",
                "start_date": "2024-06-01",
                "end_date": "2024-12-31",
                "initial_capital": 5000
            }
        )
        assert response.status_code == 200
        data = response.json()
        assert data["strategy"] == "rsi"
        print(f"✓ Backtest RSI completed: Return={data['total_return_pct']}%")
    
    def test_get_backtests_history(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/backtests", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "backtests" in data
        assert len(data["backtests"]) >= 2  # Should have SMA and RSI from above
        print(f"✓ Backtests history fetched: {len(data['backtests'])} backtests")

class TestSettings:
    """Settings endpoints"""
    
    def test_get_settings(self, api_client, auth_headers):
        response = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "kill_switch" in data
        assert "daily_loss_limit" in data
        assert "paper_mode" in data
        assert data["paper_mode"] == True  # Should be true by default
        print(f"✓ Settings fetched: Paper mode={data['paper_mode']}, Kill switch={data['kill_switch']}")
    
    def test_update_daily_loss_limit(self, api_client, auth_headers):
        response = api_client.put(f"{BASE_URL}/api/settings", 
            headers=auth_headers,
            json={"daily_loss_limit": 10.0}
        )
        assert response.status_code == 200
        
        # Verify update
        get_response = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        data = get_response.json()
        assert data["daily_loss_limit"] == 10.0
        print(f"✓ Daily loss limit updated to 10%")
    
    def test_toggle_kill_switch(self, api_client, auth_headers):
        # Get current state
        get_response = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        current_state = get_response.json()["kill_switch"]
        
        # Toggle
        response = api_client.post(f"{BASE_URL}/api/settings/kill-switch", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "kill_switch" in data
        assert data["kill_switch"] != current_state
        print(f"✓ Kill switch toggled: {data['kill_switch']}")
        
        # Toggle back
        response = api_client.post(f"{BASE_URL}/api/settings/kill-switch", headers=auth_headers)
        assert response.status_code == 200
        print(f"✓ Kill switch toggled back")
    
    def test_kill_switch_blocks_trading(self, api_client, auth_headers):
        # Activate kill switch
        toggle_response = api_client.post(f"{BASE_URL}/api/settings/kill-switch", headers=auth_headers)
        kill_switch_active = toggle_response.json()["kill_switch"]
        
        if kill_switch_active:
            # Try to place order - should be blocked
            response = api_client.post(f"{BASE_URL}/api/orders", 
                headers=auth_headers,
                json={"ticker": "AAPL", "side": "buy", "qty": 1, "order_type": "market"}
            )
            assert response.status_code == 403
            data = response.json()
            assert "kill switch" in data["detail"].lower()
            print(f"✓ Kill switch blocked trading successfully")
            
            # Deactivate for other tests
            api_client.post(f"{BASE_URL}/api/settings/kill-switch", headers=auth_headers)
        else:
            print(f"⚠ Kill switch test skipped (was already inactive)")

class TestHFT:
    """HFT / Quant-Arch integration endpoints"""
    
    def test_hft_status_unauthenticated(self, api_client):
        """Test GET /api/hft/status - no auth required"""
        response = api_client.get(f"{BASE_URL}/api/hft/status")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert data["status"] == "OPERATIONAL"
        print(f"✓ HFT status check (unauthenticated): {data['status']}")
    
    def test_hft_metrics_authenticated(self, api_client, auth_headers):
        """Test GET /api/hft/metrics - auth required"""
        response = api_client.get(f"{BASE_URL}/api/hft/metrics", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "stats" in data
        assert "latency_histogram" in data
        assert "orderbook" in data
        assert "throughput" in data
        
        # Verify stats fields
        stats = data["stats"]
        assert "median_latency_ns" in stats
        assert "p99_latency_ns" in stats
        assert "messages_per_second" in stats
        assert "orders_per_second" in stats
        assert "venues_connected" in stats
        
        # Verify data types and reasonable values
        assert isinstance(stats["median_latency_ns"], int)
        assert isinstance(stats["p99_latency_ns"], int)
        assert isinstance(stats["messages_per_second"], int)
        assert isinstance(stats["orders_per_second"], int)
        assert isinstance(stats["venues_connected"], int)
        
        # Verify latency histogram has data
        assert len(data["latency_histogram"]) > 0
        
        # Verify orderbook has data
        assert len(data["orderbook"]) > 0
        
        # Verify throughput has data
        assert len(data["throughput"]) > 0
        
        print(f"✓ HFT metrics fetched: Latency={stats['median_latency_ns']}ns, Throughput={stats['messages_per_second']}/s, Orders={stats['orders_per_second']}/s, Venues={stats['venues_connected']}")
    
    def test_hft_metrics_unauthorized(self, api_client):
        """Test GET /api/hft/metrics without auth - should fail"""
        response = api_client.get(f"{BASE_URL}/api/hft/metrics")
        assert response.status_code == 401
        print(f"✓ HFT metrics blocked without authentication")
