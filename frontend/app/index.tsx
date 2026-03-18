import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView,
  Platform, ActivityIndicator, ScrollView, Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/AuthContext';
import { Colors, Spacing, BorderRadius } from '../src/theme';
import { Ionicons } from '@expo/vector-icons';

export default function AuthScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register, isLoggedIn } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (isLoggedIn) {
      router.replace('/(tabs)');
    }
  }, [isLoggedIn]);

  const handleSubmit = async () => {
    Keyboard.dismiss();
    setError('');
    if (!email || !password || (!isLogin && !name)) {
      setError('Please fill all fields');
      return;
    }
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerSection}>
            <View style={styles.iconWrap}>
              <Ionicons name="trending-up" size={40} color={Colors.primary} />
            </View>
            <Text style={styles.title}>StockForge</Text>
            <Text style={styles.subtitle}>AI-Powered Trading Intelligence</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.tabRow}>
              <TouchableOpacity
                testID="login-tab"
                style={[styles.tab, isLogin && styles.tabActive]}
                onPress={() => { setIsLogin(true); setError(''); }}
              >
                <Text style={[styles.tabText, isLogin && styles.tabTextActive]}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="register-tab"
                style={[styles.tab, !isLogin && styles.tabActive]}
                onPress={() => { setIsLogin(false); setError(''); }}
              >
                <Text style={[styles.tabText, !isLogin && styles.tabTextActive]}>Register</Text>
              </TouchableOpacity>
            </View>

            {!isLogin && (
              <View style={styles.inputWrap}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  testID="name-input"
                  style={styles.input}
                  placeholder="John Doe"
                  placeholderTextColor={Colors.textTertiary}
                  value={name}
                  onChangeText={setName}
                />
              </View>
            )}

            <View style={styles.inputWrap}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                testID="email-input"
                style={styles.input}
                placeholder="trader@example.com"
                placeholderTextColor={Colors.textTertiary}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputWrap}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                testID="password-input"
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={Colors.textTertiary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={Colors.loss} />
                <Text testID="error-message" style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              testID="submit-button"
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>{isLogin ? 'Sign In' : 'Create Account'}</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.features}>
            {[
              { icon: 'analytics', text: 'AI Price Predictions' },
              { icon: 'shield-checkmark', text: 'Paper Trading Mode' },
              { icon: 'flash', text: 'Kill Switch Protection' },
            ].map((f, i) => (
              <View key={i} style={styles.featureRow}>
                <Ionicons name={f.icon as any} size={18} color={Colors.profit} />
                <Text style={styles.featureText}>{f.text}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xl },
  headerSection: { alignItems: 'center', marginBottom: Spacing.xxl },
  iconWrap: {
    width: 72, height: 72, borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surfaceSecondary, justifyContent: 'center', alignItems: 'center',
    marginBottom: Spacing.l, borderWidth: 1, borderColor: Colors.border,
  },
  title: { fontSize: 32, fontWeight: '800', color: Colors.textPrimary, letterSpacing: -0.5 },
  subtitle: { fontSize: 16, color: Colors.textSecondary, marginTop: Spacing.xs },
  card: {
    backgroundColor: Colors.surfacePrimary, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, borderWidth: 1, borderColor: Colors.border,
  },
  tabRow: {
    flexDirection: 'row', backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.sm, padding: 4, marginBottom: Spacing.xl,
  },
  tab: { flex: 1, paddingVertical: Spacing.m, alignItems: 'center', borderRadius: 6 },
  tabActive: { backgroundColor: Colors.surfacePrimary },
  tabText: { fontSize: 15, fontWeight: '600', color: Colors.textTertiary },
  tabTextActive: { color: Colors.textPrimary },
  inputWrap: { marginBottom: Spacing.l },
  label: { fontSize: 13, fontWeight: '500', color: Colors.textSecondary, marginBottom: Spacing.s, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    height: 48, backgroundColor: Colors.surfaceSecondary, borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.l, color: Colors.textPrimary, fontSize: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  errorBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.lossGlow,
    padding: Spacing.m, borderRadius: BorderRadius.sm, marginBottom: Spacing.l, gap: Spacing.s,
  },
  errorText: { color: Colors.loss, fontSize: 14 },
  button: {
    height: 52, backgroundColor: Colors.primary, borderRadius: BorderRadius.full,
    justifyContent: 'center', alignItems: 'center', marginTop: Spacing.s,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  features: { marginTop: Spacing.xxl, gap: Spacing.m },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  featureText: { color: Colors.textSecondary, fontSize: 15 },
});
