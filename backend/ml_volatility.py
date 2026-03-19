import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from strategies.base import BaseStrategy

class HighVolatilityMLStrategy(BaseStrategy):
    """
    Machine Learning strategy using Random Forest to predict price direction
    based on volatility and momentum indicators. Designed for high volatility assets.
    """
    def __init__(self, train_window: int = 252, rf_estimators: int = 100, confidence_threshold: float = 0.55):
        """
        Args:
            train_window: Number of historical days to use for initial training.
            rf_estimators: Number of trees in the Random Forest.
            confidence_threshold: Minimum probability required to trigger a trade (reduces false signals).
        """
        self.train_window = train_window
        self.rf_estimators = rf_estimators
        self.confidence_threshold = confidence_threshold
        self.model = RandomForestClassifier(
            n_estimators=self.rf_estimators,
            max_depth=5,
            min_samples_leaf=5,
            random_state=42,
            n_jobs=-1
        )
        
    def _calculate_features(self, df: pd.DataFrame) -> pd.DataFrame:
        """Calculate technical features for the ML model."""
        df = df.copy()
        
        # Target: 1 if next day's return is positive, else -1
        # We shift(-1) so today's features predict tomorrow's return
        df['returns'] = df['Close'].pct_change()
        df['target'] = np.where(df['returns'].shift(-1) > 0, 1, -1)
        
        # Volatility: ATR (14-day)
        high_low = df['High'] - df['Low']
        high_close = np.abs(df['High'] - df['Close'].shift())
        low_close = np.abs(df['Low'] - df['Close'].shift())
        ranges = pd.concat([high_low, high_close, low_close], axis=1)
        true_range = np.max(ranges, axis=1)
        df['atr_14'] = true_range.rolling(14).mean()
        
        # Momentum: RSI (14-day)
        delta = df['Close'].diff()
        gain = delta.where(delta > 0, 0.0)
        loss = -delta.where(delta < 0, 0.0)
        
        avg_gain = gain.rolling(window=14).mean()
        avg_loss = loss.rolling(window=14).mean()
        
        # Prevent division by zero
        rs = avg_gain / avg_loss.replace(0, np.nan)
        df['rsi_14'] = 100 - (100 / (1 + rs))
        df['rsi_14'] = df['rsi_14'].fillna(100) # If loss is 0, RSI is 100
        
        # Bollinger Bands Width (20-day)
        sma_20 = df['Close'].rolling(window=20).mean()
        std_20 = df['Close'].rolling(window=20).std()
        upper_bb = sma_20 + (std_20 * 2)
        lower_bb = sma_20 - (std_20 * 2)
        df['bb_width'] = (upper_bb - lower_bb) / sma_20
        
        # Rolling Volatility (20-day returns std)
        df['volatility_20'] = df['returns'].rolling(window=20).std()

        # Rolling Returns
        df['return_5d'] = df['Close'].pct_change(periods=5)
        df['return_20d'] = df['Close'].pct_change(periods=20)
        
        # Drop rows with inf/nan except for target (which will be nan on the very last row usually)
        df = df.replace([np.inf, -np.inf], np.nan)
        
        return df

    def generate_signals(self, data: pd.DataFrame) -> pd.Series:
        """Generate signals using expanding window backtesting."""
        df = self._calculate_features(data)
        
        features = [
            'returns', 'atr_14', 'rsi_14', 'bb_width', 
            'volatility_20', 'return_5d', 'return_20d'
        ]
        
        # Initialize signals to 0 (hold)
        signals = pd.Series(0, index=df.index, dtype=int)
        
        # Find the first index where all features are available
        # We need enough valid data to drop NAs and still have train_window size
        valid_df = df.dropna(subset=features)
        
        if len(valid_df) < self.train_window + 20:
            print("Warning: Not enough data to train the ML model.")
            return signals
            
        # We start trading after 'train_window' valid days
        start_trade_loc = valid_df.index.get_loc(valid_df.index[self.train_window])
        start_trade_idx_value = valid_df.index[start_trade_loc]
        start_idx_num = df.index.get_loc(start_trade_idx_value)
        
        # Train periodically to save time (e.g., every 20 days - roughly monthly)
        RETRAIN_PERIOD = 20
        days_since_last_train = RETRAIN_PERIOD  # Force train on first day
        
        print(f"Initial ML training with {self.train_window} days. Commencing trading on {start_trade_idx_value.date()}...")
        
        for i in range(start_idx_num, len(df)):
            current_date = df.index[i]
            
            # 1. Periodically retrain model using expanding window
            if days_since_last_train >= RETRAIN_PERIOD:
                # Get historical data STRICTLY before the current date to prevent lookahead
                # Target at i-1 is the return of i, which is actually fine to train on up to i-2
                # Note: target at day t is np.where(returns[t+1] > 0). 
                # So the target at i-1 requires knowing close at i. 
                # Therefore, we can only safely use data up to i-2 for training when predicting day i.
                
                train_data = df.iloc[:i-1].dropna(subset=features + ['target'])
                
                if len(train_data) > 0:
                    X_train = train_data[features]
                    y_train = train_data['target']
                    self.model.fit(X_train, y_train)
                    
                days_since_last_train = 0
            
            # 2. Predict today's signal
            current_features = df.iloc[[i]][features]
            
            if not current_features.isna().any(axis=1).iloc[0]:
                proba = self.model.predict_proba(current_features)[0]
                # proba[1] is the probability of class 1 (Positive return / Buy)
                # proba[0] is the probability of class -1 (Negative return / Sell)
                
                if len(self.model.classes_) == 2 and self.model.classes_[1] == 1:
                    prob_buy = proba[1]
                else:
                    prob_buy = proba[0] if self.model.classes_[0] == 1 else 0.0

                if prob_buy >= self.confidence_threshold:
                    signals.iloc[i] = 1
                elif prob_buy <= (1.0 - self.confidence_threshold):
                    signals.iloc[i] = -1
                else:
                    signals.iloc[i] = 0 # Hold (no confidence)
            else:
                signals.iloc[i] = signals.iloc[i-1] # Hold previous position if data missing
                
            days_since_last_train += 1
            
        return signals
