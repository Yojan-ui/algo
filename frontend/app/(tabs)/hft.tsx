import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BarChart } from 'react-native-gifted-charts';
import { api } from '../../src/api';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

const screenWidth = Dimensions.get('window').width;

export default function HftScreen() {
  const [metrics, setMetrics] = useState<any>(null);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeView, setActiveView] = useState<'overview' | 'orderbook' | 'pipeline'>('overview');

  const loadData = async () => {
    try {
      const [statusData, metricsData] = await Promise.all([
        api.getHftStatus().catch(() => null),
        api.getHftMetrics().catch(() => null),
      ]);
      setStatus(statusData);
      setMetrics(metricsData);
    } catch (e) {
      console.log('HFT load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const onRefresh = () => { setRefreshing(true); loadData(); };

  const formatNumber = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return String(n);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadText}>Connecting to HFT-01...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!metrics || !status) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Ionicons name="cloud-offline" size={48} color={Colors.textTertiary} />
          <Text style={styles.errorTitle}>HFT System Offline</Text>
          <Text style={styles.errorSub}>Unable to connect to quant-arch</Text>
          <TouchableOpacity testID="hft-retry-btn" style={styles.retryBtn} onPress={loadData}>
            <Text style={styles.retryText}>Retry Connection</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const stats = metrics.stats || {};
  const isOperational = status?.status === 'OPERATIONAL';

  const latencyData = (metrics.latency_histogram || []).map((b: any) => ({
    value: b.count,
    label: b.bucket.replace('ns', '').replace('us', 'μ'),
    frontColor: b.count > 200 ? '#00FFAB' : b.count > 100 ? '#00CC88' : '#009966',
  }));

  const throughputData = (metrics.throughput || []).map((t: any) => ({
    value: t.msgs / 1_000_000,
    label: t.time,
    frontColor: '#00FFAB',
  }));

  const PIPELINE_STAGES = [
    'NIC Solarflare', 'Kernel Bypass', 'DPDK / ef_vi', 'DMA to Hugepages',
    'SPSC Queue', 'Lock-Free', 'Market Data Handler', 'Parse ITCH 5.0',
    'Limit Order Book', 'GRD Update', 'SPSC Queue', 'Lock-Free',
    'Strategy Engine', 'Inline Call', 'Pricing Engine', 'Inline Call',
    'Risk Manager', 'Approved', 'Execution Engine', 'Kernel Bypass TX', 'NIC Outbound',
  ];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>HFT-01</Text>
            <Text style={styles.subtitle}>Quant-Arch Trading System</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: isOperational ? Colors.profitGlow : Colors.lossGlow }]}>
            <View style={[styles.statusDot, { backgroundColor: isOperational ? Colors.profit : Colors.loss }]} />
            <Text style={[styles.statusText, { color: isOperational ? Colors.profit : Colors.loss }]}>
              {isOperational ? 'OPERATIONAL' : 'OFFLINE'}
            </Text>
          </View>
        </View>

        {/* Key Metrics Grid */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>MEDIAN LATENCY</Text>
            <Text style={[styles.metricValue, { color: '#00FFAB' }]}>{stats.median_latency_ns}ns</Text>
            <Text style={styles.metricSub}>tick-to-trade</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>P99 LATENCY</Text>
            <Text style={[styles.metricValue, { color: Colors.accentYellow }]}>{stats.p99_latency_ns}ns</Text>
            <Text style={styles.metricSub}>99th percentile</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>THROUGHPUT</Text>
            <Text style={[styles.metricValue, { color: '#00FFAB' }]}>{formatNumber(stats.messages_per_second)}/s</Text>
            <Text style={styles.metricSub}>messages processed</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>ORDER RATE</Text>
            <Text style={[styles.metricValue, { color: '#00FFAB' }]}>{formatNumber(stats.orders_per_second)}/s</Text>
            <Text style={styles.metricSub}>orders executed</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>VENUES</Text>
            <Text style={[styles.metricValue, { color: Colors.primary }]}>{stats.venues_connected}</Text>
            <Text style={styles.metricSub}>exchanges</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>UPTIME</Text>
            <Text style={[styles.metricValue, { color: '#00FFAB' }]}>{stats.uptime_hours?.toFixed(0)}h</Text>
            <Text style={styles.metricSub}>continuous</Text>
          </View>
        </View>

        {/* View Switcher */}
        <View style={styles.viewRow}>
          {[
            { id: 'overview', label: 'Metrics', icon: 'pulse' },
            { id: 'orderbook', label: 'Order Book', icon: 'layers' },
            { id: 'pipeline', label: 'Pipeline', icon: 'git-network' },
          ].map((tab) => (
            <TouchableOpacity
              key={tab.id}
              testID={`hft-tab-${tab.id}`}
              style={[styles.viewBtn, activeView === tab.id && styles.viewBtnActive]}
              onPress={() => setActiveView(tab.id as any)}
            >
              <Ionicons name={tab.icon as any} size={16} color={activeView === tab.id ? '#00FFAB' : Colors.textTertiary} />
              <Text style={[styles.viewText, activeView === tab.id && styles.viewTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Overview View */}
        {activeView === 'overview' && (
          <>
            {/* Latency Distribution */}
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>LATENCY DISTRIBUTION</Text>
              {latencyData.length > 0 && (
                <BarChart
                  data={latencyData}
                  width={screenWidth - 90}
                  height={160}
                  barWidth={28}
                  spacing={12}
                  noOfSections={4}
                  barBorderRadius={4}
                  yAxisColor="transparent"
                  xAxisColor={Colors.border}
                  yAxisTextStyle={{ color: Colors.textTertiary, fontSize: 10 }}
                  xAxisLabelTextStyle={{ color: Colors.textTertiary, fontSize: 8 }}
                  hideRules
                />
              )}
            </View>

            {/* Message Throughput */}
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>MESSAGE THROUGHPUT (Millions/s)</Text>
              {throughputData.length > 0 && (
                <BarChart
                  data={throughputData}
                  width={screenWidth - 90}
                  height={160}
                  barWidth={24}
                  spacing={12}
                  noOfSections={4}
                  barBorderRadius={4}
                  yAxisColor="transparent"
                  xAxisColor={Colors.border}
                  yAxisTextStyle={{ color: Colors.textTertiary, fontSize: 10 }}
                  xAxisLabelTextStyle={{ color: Colors.textTertiary, fontSize: 8 }}
                  hideRules
                />
              )}
            </View>

            {/* P999 & Feed Handlers */}
            <View style={styles.extraStatsRow}>
              <View style={styles.extraStat}>
                <Text style={styles.extraLabel}>P99.9 LATENCY</Text>
                <Text style={styles.extraValue}>{stats.p999_latency_ns}ns</Text>
              </View>
              <View style={styles.extraStat}>
                <Text style={styles.extraLabel}>FEED HANDLERS</Text>
                <Text style={styles.extraValue}>{stats.feed_handlers_active} active</Text>
              </View>
            </View>
          </>
        )}

        {/* Order Book View */}
        {activeView === 'orderbook' && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>ORDER BOOK DEPTH</Text>
            <View style={styles.bookHeader}>
              <Text style={styles.bookHeaderText}>BID SIZE</Text>
              <Text style={styles.bookHeaderText}>PRICE</Text>
              <Text style={styles.bookHeaderText}>ASK SIZE</Text>
            </View>
            {(metrics.orderbook || []).map((level: any, i: number) => {
              const maxSize = 15000;
              const bidPct = (level.bid_size / maxSize) * 100;
              const askPct = (level.ask_size / maxSize) * 100;
              const isMid = level.bid_size > 0 && i === (metrics.orderbook || []).findIndex((l: any) => l.bid_size > 0);
              return (
                <View key={i} testID={`book-level-${i}`} style={[styles.bookRow, isMid && styles.bookRowMid]}>
                  <View style={styles.bookBidWrap}>
                    {level.bid_size > 0 && (
                      <View style={[styles.bookBidBar, { width: `${bidPct}%` }]} />
                    )}
                    <Text style={[styles.bookSize, { color: level.bid_size > 0 ? Colors.profit : 'transparent' }]}>
                      {level.bid_size > 0 ? formatNumber(level.bid_size) : ''}
                    </Text>
                  </View>
                  <Text style={[styles.bookPrice, level.bid_size > 0 && level.ask_size === 0 ? { color: Colors.profit } : level.ask_size > 0 ? { color: Colors.loss } : {}]}>
                    {level.price}
                  </Text>
                  <View style={styles.bookAskWrap}>
                    {level.ask_size > 0 && (
                      <View style={[styles.bookAskBar, { width: `${askPct}%` }]} />
                    )}
                    <Text style={[styles.bookSize, { color: level.ask_size > 0 ? Colors.loss : 'transparent' }]}>
                      {level.ask_size > 0 ? formatNumber(level.ask_size) : ''}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View style={styles.bookLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Colors.profit }]} />
                <Text style={styles.legendText}>Bids</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Colors.loss }]} />
                <Text style={styles.legendText}>Asks</Text>
              </View>
            </View>
          </View>
        )}

        {/* Pipeline View */}
        {activeView === 'pipeline' && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>SYSTEM PIPELINE // CRITICAL PATH // NIC-TO-NIC</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pipelineScroll}>
              <View style={styles.pipelineRow}>
                {PIPELINE_STAGES.map((stage, i) => {
                  const isGreen = ['NIC Solarflare', 'Kernel Bypass', 'DPDK / ef_vi', 'DMA to Hugepages', 'SPSC Queue', 'Lock-Free', 'NIC Outbound', 'Kernel Bypass TX'].includes(stage);
                  const isPink = ['Market Data Handler', 'Parse ITCH 5.0', 'Limit Order Book', 'GRD Update', 'Strategy Engine', 'Pricing Engine', 'Risk Manager', 'Execution Engine'].includes(stage);
                  const bgColor = isGreen ? 'rgba(0, 255, 171, 0.15)' : isPink ? 'rgba(255, 0, 128, 0.15)' : 'rgba(234, 179, 8, 0.15)';
                  const borderColor = isGreen ? '#00FFAB' : isPink ? '#FF0080' : Colors.accentYellow;
                  const textColor = isGreen ? '#00FFAB' : isPink ? '#FF0080' : Colors.accentYellow;
                  return (
                    <React.Fragment key={i}>
                      <View style={[styles.pipelineStage, { backgroundColor: bgColor, borderColor }]}>
                        <Text style={[styles.pipelineText, { color: textColor }]} numberOfLines={2}>{stage}</Text>
                      </View>
                      {i < PIPELINE_STAGES.length - 1 && (
                        <View style={styles.pipelineArrow}>
                          <Ionicons name="arrow-forward" size={14} color={Colors.textTertiary} />
                        </View>
                      )}
                    </React.Fragment>
                  );
                })}
              </View>
            </ScrollView>

            {/* Architecture Info Cards */}
            <View style={styles.archGrid}>
              <View style={styles.archCard}>
                <Text style={styles.archLabel}>KERNEL BYPASS</Text>
                <Text style={styles.archTitle}>DPDK / ef_vi</Text>
                <Text style={styles.archDesc}>Packets bypass OS kernel via DMA to hugepage memory. Eliminates context switches.</Text>
              </View>
              <View style={styles.archCard}>
                <Text style={styles.archLabel}>LOCK-FREE</Text>
                <Text style={styles.archTitle}>SPSC Queues</Text>
                <Text style={styles.archDesc}>Single-Producer Single-Consumer ring buffers. Zero mutex contention.</Text>
              </View>
              <View style={styles.archCard}>
                <Text style={styles.archLabel}>CPU ISOLATION</Text>
                <Text style={styles.archTitle}>Core Pinning</Text>
                <Text style={styles.archDesc}>Critical threads pinned to isolated CPU cores. Zero context switches.</Text>
              </View>
              <View style={styles.archCard}>
                <Text style={styles.archLabel}>ZERO ALLOC</Text>
                <Text style={styles.archTitle}>Hugepage Memory</Text>
                <Text style={styles.archDesc}>All hot-path memory pre-allocated from 2MB hugepages. No malloc on hot path.</Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  loadText: { color: Colors.textSecondary, marginTop: Spacing.m, fontSize: 15 },
  errorTitle: { color: Colors.textPrimary, fontSize: 20, fontWeight: '700', marginTop: Spacing.l },
  errorSub: { color: Colors.textTertiary, fontSize: 14, marginTop: Spacing.s },
  retryBtn: { marginTop: Spacing.xl, paddingHorizontal: Spacing.xl, paddingVertical: Spacing.m, backgroundColor: Colors.primary, borderRadius: BorderRadius.full },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  scroll: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.xl },
  title: { fontSize: 28, fontWeight: '800', color: '#00FFAB', letterSpacing: 2 },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 2 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.m, paddingVertical: 6, borderRadius: BorderRadius.full },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.m, marginBottom: Spacing.xl },
  metricCard: {
    width: '47%', backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.md,
    padding: Spacing.l, borderWidth: 1, borderColor: Colors.border,
  },
  metricLabel: { fontSize: 10, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 1, marginBottom: 6 },
  metricValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  metricSub: { fontSize: 11, color: Colors.textTertiary, marginTop: 2 },
  viewRow: { flexDirection: 'row', backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm, padding: 4, marginBottom: Spacing.xl },
  viewBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.m, borderRadius: 6 },
  viewBtnActive: { backgroundColor: Colors.surfacePrimary },
  viewText: { fontSize: 13, fontWeight: '600', color: Colors.textTertiary },
  viewTextActive: { color: '#00FFAB' },
  chartCard: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.l, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l, overflow: 'hidden',
  },
  chartTitle: { fontSize: 12, fontWeight: '700', color: Colors.textTertiary, letterSpacing: 1, marginBottom: Spacing.l },
  extraStatsRow: { flexDirection: 'row', gap: Spacing.m },
  extraStat: {
    flex: 1, backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.md,
    padding: Spacing.l, borderWidth: 1, borderColor: Colors.border,
  },
  extraLabel: { fontSize: 10, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 1, marginBottom: 4 },
  extraValue: { fontSize: 20, fontWeight: '800', color: Colors.textPrimary },
  // Order Book
  bookHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.s, borderBottomWidth: 1, borderBottomColor: Colors.border, marginBottom: Spacing.s },
  bookHeaderText: { fontSize: 10, fontWeight: '700', color: Colors.textTertiary, letterSpacing: 0.5, flex: 1, textAlign: 'center' },
  bookRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(39,39,42,0.5)' },
  bookRowMid: { borderTopWidth: 2, borderTopColor: Colors.accentYellow },
  bookBidWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  bookBidBar: { height: 20, backgroundColor: 'rgba(34, 197, 94, 0.25)', borderRadius: 2, position: 'absolute', right: 0 },
  bookAskWrap: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  bookAskBar: { height: 20, backgroundColor: 'rgba(239, 68, 68, 0.25)', borderRadius: 2, position: 'absolute', left: 0 },
  bookPrice: { width: 70, textAlign: 'center', fontWeight: '700', fontSize: 13, color: Colors.textPrimary, fontFamily: 'monospace' },
  bookSize: { fontSize: 12, fontWeight: '600', zIndex: 1, paddingHorizontal: 8 },
  bookLegend: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.xl, marginTop: Spacing.l },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: Colors.textTertiary, fontSize: 12 },
  // Pipeline
  pipelineScroll: { marginBottom: Spacing.l },
  pipelineRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.m },
  pipelineStage: {
    paddingHorizontal: Spacing.m, paddingVertical: Spacing.s, borderRadius: 4,
    borderWidth: 1, minWidth: 80, alignItems: 'center',
  },
  pipelineText: { fontSize: 10, fontWeight: '700', textAlign: 'center' },
  pipelineArrow: { marginHorizontal: 2 },
  archGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.m, marginTop: Spacing.l },
  archCard: {
    width: '47%', backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    padding: Spacing.l, borderWidth: 1, borderColor: Colors.border,
  },
  archLabel: { fontSize: 9, fontWeight: '700', color: '#00FFAB', letterSpacing: 1, marginBottom: 4 },
  archTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 },
  archDesc: { fontSize: 11, color: Colors.textTertiary, lineHeight: 16 },
});
