import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList,
  ActivityIndicator, KeyboardAvoidingView, Platform, Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

const POPULAR_TICKERS = [
  { ticker: 'AAPL', name: 'Apple Inc.' },
  { ticker: 'MSFT', name: 'Microsoft' },
  { ticker: 'GOOGL', name: 'Alphabet' },
  { ticker: 'AMZN', name: 'Amazon' },
  { ticker: 'TSLA', name: 'Tesla' },
  { ticker: 'NVDA', name: 'NVIDIA' },
  { ticker: 'META', name: 'Meta' },
];

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSearch = async () => {
    if (!query.trim()) return;
    Keyboard.dismiss();
    setLoading(true);
    try {
      const data = await api.searchStocks(query.trim());
      setResults(data.results || []);
    } catch (e) {
      console.log('Search error:', e);
    } finally {
      setLoading(false);
    }
  };

  const navigateToStock = (ticker: string) => {
    router.push(`/stock/${ticker}`);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <View style={styles.container}>
          <Text style={styles.title}>Search Stocks</Text>
          <Text style={styles.subtitle}>Find any stock by ticker or company name</Text>

          <View style={styles.searchRow}>
            <View style={styles.inputWrap}>
              <Ionicons name="search" size={20} color={Colors.textTertiary} style={styles.searchIcon} />
              <TextInput
                testID="search-input"
                style={styles.input}
                placeholder="AAPL, TSLA, MSFT..."
                placeholderTextColor={Colors.textTertiary}
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={handleSearch}
                autoCapitalize="characters"
                returnKeyType="search"
              />
            </View>
            <TouchableOpacity testID="search-btn" style={styles.searchBtn} onPress={handleSearch} activeOpacity={0.7}>
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Ionicons name="arrow-forward" size={22} color="#fff" />
              )}
            </TouchableOpacity>
          </View>

          {results.length > 0 ? (
            <FlatList
              data={results}
              keyExtractor={(item) => item.ticker}
              contentContainerStyle={styles.list}
              renderItem={({ item }) => (
                <TouchableOpacity
                  testID={`search-result-${item.ticker}`}
                  style={styles.resultCard}
                  onPress={() => navigateToStock(item.ticker)}
                  activeOpacity={0.7}
                >
                  <View style={styles.resultLeft}>
                    <View style={styles.tickerBadge}>
                      <Text style={styles.tickerText}>{item.ticker}</Text>
                    </View>
                    <View style={styles.resultInfo}>
                      <Text style={styles.resultName} numberOfLines={1}>{item.name || item.ticker}</Text>
                      <Text style={styles.resultSector}>{item.sector || ''}</Text>
                    </View>
                  </View>
                  {item.price ? (
                    <View style={styles.resultRight}>
                      <Text style={styles.resultPrice}>${item.price?.toFixed(2)}</Text>
                      {item.change != null && (
                        <Text style={[styles.resultChange, { color: item.change >= 0 ? Colors.profit : Colors.loss }]}>
                          {item.change >= 0 ? '+' : ''}{(item.change || 0).toFixed(2)}%
                        </Text>
                      )}
                    </View>
                  ) : (
                    <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
                  )}
                </TouchableOpacity>
              )}
            />
          ) : (
            <View style={styles.popularSection}>
              <Text style={styles.popularTitle}>POPULAR STOCKS</Text>
              {POPULAR_TICKERS.map((item) => (
                <TouchableOpacity
                  key={item.ticker}
                  testID={`popular-${item.ticker}`}
                  style={styles.popularItem}
                  onPress={() => navigateToStock(item.ticker)}
                  activeOpacity={0.7}
                >
                  <View style={styles.popularLeft}>
                    <View style={styles.tickerBadgeSmall}>
                      <Text style={styles.tickerTextSmall}>{item.ticker}</Text>
                    </View>
                    <Text style={styles.popularName}>{item.name}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.textTertiary} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  container: { flex: 1, padding: Spacing.xl },
  title: { fontSize: 28, fontWeight: '800', color: Colors.textPrimary, marginBottom: Spacing.xs },
  subtitle: { fontSize: 15, color: Colors.textSecondary, marginBottom: Spacing.xl },
  searchRow: { flexDirection: 'row', gap: Spacing.m, marginBottom: Spacing.xl },
  inputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm, borderWidth: 1, borderColor: Colors.border },
  searchIcon: { marginLeft: Spacing.l },
  input: { flex: 1, height: 48, paddingHorizontal: Spacing.m, color: Colors.textPrimary, fontSize: 16 },
  searchBtn: { width: 48, height: 48, backgroundColor: Colors.primary, borderRadius: BorderRadius.sm, justifyContent: 'center', alignItems: 'center' },
  list: { paddingBottom: 100 },
  resultCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.md,
    padding: Spacing.l, marginBottom: Spacing.m, borderWidth: 1, borderColor: Colors.border,
  },
  resultLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, flex: 1 },
  tickerBadge: { backgroundColor: Colors.primaryGlow, paddingHorizontal: Spacing.m, paddingVertical: Spacing.s, borderRadius: BorderRadius.sm, minWidth: 60, alignItems: 'center' },
  tickerText: { color: Colors.primary, fontWeight: '800', fontSize: 14 },
  resultInfo: { flex: 1 },
  resultName: { color: Colors.textPrimary, fontWeight: '600', fontSize: 15 },
  resultSector: { color: Colors.textTertiary, fontSize: 12, marginTop: 2 },
  resultRight: { alignItems: 'flex-end' },
  resultPrice: { color: Colors.textPrimary, fontWeight: '700', fontSize: 17 },
  resultChange: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  popularSection: { marginTop: Spacing.l },
  popularTitle: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 1, marginBottom: Spacing.l },
  popularItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: Spacing.l, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  popularLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  tickerBadgeSmall: { backgroundColor: Colors.surfaceSecondary, paddingHorizontal: Spacing.m, paddingVertical: 6, borderRadius: 6, minWidth: 56, alignItems: 'center' },
  tickerTextSmall: { color: Colors.textPrimary, fontWeight: '700', fontSize: 13 },
  popularName: { color: Colors.textSecondary, fontSize: 15 },
});
