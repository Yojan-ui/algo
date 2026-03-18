import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  TextInput, KeyboardAvoidingView, Platform, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-gifted-charts';
import { api } from '../../src/api';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

const screenWidth = Dimensions.get('window').width;

export default function StockDetailScreen() {
  const { ticker } = useLocalSearchParams<{ ticker: string }>();
  const router = useRouter();
  const [history, setHistory] = useState<any[]>([]);
  const [info, setInfo] = useState<any>(null);
  const [indicators, setIndicators] = useState<any>(null);
  const [prediction, setPrediction] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [period, setPeriod] = useState('6mo');
  const [qty, setQty] = useState('1');
  const [orderMsg, setOrderMsg] = useState('');
  const [ordering, setOrdering] = useState(false);
  const [activeTab, setActiveTab] = useState<'chart' | 'predict' | 'indicators'>('chart');

  useEffect(() => {
    loadAllData();
  }, [ticker, period]);

  const loadAllData = async () => {
    if (!ticker) return;
    setLoading(true);
    try {
      const [histData, infoData, indData] = await Promise.all([
        api.getHistory(ticker, period),
        api.getStockInfo(ticker).catch(() => null),
        api.getIndicators(ticker).catch(() => null),
      ]);
      setHistory(histData.data || []);
      setInfo(infoData);
      setIndicators(indData?.indicators);
    } catch (e) {
      console.log('Load error:', e);
    } finally {
      setLoading(false);
    }
  };

  const runPrediction = async () => {
    if (!ticker) return;
    setPredicting(true);
    try {
      const data = await api.predict(ticker, 7);
      setPrediction(data);
      setActiveTab('predict');
    } catch (e: any) {
      setPrediction({ error: e.message });
    } finally {
      setPredicting(false);
    }
  };

  const placeOrder = async (side: 'buy' | 'sell') => {
    if (!qty || Number(qty) <= 0) return;
    setOrdering(true);
    setOrderMsg('');
    try {
      const result = await api.placeOrder(ticker!, side, Number(qty));
      setOrderMsg(`${side.toUpperCase()} filled: ${result.qty} @ $${result.price}`);
    } catch (e: any) {
      setOrderMsg(e.message || 'Order failed');
    } finally {
      setOrdering(false);
    }
  };

  const chartData = history.map((d, i) => ({
    value: d.close,
    label: i % Math.max(1, Math.floor(history.length / 6)) === 0 ? d.date.slice(5) : '',
    dataPointText: '',
  }));

  const currentPrice = history.length > 0 ? history[history.length - 1].close : 0;
  const prevPrice = history.length > 1 ? history[history.length - 2].close : currentPrice;
  const change = currentPrice - prevPrice;
  const changePct = prevPrice > 0 ? (change / prevPrice) * 100 : 0;
  const isUp = change >= 0;

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadText}>Loading {ticker}...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.headerInfo}>
              <Text style={styles.tickerTitle}>{ticker}</Text>
              <Text style={styles.companyName}>{info?.name || ticker}</Text>
            </View>
          </View>

          {/* Price */}
          <View style={styles.priceSection}>
            <Text testID="current-price" style={styles.price}>${currentPrice.toFixed(2)}</Text>
            <View style={[styles.changeBadge, { backgroundColor: isUp ? Colors.profitGlow : Colors.lossGlow }]}>
              <Ionicons name={isUp ? 'trending-up' : 'trending-down'} size={16} color={isUp ? Colors.profit : Colors.loss} />
              <Text style={[styles.changeText, { color: isUp ? Colors.profit : Colors.loss }]}>
                {isUp ? '+' : ''}{change.toFixed(2)} ({changePct.toFixed(2)}%)
              </Text>
            </View>
          </View>

          {/* Period Tabs */}
          <View style={styles.periodRow}>
            {['1mo', '3mo', '6mo', '1y', '2y'].map((p) => (
              <TouchableOpacity
                key={p}
                testID={`period-${p}`}
                style={[styles.periodBtn, period === p && styles.periodBtnActive]}
                onPress={() => setPeriod(p)}
              >
                <Text style={[styles.periodText, period === p && styles.periodTextActive]}>{p.toUpperCase()}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Tabs */}
          <View style={styles.tabRow}>
            {[
              { id: 'chart', label: 'Chart', icon: 'stats-chart' },
              { id: 'predict', label: 'AI Predict', icon: 'flash' },
              { id: 'indicators', label: 'Indicators', icon: 'analytics' },
            ].map((tab) => (
              <TouchableOpacity
                key={tab.id}
                testID={`tab-${tab.id}`}
                style={[styles.tabBtn, activeTab === tab.id && styles.tabBtnActive]}
                onPress={() => setActiveTab(tab.id as any)}
              >
                <Ionicons name={tab.icon as any} size={16} color={activeTab === tab.id ? Colors.primary : Colors.textTertiary} />
                <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>{tab.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Chart Tab */}
          {activeTab === 'chart' && chartData.length > 0 && (
            <View style={styles.chartCard}>
              <LineChart
                data={chartData}
                width={screenWidth - 80}
                height={200}
                color={isUp ? Colors.profit : Colors.loss}
                thickness={2}
                startFillColor={isUp ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}
                endFillColor="transparent"
                areaChart
                hideDataPoints
                hideRules
                yAxisColor="transparent"
                xAxisColor={Colors.border}
                yAxisTextStyle={{ color: Colors.textTertiary, fontSize: 10 }}
                xAxisLabelTextStyle={{ color: Colors.textTertiary, fontSize: 9 }}
                noOfSections={4}
                curved
                initialSpacing={8}
                endSpacing={8}
                spacing={(screenWidth - 100) / Math.max(chartData.length - 1, 1)}
              />
            </View>
          )}

          {/* Prediction Tab */}
          {activeTab === 'predict' && (
            <View style={styles.predictionCard}>
              {!prediction ? (
                <TouchableOpacity
                  testID="run-prediction-btn"
                  style={styles.predictBtn}
                  onPress={runPrediction}
                  disabled={predicting}
                  activeOpacity={0.8}
                >
                  {predicting ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="flash" size={20} color="#fff" />
                      <Text style={styles.predictBtnText}>Run AI Prediction (7-day)</Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : prediction.error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={18} color={Colors.loss} />
                  <Text style={styles.errorText}>{prediction.error}</Text>
                </View>
              ) : (
                <>
                  <View style={styles.predHeader}>
                    <View style={[styles.trendBadge, { backgroundColor: prediction.trend === 'bullish' ? Colors.profitGlow : Colors.lossGlow }]}>
                      <Ionicons
                        name={prediction.trend === 'bullish' ? 'arrow-up' : 'arrow-down'}
                        size={16}
                        color={prediction.trend === 'bullish' ? Colors.profit : Colors.loss}
                      />
                      <Text style={[styles.trendText, { color: prediction.trend === 'bullish' ? Colors.profit : Colors.loss }]}>
                        {prediction.trend?.toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.confidenceBadge}>
                      <Text style={styles.confidenceText}>{prediction.confidence?.toFixed(0)}% confidence</Text>
                    </View>
                  </View>

                  {/* Prediction Prices */}
                  <View style={styles.predGrid}>
                    {prediction.predictions?.slice(0, 4).map((p: any, i: number) => (
                      <View key={i} style={styles.predItem}>
                        <Text style={styles.predDate}>Day {i + 1}</Text>
                        <Text style={styles.predPrice}>${p.predicted_price?.toFixed(2)}</Text>
                        <Text style={styles.predRange}>${p.lower_bound?.toFixed(2)} - ${p.upper_bound?.toFixed(2)}</Text>
                      </View>
                    ))}
                  </View>

                  {/* AI Analysis */}
                  {prediction.ai_analysis && (
                    <View style={styles.aiBox}>
                      <View style={styles.aiHeader}>
                        <Ionicons name="sparkles" size={16} color={Colors.accentYellow} />
                        <Text style={styles.aiTitle}>AI Analysis (GPT-5.2)</Text>
                      </View>
                      <Text style={styles.aiText}>{prediction.ai_analysis}</Text>
                    </View>
                  )}

                  <TouchableOpacity
                    testID="rerun-prediction-btn"
                    style={styles.rerunBtn}
                    onPress={runPrediction}
                    disabled={predicting}
                  >
                    {predicting ? <ActivityIndicator color={Colors.primary} size="small" /> : (
                      <Text style={styles.rerunText}>Refresh Prediction</Text>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}

          {/* Indicators Tab */}
          {activeTab === 'indicators' && indicators && (
            <View style={styles.indicatorsCard}>
              {[
                { label: 'RSI (14)', value: indicators.rsi?.toFixed(2), status: indicators.rsi > 70 ? 'Overbought' : indicators.rsi < 30 ? 'Oversold' : 'Neutral', color: indicators.rsi > 70 ? Colors.loss : indicators.rsi < 30 ? Colors.profit : Colors.textSecondary },
                { label: 'MACD', value: indicators.macd?.toFixed(4), status: indicators.macd > indicators.signal ? 'Bullish' : 'Bearish', color: indicators.macd > indicators.signal ? Colors.profit : Colors.loss },
                { label: 'Signal Line', value: indicators.signal?.toFixed(4), status: '', color: Colors.textSecondary },
                { label: 'SMA 20', value: indicators.sma_20 ? `$${indicators.sma_20.toFixed(2)}` : 'N/A', status: currentPrice > (indicators.sma_20 || 0) ? 'Above' : 'Below', color: currentPrice > (indicators.sma_20 || 0) ? Colors.profit : Colors.loss },
                { label: 'SMA 50', value: indicators.sma_50 ? `$${indicators.sma_50.toFixed(2)}` : 'N/A', status: currentPrice > (indicators.sma_50 || 0) ? 'Above' : 'Below', color: currentPrice > (indicators.sma_50 || 0) ? Colors.profit : Colors.loss },
                { label: 'EMA 12', value: indicators.ema_12 ? `$${indicators.ema_12.toFixed(2)}` : 'N/A', status: '', color: Colors.textSecondary },
                { label: 'EMA 26', value: indicators.ema_26 ? `$${indicators.ema_26.toFixed(2)}` : 'N/A', status: '', color: Colors.textSecondary },
              ].map((ind, i) => (
                <View key={i} style={styles.indRow}>
                  <Text style={styles.indLabel}>{ind.label}</Text>
                  <View style={styles.indRight}>
                    <Text style={styles.indValue}>{ind.value || 'N/A'}</Text>
                    {ind.status ? <Text style={[styles.indStatus, { color: ind.color }]}>{ind.status}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Quick Trade */}
          <View style={styles.tradeCard}>
            <Text style={styles.tradeTitle}>Quick Trade</Text>
            <View style={styles.tradeRow}>
              <TextInput
                testID="quick-trade-qty"
                style={styles.tradeInput}
                value={qty}
                onChangeText={setQty}
                keyboardType="numeric"
                placeholder="Qty"
                placeholderTextColor={Colors.textTertiary}
              />
              <TouchableOpacity
                testID="quick-buy-btn"
                style={styles.buyBtn}
                onPress={() => placeOrder('buy')}
                disabled={ordering}
                activeOpacity={0.8}
              >
                {ordering ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.tradeBtnText}>BUY</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                testID="quick-sell-btn"
                style={styles.sellBtn}
                onPress={() => placeOrder('sell')}
                disabled={ordering}
                activeOpacity={0.8}
              >
                {ordering ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.tradeBtnText}>SELL</Text>}
              </TouchableOpacity>
            </View>
            {orderMsg ? (
              <Text style={[styles.orderMsg, { color: orderMsg.includes('filled') ? Colors.profit : Colors.loss }]}>
                {orderMsg}
              </Text>
            ) : null}
          </View>

          {/* Stock Info */}
          {info && (
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Stock Info</Text>
              {[
                { label: 'Sector', value: info.sector },
                { label: 'Industry', value: info.industry },
                { label: 'Market Cap', value: info.market_cap ? `$${(info.market_cap / 1e9).toFixed(2)}B` : 'N/A' },
                { label: 'P/E Ratio', value: info.pe_ratio ? info.pe_ratio.toFixed(2) : 'N/A' },
                { label: '52W High', value: info.fifty_two_week_high ? `$${info.fifty_two_week_high.toFixed(2)}` : 'N/A' },
                { label: '52W Low', value: info.fifty_two_week_low ? `$${info.fifty_two_week_low.toFixed(2)}` : 'N/A' },
              ].map((item, i) => (
                <View key={i} style={styles.infoRow}>
                  <Text style={styles.infoLabel}>{item.label}</Text>
                  <Text style={styles.infoValue}>{item.value || 'N/A'}</Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadText: { color: Colors.textSecondary, marginTop: Spacing.m },
  scroll: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.l, marginBottom: Spacing.l },
  backBtn: { padding: Spacing.s },
  headerInfo: {},
  tickerTitle: { fontSize: 28, fontWeight: '800', color: Colors.textPrimary },
  companyName: { fontSize: 14, color: Colors.textSecondary, marginTop: 2 },
  priceSection: { marginBottom: Spacing.l },
  price: { fontSize: 40, fontWeight: '800', color: Colors.textPrimary, letterSpacing: -1 },
  changeBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.m, paddingVertical: 6, borderRadius: BorderRadius.full, alignSelf: 'flex-start', marginTop: Spacing.s },
  changeText: { fontSize: 15, fontWeight: '700' },
  periodRow: { flexDirection: 'row', gap: Spacing.s, marginBottom: Spacing.l },
  periodBtn: { paddingHorizontal: Spacing.l, paddingVertical: Spacing.s, borderRadius: BorderRadius.full, backgroundColor: Colors.surfaceSecondary },
  periodBtnActive: { backgroundColor: Colors.primary },
  periodText: { color: Colors.textTertiary, fontSize: 13, fontWeight: '600' },
  periodTextActive: { color: '#fff' },
  tabRow: { flexDirection: 'row', backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm, padding: 4, marginBottom: Spacing.l },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.m, borderRadius: 6 },
  tabBtnActive: { backgroundColor: Colors.surfacePrimary },
  tabText: { fontSize: 13, fontWeight: '600', color: Colors.textTertiary },
  tabTextActive: { color: Colors.primary },
  chartCard: { backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg, padding: Spacing.l, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l, overflow: 'hidden' },
  predictionCard: { backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg, padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l },
  predictBtn: { flexDirection: 'row', height: 52, backgroundColor: Colors.accentYellow, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center', gap: Spacing.s },
  predictBtnText: { color: '#000', fontSize: 16, fontWeight: '700' },
  predHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.l },
  trendBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.m, paddingVertical: 6, borderRadius: BorderRadius.full },
  trendText: { fontWeight: '800', fontSize: 14 },
  confidenceBadge: { backgroundColor: Colors.surfaceSecondary, paddingHorizontal: Spacing.m, paddingVertical: 6, borderRadius: BorderRadius.full },
  confidenceText: { color: Colors.textSecondary, fontSize: 13, fontWeight: '600' },
  predGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.m, marginBottom: Spacing.l },
  predItem: { width: '47%', backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm, padding: Spacing.l },
  predDate: { color: Colors.textTertiary, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  predPrice: { color: Colors.textPrimary, fontSize: 20, fontWeight: '800', marginTop: 4 },
  predRange: { color: Colors.textTertiary, fontSize: 11, marginTop: 4 },
  aiBox: { backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm, padding: Spacing.l, marginBottom: Spacing.l, borderLeftWidth: 3, borderLeftColor: Colors.accentYellow },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.s },
  aiTitle: { color: Colors.accentYellow, fontSize: 13, fontWeight: '700' },
  aiText: { color: Colors.textSecondary, fontSize: 14, lineHeight: 22 },
  rerunBtn: { alignItems: 'center', paddingVertical: Spacing.m },
  rerunText: { color: Colors.primary, fontSize: 14, fontWeight: '600' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, backgroundColor: Colors.lossGlow, padding: Spacing.l, borderRadius: BorderRadius.sm },
  errorText: { color: Colors.loss, fontSize: 14, flex: 1 },
  indicatorsCard: { backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg, padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l },
  indRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.m, borderBottomWidth: 1, borderBottomColor: Colors.border },
  indLabel: { color: Colors.textSecondary, fontSize: 14, fontWeight: '500' },
  indRight: { alignItems: 'flex-end' },
  indValue: { color: Colors.textPrimary, fontWeight: '700', fontSize: 15 },
  indStatus: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  tradeCard: { backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg, padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l },
  tradeTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: Spacing.l },
  tradeRow: { flexDirection: 'row', gap: Spacing.m },
  tradeInput: { flex: 1, height: 48, backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm, paddingHorizontal: Spacing.l, color: Colors.textPrimary, fontSize: 16, borderWidth: 1, borderColor: Colors.border },
  buyBtn: { height: 48, paddingHorizontal: Spacing.xl, backgroundColor: Colors.profit, borderRadius: BorderRadius.sm, justifyContent: 'center', alignItems: 'center' },
  sellBtn: { height: 48, paddingHorizontal: Spacing.xl, backgroundColor: Colors.loss, borderRadius: BorderRadius.sm, justifyContent: 'center', alignItems: 'center' },
  tradeBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  orderMsg: { marginTop: Spacing.m, fontSize: 13, fontWeight: '500' },
  infoCard: { backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg, padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border },
  infoTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: Spacing.l },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.m, borderBottomWidth: 1, borderBottomColor: Colors.border },
  infoLabel: { color: Colors.textSecondary, fontSize: 14 },
  infoValue: { color: Colors.textPrimary, fontWeight: '600', fontSize: 14 },
});
