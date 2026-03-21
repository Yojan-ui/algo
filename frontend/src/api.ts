import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const getToken = async (): Promise<string | null> => {
  return await AsyncStorage.getItem('auth_token');
};

const authHeaders = async () => {
  const token = await getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const api = {
  // Auth
  register: async (email: string, password: string, name: string) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Registration failed');
    return res.json();
  },
  login: async (email: string, password: string) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Login failed');
    return res.json();
  },

  // Stocks
  searchStocks: async (q: string) => {
    const res = await fetch(`${BACKEND_URL}/api/stocks/search?q=${encodeURIComponent(q)}`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Search failed');
    return res.json();
  },
  getHistory: async (ticker: string, period = '6mo') => {
    const res = await fetch(`${BACKEND_URL}/api/stocks/${ticker}/history?period=${period}`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch history');
    return res.json();
  },
  getStockInfo: async (ticker: string) => {
    const res = await fetch(`${BACKEND_URL}/api/stocks/${ticker}/info`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch info');
    return res.json();
  },
  getIndicators: async (ticker: string) => {
    const res = await fetch(`${BACKEND_URL}/api/stocks/${ticker}/indicators`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch indicators');
    return res.json();
  },
  predict: async (ticker: string, days = 7) => {
    const res = await fetch(`${BACKEND_URL}/api/stocks/predict`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ ticker, days }),
    });
    if (!res.ok) throw new Error('Prediction failed');
    return res.json();
  },

  // Portfolio
  getPortfolio: async () => {
    const res = await fetch(`${BACKEND_URL}/api/portfolio`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch portfolio');
    return res.json();
  },

  // Orders
  placeOrder: async (ticker: string, side: string, qty: number) => {
    const res = await fetch(`${BACKEND_URL}/api/orders`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ ticker, side, qty, order_type: 'market' }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.detail || 'Order failed');
    }
    return res.json();
  },
  getOrders: async () => {
    const res = await fetch(`${BACKEND_URL}/api/orders`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch orders');
    return res.json();
  },

  // Backtest
  runBacktest: async (ticker: string, strategy: string, startDate: string, endDate: string, capital = 10000) => {
    const res = await fetch(`${BACKEND_URL}/api/backtest`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ ticker, strategy, start_date: startDate, end_date: endDate, initial_capital: capital }),
    });
    if (!res.ok) throw new Error('Backtest failed');
    return res.json();
  },
  getBacktests: async () => {
    const res = await fetch(`${BACKEND_URL}/api/backtests`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch backtests');
    return res.json();
  },

  // Settings
  getSettings: async () => {
    const res = await fetch(`${BACKEND_URL}/api/settings`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch settings');
    return res.json();
  },
  updateSettings: async (data: any) => {
    const res = await fetch(`${BACKEND_URL}/api/settings`, {
      method: 'PUT',
      headers: await authHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to update settings');
    return res.json();
  },
  toggleKillSwitch: async () => {
    const res = await fetch(`${BACKEND_URL}/api/settings/kill-switch`, {
      method: 'POST',
      headers: await authHeaders(),
    });
    if (!res.ok) throw new Error('Failed to toggle kill switch');
    return res.json();
  },

  // HFT / Quant-Arch
  getHftStatus: async () => {
    const res = await fetch(`${BACKEND_URL}/api/hft/status`);
    if (!res.ok) throw new Error('HFT system unreachable');
    return res.json();
  },
  getHftMetrics: async () => {
    const res = await fetch(`${BACKEND_URL}/api/hft/metrics`, { headers: await authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch HFT metrics');
    return res.json();
  },
};
