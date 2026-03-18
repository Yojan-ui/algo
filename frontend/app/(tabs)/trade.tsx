import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

export default function TradeScreen() {
  const [ticker, setTicker] = useState('');
  const [qty, setQty] = useState('');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [message, setMessage] = useState('');

  const loadOrders = async () => {
    try {
      const data = await api.getOrders();
      setOrders(data.orders || []);
    } catch (e) {
      console.log('Orders load error:', e);
    } finally {
      setLoadingOrders(false);
    }
  };

  useFocusEffect(useCallback(() => { loadOrders(); }, []));

  const handleTrade = async () => {
    if (!ticker.trim() || !qty.trim() || isNaN(Number(qty)) || Number(qty) <= 0) {
      setMessage('Enter a valid ticker and quantity');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const result = await api.placeOrder(ticker.trim().toUpperCase(), side, Number(qty));
      setMessage(`${side.toUpperCase()} order filled: ${result.qty} shares of ${result.ticker} @ $${result.price}`);
      setTicker('');
      setQty('');
      loadOrders();
    } catch (e: any) {
      setMessage(e.message || 'Order failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.title}>Trade</Text>
          <Text style={styles.subtitle}>Paper trading mode active</Text>

          {/* Order Form */}
          <View style={styles.card}>
            <View style={styles.sideRow}>
              <TouchableOpacity
                testID="buy-side-btn"
                style={[styles.sideBtn, side === 'buy' && styles.sideBtnBuy]}
                onPress={() => setSide('buy')}
              >
                <Ionicons name="arrow-up-circle" size={20} color={side === 'buy' ? '#fff' : Colors.profit} />
                <Text style={[styles.sideText, side === 'buy' && styles.sideTextActive]}>BUY</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="sell-side-btn"
                style={[styles.sideBtn, side === 'sell' && styles.sideBtnSell]}
                onPress={() => setSide('sell')}
              >
                <Ionicons name="arrow-down-circle" size={20} color={side === 'sell' ? '#fff' : Colors.loss} />
                <Text style={[styles.sideText, side === 'sell' && styles.sideTextActive]}>SELL</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>TICKER SYMBOL</Text>
              <TextInput
                testID="trade-ticker-input"
                style={styles.input}
                placeholder="e.g. AAPL"
                placeholderTextColor={Colors.textTertiary}
                value={ticker}
                onChangeText={setTicker}
                autoCapitalize="characters"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>QUANTITY</Text>
              <TextInput
                testID="trade-qty-input"
                style={styles.input}
                placeholder="Number of shares"
                placeholderTextColor={Colors.textTertiary}
                value={qty}
                onChangeText={setQty}
                keyboardType="numeric"
              />
            </View>

            {message ? (
              <View style={[styles.msgBox, message.includes('filled') ? styles.msgSuccess : styles.msgError]}>
                <Ionicons
                  name={message.includes('filled') ? 'checkmark-circle' : 'alert-circle'}
                  size={16}
                  color={message.includes('filled') ? Colors.profit : Colors.loss}
                />
                <Text style={[styles.msgText, { color: message.includes('filled') ? Colors.profit : Colors.loss }]}>
                  {message}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              testID="place-order-btn"
              style={[styles.tradeBtn, side === 'buy' ? styles.tradeBtnBuy : styles.tradeBtnSell, loading && styles.btnDisabled]}
              onPress={handleTrade}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.tradeBtnText}>
                  {side === 'buy' ? 'Place Buy Order' : 'Place Sell Order'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Order History */}
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Recent Orders</Text>
            <Text style={styles.historyCount}>{orders.length}</Text>
          </View>

          {loadingOrders ? (
            <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
          ) : orders.length > 0 ? (
            orders.slice(0, 15).map((order: any, i: number) => (
              <View key={i} testID={`order-${i}`} style={styles.orderCard}>
                <View style={styles.orderLeft}>
                  <View style={[styles.orderBadge, { backgroundColor: order.side === 'buy' ? Colors.profitGlow : Colors.lossGlow }]}>
                    <Text style={[styles.orderSide, { color: order.side === 'buy' ? Colors.profit : Colors.loss }]}>
                      {order.side?.toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.orderTicker}>{order.ticker}</Text>
                    <Text style={styles.orderQty}>{order.qty} shares @ ${order.price}</Text>
                  </View>
                </View>
                <View style={styles.orderRight}>
                  <Text style={styles.orderTotal}>${order.total?.toFixed(2)}</Text>
                  <Text style={styles.orderDate}>{new Date(order.created_at).toLocaleDateString()}</Text>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={40} color={Colors.textTertiary} />
              <Text style={styles.emptyText}>No orders yet</Text>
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
  scroll: { padding: Spacing.xl, paddingBottom: 100 },
  title: { fontSize: 28, fontWeight: '800', color: Colors.textPrimary },
  subtitle: { fontSize: 15, color: Colors.profit, marginTop: Spacing.xs, marginBottom: Spacing.xl },
  card: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.xl,
  },
  sideRow: { flexDirection: 'row', gap: Spacing.m, marginBottom: Spacing.xl },
  sideBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s,
    paddingVertical: Spacing.m, borderRadius: BorderRadius.sm,
    backgroundColor: Colors.surfaceSecondary, borderWidth: 1, borderColor: Colors.border,
  },
  sideBtnBuy: { backgroundColor: Colors.profit, borderColor: Colors.profit },
  sideBtnSell: { backgroundColor: Colors.loss, borderColor: Colors.loss },
  sideText: { fontWeight: '700', fontSize: 15, color: Colors.textSecondary },
  sideTextActive: { color: '#fff' },
  inputGroup: { marginBottom: Spacing.l },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 0.5, marginBottom: Spacing.s },
  input: {
    height: 48, backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.l, color: Colors.textPrimary, fontSize: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  msgBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, padding: Spacing.m, borderRadius: BorderRadius.sm, marginBottom: Spacing.l },
  msgSuccess: { backgroundColor: Colors.profitGlow },
  msgError: { backgroundColor: Colors.lossGlow },
  msgText: { fontSize: 13, fontWeight: '500', flex: 1 },
  tradeBtn: { height: 52, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center' },
  tradeBtnBuy: { backgroundColor: Colors.profit },
  tradeBtnSell: { backgroundColor: Colors.loss },
  btnDisabled: { opacity: 0.6 },
  tradeBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.l },
  historyTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  historyCount: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary, backgroundColor: Colors.surfaceSecondary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  orderCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.md,
    padding: Spacing.l, marginBottom: Spacing.s, borderWidth: 1, borderColor: Colors.border,
  },
  orderLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  orderBadge: { paddingHorizontal: Spacing.m, paddingVertical: 4, borderRadius: 6 },
  orderSide: { fontWeight: '700', fontSize: 12 },
  orderTicker: { color: Colors.textPrimary, fontWeight: '700', fontSize: 15 },
  orderQty: { color: Colors.textTertiary, fontSize: 12, marginTop: 2 },
  orderRight: { alignItems: 'flex-end' },
  orderTotal: { color: Colors.textPrimary, fontWeight: '700', fontSize: 15 },
  orderDate: { color: Colors.textTertiary, fontSize: 11, marginTop: 2 },
  emptyState: { alignItems: 'center', paddingVertical: Spacing.section },
  emptyText: { color: Colors.textSecondary, fontSize: 16, marginTop: Spacing.m },
});
