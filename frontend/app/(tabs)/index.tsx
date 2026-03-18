import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

export default function DashboardScreen() {
  const [portfolio, setPortfolio] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user, logout } = useAuth();
  const router = useRouter();

  const loadData = async () => {
    try {
      const data = await api.getPortfolio();
      setPortfolio(data);
    } catch (e) {
      console.log('Portfolio load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const onRefresh = () => { setRefreshing(true); loadData(); };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadText}>Loading portfolio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pnl = portfolio?.daily_pnl || 0;
  const pnlPct = portfolio?.daily_pnl_pct || 0;
  const totalPnl = portfolio?.total_pnl || 0;
  const totalPnlPct = portfolio?.total_pnl_pct || 0;
  const isProfit = pnl >= 0;
  const isTotalProfit = totalPnl >= 0;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Welcome back,</Text>
            <Text style={styles.userName}>{user?.name || 'Trader'}</Text>
          </View>
          <TouchableOpacity testID="logout-btn" style={styles.logoutBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Kill Switch Warning */}
        {portfolio?.loss_limit_triggered && (
          <View style={styles.warningBanner}>
            <Ionicons name="warning" size={20} color={Colors.accentYellow} />
            <Text style={styles.warningText}>Daily loss limit reached. Trading halted.</Text>
          </View>
        )}

        {/* Portfolio Value Card */}
        <View style={styles.valueCard}>
          <Text style={styles.valueLabel}>TOTAL PORTFOLIO VALUE</Text>
          <Text testID="portfolio-value" style={styles.valueAmount}>
            ${(portfolio?.total_value || 100000).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </Text>
          <View style={styles.pnlRow}>
            <View style={[styles.pnlBadge, { backgroundColor: isProfit ? Colors.profitGlow : Colors.lossGlow }]}>
              <Ionicons name={isProfit ? 'trending-up' : 'trending-down'} size={14} color={isProfit ? Colors.profit : Colors.loss} />
              <Text style={[styles.pnlText, { color: isProfit ? Colors.profit : Colors.loss }]}>
                {isProfit ? '+' : ''}{pnlPct.toFixed(2)}% today
              </Text>
            </View>
            <Text style={[styles.pnlAmount, { color: isProfit ? Colors.profit : Colors.loss }]}>
              {isProfit ? '+' : ''}${pnl.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </Text>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>CASH</Text>
            <Text testID="cash-balance" style={styles.statValue}>
              ${(portfolio?.cash_balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>TOTAL P&L</Text>
            <Text testID="total-pnl" style={[styles.statValue, { color: isTotalProfit ? Colors.profit : Colors.loss }]}>
              {isTotalProfit ? '+' : ''}${totalPnl.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </Text>
          </View>
        </View>

        {/* Positions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Active Positions</Text>
          <Text style={styles.sectionCount}>{portfolio?.positions?.length || 0}</Text>
        </View>

        {portfolio?.positions && portfolio.positions.length > 0 ? (
          portfolio.positions.map((pos: any, i: number) => {
            const posPnl = (pos.current_price - pos.avg_price) * pos.qty;
            const posPnlPct = ((pos.current_price - pos.avg_price) / pos.avg_price) * 100;
            const posProfit = posPnl >= 0;
            return (
              <TouchableOpacity
                key={i}
                testID={`position-${pos.ticker}`}
                style={styles.positionCard}
                onPress={() => router.push(`/stock/${pos.ticker}`)}
                activeOpacity={0.7}
              >
                <View style={styles.posLeft}>
                  <View style={styles.tickerBadge}>
                    <Text style={styles.tickerText}>{pos.ticker}</Text>
                  </View>
                  <View>
                    <Text style={styles.posQty}>{pos.qty} shares</Text>
                    <Text style={styles.posAvg}>Avg ${pos.avg_price?.toFixed(2)}</Text>
                  </View>
                </View>
                <View style={styles.posRight}>
                  <Text style={styles.posPrice}>${pos.current_price?.toFixed(2)}</Text>
                  <Text style={[styles.posPnl, { color: posProfit ? Colors.profit : Colors.loss }]}>
                    {posProfit ? '+' : ''}{posPnlPct.toFixed(2)}%
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="briefcase-outline" size={48} color={Colors.textTertiary} />
            <Text style={styles.emptyText}>No active positions</Text>
            <Text style={styles.emptySubText}>Search for a stock to start trading</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadText: { color: Colors.textSecondary, marginTop: Spacing.m, fontSize: 15 },
  scroll: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.xl },
  greeting: { fontSize: 14, color: Colors.textSecondary },
  userName: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary, marginTop: 2 },
  logoutBtn: { padding: Spacing.s },
  warningBanner: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.s,
    backgroundColor: 'rgba(234, 179, 8, 0.15)', padding: Spacing.l,
    borderRadius: BorderRadius.sm, marginBottom: Spacing.l,
    borderWidth: 1, borderColor: 'rgba(234, 179, 8, 0.3)',
  },
  warningText: { color: Colors.accentYellow, fontSize: 14, fontWeight: '600' },
  valueCard: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l,
  },
  valueLabel: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 1, marginBottom: Spacing.s },
  valueAmount: { fontSize: 36, fontWeight: '800', color: Colors.textPrimary, letterSpacing: -1 },
  pnlRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.m },
  pnlBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.m, paddingVertical: 6, borderRadius: BorderRadius.full },
  pnlText: { fontSize: 14, fontWeight: '700' },
  pnlAmount: { fontSize: 16, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', gap: Spacing.m, marginBottom: Spacing.xl },
  statCard: {
    flex: 1, backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.md,
    padding: Spacing.l, borderWidth: 1, borderColor: Colors.border,
  },
  statLabel: { fontSize: 11, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 0.5, marginBottom: Spacing.s },
  statValue: { fontSize: 20, fontWeight: '800', color: Colors.textPrimary },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.l },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  sectionCount: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary, backgroundColor: Colors.surfaceSecondary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  positionCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.md,
    padding: Spacing.l, marginBottom: Spacing.m,
    borderWidth: 1, borderColor: Colors.border,
  },
  posLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  tickerBadge: {
    backgroundColor: Colors.primaryGlow, paddingHorizontal: Spacing.m, paddingVertical: Spacing.s,
    borderRadius: BorderRadius.sm,
  },
  tickerText: { color: Colors.primary, fontWeight: '800', fontSize: 15 },
  posQty: { color: Colors.textPrimary, fontWeight: '600', fontSize: 15 },
  posAvg: { color: Colors.textTertiary, fontSize: 13, marginTop: 2 },
  posRight: { alignItems: 'flex-end' },
  posPrice: { color: Colors.textPrimary, fontWeight: '700', fontSize: 17 },
  posPnl: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  emptyState: { alignItems: 'center', paddingVertical: Spacing.section },
  emptyText: { color: Colors.textSecondary, fontSize: 18, fontWeight: '600', marginTop: Spacing.l },
  emptySubText: { color: Colors.textTertiary, fontSize: 14, marginTop: Spacing.s },
});
