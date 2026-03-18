import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch,
  TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';
import { Colors, Spacing, BorderRadius } from '../../src/theme';

export default function SettingsScreen() {
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [killSwitchLoading, setKillSwitchLoading] = useState(false);
  const [lossLimit, setLossLimit] = useState('5');
  const [alpacaKey, setAlpacaKey] = useState('');
  const [alpacaSecret, setAlpacaSecret] = useState('');
  const [message, setMessage] = useState('');
  const { user, logout } = useAuth();

  const loadSettings = async () => {
    try {
      const data = await api.getSettings();
      setSettings(data);
      setLossLimit(String(data.daily_loss_limit || 5));
    } catch (e) {
      console.log('Settings load error:', e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { loadSettings(); }, []));

  const handleKillSwitch = async () => {
    setKillSwitchLoading(true);
    try {
      const result = await api.toggleKillSwitch();
      setMessage(result.message);
      loadSettings();
    } catch (e: any) {
      setMessage(e.message || 'Failed to toggle kill switch');
    } finally {
      setKillSwitchLoading(false);
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    setMessage('');
    try {
      const update: any = { daily_loss_limit: Number(lossLimit) || 5 };
      if (alpacaKey) update.alpaca_api_key = alpacaKey;
      if (alpacaSecret) update.alpaca_secret_key = alpacaSecret;
      await api.updateSettings(update);
      setMessage('Settings saved successfully');
      setAlpacaKey('');
      setAlpacaSecret('');
      loadSettings();
    } catch (e: any) {
      setMessage(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const togglePaperMode = async () => {
    try {
      await api.updateSettings({ paper_mode: !settings?.paper_mode });
      loadSettings();
    } catch (e) {
      console.log('Toggle error:', e);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={Colors.primary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Risk management & configuration</Text>

          {/* Kill Switch */}
          <View style={[styles.card, styles.killSwitchCard]}>
            <View style={styles.killSwitchHeader}>
              <View style={styles.killSwitchIcon}>
                <Ionicons name="nuclear" size={28} color={settings?.kill_switch ? Colors.loss : Colors.textTertiary} />
              </View>
              <View style={styles.killSwitchInfo}>
                <Text style={styles.killSwitchTitle}>KILL SWITCH</Text>
                <Text style={styles.killSwitchDesc}>
                  {settings?.kill_switch
                    ? 'ACTIVE - All trading halted, positions liquidated'
                    : 'Emergency halt: liquidates all positions instantly'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              testID="kill-switch-btn"
              style={[styles.killBtn, settings?.kill_switch ? styles.killBtnActive : styles.killBtnInactive]}
              onPress={handleKillSwitch}
              disabled={killSwitchLoading}
              activeOpacity={0.8}
            >
              {killSwitchLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.killBtnText}>
                  {settings?.kill_switch ? 'DEACTIVATE KILL SWITCH' : 'ACTIVATE KILL SWITCH'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Trading Mode */}
          <View style={styles.card}>
            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>Paper Trading Mode</Text>
                <Text style={styles.settingDesc}>
                  {settings?.paper_mode ? 'Simulated trading (no real money)' : 'LIVE trading mode'}
                </Text>
              </View>
              <Switch
                testID="paper-mode-switch"
                value={settings?.paper_mode ?? true}
                onValueChange={togglePaperMode}
                trackColor={{ false: Colors.loss, true: Colors.profit }}
                thumbColor="#fff"
              />
            </View>
          </View>

          {/* Risk Parameters */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Risk Management</Text>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>DAILY LOSS LIMIT (%)</Text>
              <TextInput
                testID="loss-limit-input"
                style={styles.input}
                value={lossLimit}
                onChangeText={setLossLimit}
                keyboardType="numeric"
                placeholderTextColor={Colors.textTertiary}
              />
              <Text style={styles.inputHint}>Trading halts if daily loss exceeds this percentage</Text>
            </View>
          </View>

          {/* Alpaca API Keys */}
          <View style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>Alpaca API Keys</Text>
              {settings?.has_alpaca_keys && (
                <View style={styles.connectedBadge}>
                  <Ionicons name="checkmark-circle" size={14} color={Colors.profit} />
                  <Text style={styles.connectedText}>Connected</Text>
                </View>
              )}
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>API KEY</Text>
              <TextInput
                testID="alpaca-key-input"
                style={styles.input}
                value={alpacaKey}
                onChangeText={setAlpacaKey}
                placeholder={settings?.has_alpaca_keys ? '••••••••' : 'Enter API Key'}
                placeholderTextColor={Colors.textTertiary}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>SECRET KEY</Text>
              <TextInput
                testID="alpaca-secret-input"
                style={styles.input}
                value={alpacaSecret}
                onChangeText={setAlpacaSecret}
                placeholder={settings?.has_alpaca_keys ? '••••••••' : 'Enter Secret Key'}
                placeholderTextColor={Colors.textTertiary}
                secureTextEntry
                autoCapitalize="none"
              />
            </View>
            <Text style={styles.inputHint}>Keys are encrypted with Fernet encryption before storage</Text>
          </View>

          {message ? (
            <View style={[styles.msgBox, message.includes('success') || message.includes('deactivated') ? styles.msgSuccess : message.includes('KILL') ? styles.msgWarning : styles.msgError]}>
              <Text style={styles.msgText}>{message}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            testID="save-settings-btn"
            style={[styles.saveBtn, saving && styles.btnDisabled]}
            onPress={saveSettings}
            disabled={saving}
            activeOpacity={0.8}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save Settings</Text>}
          </TouchableOpacity>

          {/* Account */}
          <View style={[styles.card, { marginTop: Spacing.xl }]}>
            <View style={styles.accountRow}>
              <View>
                <Text style={styles.accountName}>{user?.name}</Text>
                <Text style={styles.accountEmail}>{user?.email}</Text>
              </View>
              <TouchableOpacity testID="settings-logout-btn" style={styles.logoutBtn} onPress={logout}>
                <Ionicons name="log-out-outline" size={20} color={Colors.loss} />
                <Text style={styles.logoutText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: Spacing.xl, paddingBottom: 100 },
  title: { fontSize: 28, fontWeight: '800', color: Colors.textPrimary },
  subtitle: { fontSize: 15, color: Colors.textSecondary, marginTop: Spacing.xs, marginBottom: Spacing.xl },
  card: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.l,
  },
  killSwitchCard: { borderColor: 'rgba(239, 68, 68, 0.2)' },
  killSwitchHeader: { flexDirection: 'row', gap: Spacing.l, marginBottom: Spacing.l },
  killSwitchIcon: { width: 48, height: 48, borderRadius: BorderRadius.sm, backgroundColor: Colors.surfaceSecondary, justifyContent: 'center', alignItems: 'center' },
  killSwitchInfo: { flex: 1 },
  killSwitchTitle: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary, letterSpacing: 1 },
  killSwitchDesc: { fontSize: 13, color: Colors.textSecondary, marginTop: 4 },
  killBtn: { height: 48, borderRadius: BorderRadius.sm, justifyContent: 'center', alignItems: 'center' },
  killBtnActive: { backgroundColor: Colors.profit },
  killBtnInactive: { backgroundColor: Colors.loss },
  killBtnText: { color: '#fff', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  settingInfo: { flex: 1, marginRight: Spacing.l },
  settingLabel: { color: Colors.textPrimary, fontSize: 16, fontWeight: '600' },
  settingDesc: { color: Colors.textTertiary, fontSize: 13, marginTop: 4 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: Spacing.l },
  cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.l },
  connectedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  connectedText: { color: Colors.profit, fontSize: 13, fontWeight: '600' },
  inputGroup: { marginBottom: Spacing.l },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 0.5, marginBottom: Spacing.s },
  input: {
    height: 48, backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.l, color: Colors.textPrimary, fontSize: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  inputHint: { fontSize: 12, color: Colors.textTertiary, marginTop: Spacing.s },
  msgBox: { padding: Spacing.l, borderRadius: BorderRadius.sm, marginBottom: Spacing.l },
  msgSuccess: { backgroundColor: Colors.profitGlow },
  msgWarning: { backgroundColor: 'rgba(234, 179, 8, 0.15)' },
  msgError: { backgroundColor: Colors.lossGlow },
  msgText: { color: Colors.textPrimary, fontSize: 14, fontWeight: '500' },
  saveBtn: { height: 52, backgroundColor: Colors.primary, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center' },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  accountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  accountName: { color: Colors.textPrimary, fontSize: 17, fontWeight: '700' },
  accountEmail: { color: Colors.textTertiary, fontSize: 14, marginTop: 2 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, padding: Spacing.m },
  logoutText: { color: Colors.loss, fontSize: 15, fontWeight: '600' },
});
