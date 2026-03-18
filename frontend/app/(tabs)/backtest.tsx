import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

const STRATEGIES = [
  { id: 'sma_crossover', name: 'SMA Crossover', desc: '10/20-day moving average crossover', icon: 'analytics' },
  { id: 'rsi', name: 'RSI Strategy', desc: 'Buy oversold (RSI<30), sell overbought (RSI>70)', icon: 'pulse' },
  { id: 'macd', name: 'MACD Strategy', desc: 'MACD signal line crossover', icon: 'trending-up' },
];

export default function BacktestScreen() {
  const [ticker, setTicker] = useState('AAPL');
  const [strategy, setStrategy] = useState('sma_crossover');
  const [capital, setCapital] = useState('10000');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useFocusEffect(useCallback(() => {
    api.getBacktests().then(d => setHistory(d.backtests || [])).catch(() => {});
  }, []));

  const runBacktest = async () => {
    if (!ticker.trim()) return;
    setLoading(true);
    setResult(null);
    try {
      const endDate = new Date().toISOString().split('T')[0];
      const startDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const data = await api.runBacktest(ticker.trim().toUpperCase(), strategy, startDate, endDate, Number(capital) || 10000);
      setResult(data);
      api.getBacktests().then(d => setHistory(d.backtests || [])).catch(() => {});
    } catch (e: any) {
      setResult({ error: e.message || 'Backtest failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.title}>Backtesting Engine</Text>
          <Text style={styles.subtitle}>Test strategies against historical data</Text>

          {/* Config */}
          <View style={styles.card}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>TICKER SYMBOL</Text>
              <TextInput
                testID="backtest-ticker"
                style={styles.input}
                value={ticker}
                onChangeText={setTicker}
                autoCapitalize="characters"
                placeholderTextColor={Colors.textTertiary}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>INITIAL CAPITAL ($)</Text>
              <TextInput
                testID="backtest-capital"
                style={styles.input}
                value={capital}
                onChangeText={setCapital}
                keyboardType="numeric"
                placeholderTextColor={Colors.textTertiary}
              />
            </View>

            <Text style={styles.label}>STRATEGY</Text>
            {STRATEGIES.map((s) => (
              <TouchableOpacity
                key={s.id}
                testID={`strategy-${s.id}`}
                style={[styles.strategyCard, strategy === s.id && styles.strategyActive]}
                onPress={() => setStrategy(s.id)}
                activeOpacity={0.7}
              >
                <Ionicons name={s.icon as any} size={22} color={strategy === s.id ? Colors.primary : Colors.textTertiary} />
                <View style={styles.strategyInfo}>
                  <Text style={[styles.strategyName, strategy === s.id && styles.strategyNameActive]}>{s.name}</Text>
                  <Text style={styles.strategyDesc}>{s.desc}</Text>
                </View>
                {strategy === s.id && <Ionicons name="checkmark-circle" size={22} color={Colors.primary} />}
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              testID="run-backtest-btn"
              style={[styles.runBtn, loading && styles.btnDisabled]}
              onPress={runBacktest}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="play" size={20} color="#fff" />
                  <Text style={styles.runBtnText}>Run Backtest</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Results */}
          {result && !result.error && (
            <View style={styles.resultCard}>
              <Text style={styles.resultTitle}>Results: {result.ticker} - {result.strategy?.toUpperCase()}</Text>
              <Text style={styles.resultPeriod}>{result.period}</Text>

              <View style={styles.resultGrid}>
                <View style={styles.resultItem}>
                  <Text style={styles.resultLabel}>Final Value</Text>
                  <Text style={styles.resultValue}>${result.final_value?.toLocaleString()}</Text>
                </View>
                <View style={styles.resultItem}>
                  <Text style={styles.resultLabel}>Strategy Return</Text>
                  <Text style={[styles.resultValue, { color: result.total_return_pct >= 0 ? Colors.profit : Colors.loss }]}>
                    {result.total_return_pct >= 0 ? '+' : ''}{result.total_return_pct?.toFixed(2)}%
                  </Text>
                </View>
                <View style={styles.resultItem}>
                  <Text style={styles.resultLabel}>Buy & Hold</Text>
                  <Text style={[styles.resultValue, { color: result.buy_hold_return_pct >= 0 ? Colors.profit : Colors.loss }]}>
                    {result.buy_hold_return_pct >= 0 ? '+' : ''}{result.buy_hold_return_pct?.toFixed(2)}%
                  </Text>
                </View>
                <View style={styles.resultItem}>
                  <Text style={styles.resultLabel}>Outperformance</Text>
                  <Text style={[styles.resultValue, { color: result.outperformance >= 0 ? Colors.profit : Colors.loss }]}>
                    {result.outperformance >= 0 ? '+' : ''}{result.outperformance?.toFixed(2)}%
                  </Text>
                </View>
              </View>

              <View style={styles.tradesSummary}>
                <Ionicons name="swap-vertical" size={16} color={Colors.textSecondary} />
                <Text style={styles.tradesText}>{result.total_trades} trades executed</Text>
              </View>

              {/* Recent Trades */}
              {result.trades && result.trades.length > 0 && (
                <View style={styles.tradesSection}>
                  <Text style={styles.tradesTitle}>Trade Log</Text>
                  {result.trades.slice(-8).map((t: any, i: number) => (
                    <View key={i} style={styles.tradeRow}>
                      <View style={[styles.tradeBadge, { backgroundColor: t.action === 'BUY' ? Colors.profitGlow : Colors.lossGlow }]}>
                        <Text style={[styles.tradeAction, { color: t.action === 'BUY' ? Colors.profit : Colors.loss }]}>{t.action}</Text>
                      </View>
                      <Text style={styles.tradeDate}>{t.date}</Text>
                      <Text style={styles.tradePrice}>${t.price}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {result?.error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={20} color={Colors.loss} />
              <Text style={styles.errorText}>{result.error}</Text>
            </View>
          )}

          {/* History */}
          {history.length > 0 && (
            <TouchableOpacity style={styles.historyToggle} onPress={() => setShowHistory(!showHistory)}>
              <Text style={styles.historyToggleText}>Past Backtests ({history.length})</Text>
              <Ionicons name={showHistory ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
          {showHistory && history.map((h: any, i: number) => (
            <View key={i} style={styles.historyCard}>
              <View style={styles.historyRow}>
                <Text style={styles.historyTicker}>{h.ticker} - {h.strategy}</Text>
                <Text style={[styles.historyReturn, { color: h.total_return_pct >= 0 ? Colors.profit : Colors.loss }]}>
                  {h.total_return_pct >= 0 ? '+' : ''}{h.total_return_pct?.toFixed(2)}%
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  scroll: { padding: Spacing.xl, paddingBottom: 100 },
  title: { fontSize: 28, fontWeight: '800', color: Colors.textPrimary },
  subtitle: { fontSize: 15, color: Colors.textSecondary, marginTop: Spacing.xs, marginBottom: Spacing.xl },
  card: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.xl,
  },
  inputGroup: { marginBottom: Spacing.l },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 0.5, marginBottom: Spacing.s },
  input: {
    height: 48, backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.l, color: Colors.textPrimary, fontSize: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  strategyCard: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.m,
    backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    padding: Spacing.l, marginBottom: Spacing.s, borderWidth: 1, borderColor: Colors.border,
  },
  strategyActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryGlow },
  strategyInfo: { flex: 1 },
  strategyName: { color: Colors.textPrimary, fontWeight: '600', fontSize: 15 },
  strategyNameActive: { color: Colors.primary },
  strategyDesc: { color: Colors.textTertiary, fontSize: 12, marginTop: 2 },
  runBtn: {
    flexDirection: 'row', height: 52, backgroundColor: Colors.primary, borderRadius: BorderRadius.full,
    justifyContent: 'center', alignItems: 'center', gap: Spacing.s, marginTop: Spacing.l,
  },
  btnDisabled: { opacity: 0.6 },
  runBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  resultCard: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.xl,
  },
  resultTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  resultPeriod: { fontSize: 13, color: Colors.textTertiary, marginBottom: Spacing.l },
  resultGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.m },
  resultItem: {
    width: '47%', backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    padding: Spacing.l,
  },
  resultLabel: { fontSize: 11, color: Colors.textTertiary, fontWeight: '600', letterSpacing: 0.5, marginBottom: 4 },
  resultValue: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  tradesSummary: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginTop: Spacing.l },
  tradesText: { color: Colors.textSecondary, fontSize: 14 },
  tradesSection: { marginTop: Spacing.l },
  tradesTitle: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary, marginBottom: Spacing.m },
  tradeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, marginBottom: Spacing.s },
  tradeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, minWidth: 42, alignItems: 'center' },
  tradeAction: { fontWeight: '700', fontSize: 11 },
  tradeDate: { color: Colors.textTertiary, fontSize: 12, flex: 1 },
  tradePrice: { color: Colors.textPrimary, fontWeight: '600', fontSize: 13 },
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.s,
    backgroundColor: Colors.lossGlow, padding: Spacing.l, borderRadius: BorderRadius.sm, marginBottom: Spacing.xl,
  },
  errorText: { color: Colors.loss, fontSize: 14, flex: 1 },
  historyToggle: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: Spacing.l, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  historyToggleText: { color: Colors.textSecondary, fontSize: 15, fontWeight: '600' },
  historyCard: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.sm,
    padding: Spacing.l, marginBottom: Spacing.s, borderWidth: 1, borderColor: Colors.border,
  },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyTicker: { color: Colors.textPrimary, fontWeight: '600', fontSize: 14 },
  historyReturn: { fontWeight: '700', fontSize: 15 },
});
