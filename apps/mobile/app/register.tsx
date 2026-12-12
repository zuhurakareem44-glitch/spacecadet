/**
 * Create account — first-run onboarding for the installed APK.
 *
 * Previously the app shipped login-only: anyone who had never registered on
 * the web site hit a dead end ("Authentication required") and could never
 * save, enquire, or hold. This mirrors the web register contract
 * (POST /auth/register, accountKind customer/seller) and, on success, stores
 * the session in SecureStore exactly like login does.
 */
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { mobileApi, saveSession } from '../lib/api';
import { colors, neutral, radius, semantic, spacing } from '../lib/theme';
import { IconAlert } from '../lib/icons';

type AccountKind = 'customer' | 'seller';

export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [kind, setKind] = useState<AccountKind>('customer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function validate(): string | null {
    if (name.trim().length < 1) return 'Enter your name as it should appear to buyers and sellers.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
    if (password.length < 8) return 'Password must be at least 8 characters.';
    return null;
  }

  async function submit() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await mobileApi.register({
        email,
        password,
        displayName: name,
        phone: phone.trim() || undefined,
        accountKind: kind,
      });
      await saveSession(res.accessToken, res.user);
      router.replace('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Create your SpaceCadet account</Text>
        <Text style={styles.sub}>One account for renting, buying and selling. Browsing stays public — you only need this to save listings, enquire, or book.</Text>

        <Text style={styles.label}>Account type</Text>
        <View style={styles.kindRow} accessibilityRole="radiogroup" accessibilityLabel="Account type">
          {([
            { value: 'customer' as AccountKind, label: 'Personal', hint: 'Rent & buy' },
            { value: 'seller' as AccountKind, label: 'Seller / business', hint: 'List items' },
          ]).map((opt) => {
            const active = kind === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setKind(opt.value)}
                style={({ pressed }) => [styles.kindCard, active ? styles.kindCardActive : null, pressed ? styles.kindCardPressed : null]}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${opt.label} — ${opt.hint}`}
              >
                <Text style={[styles.kindLabel, active ? styles.kindLabelActive : null]}>{opt.label}</Text>
                <Text style={[styles.kindHint, active ? styles.kindHintActive : null]}>{opt.hint}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Full name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoCorrect={false}
          accessibilityLabel="Full name"
          placeholder="Amina Odhiambo"
          placeholderTextColor={neutral[500]}
        />

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          accessibilityLabel="Email"
          placeholder="you@example.com"
          placeholderTextColor={neutral[500]}
        />

        <Text style={styles.label}>Phone (optional)</Text>
        <TextInput
          style={styles.input}
          value={phone}
          onChangeText={setPhone}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="phone-pad"
          accessibilityLabel="Phone (optional)"
          placeholder="+255 7xx xxx xxx"
          placeholderTextColor={neutral[500]}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          accessibilityLabel="Password"
          placeholder="At least 8 characters"
          placeholderTextColor={neutral[500]}
        />

        {error ? (
          <View style={styles.errorBox} accessibilityLiveRegion="assertive">
            <IconAlert size={17} color={semantic.danger} />
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          style={({ pressed }) => [styles.primary, pressed ? styles.primaryPressed : null, busy ? styles.primaryDisabled : null]}
          onPress={submit}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
        >
          <Text style={styles.primaryText}>{busy ? 'Creating account…' : 'Create account'}</Text>
        </Pressable>

        <Pressable
          style={styles.secondary}
          onPress={() => router.replace('/login')}
          accessibilityRole="button"
          accessibilityLabel="Already have an account? Sign in"
        >
          <Text style={styles.secondaryText}>Already have an account? Sign in</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  content: { padding: spacing.xl, paddingTop: spacing['2xl'], paddingBottom: spacing['4xl'] },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text },
  sub: { color: colors.textSecondary, marginTop: spacing.sm, marginBottom: spacing.xl, fontSize: 15, lineHeight: 21 },
  label: { fontWeight: '600', fontSize: 13, color: neutral[800], marginTop: spacing.md, marginBottom: spacing.xs },
  kindRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  kindCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    minHeight: 52,
    justifyContent: 'center',
  },
  kindCardActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  kindCardPressed: { opacity: 0.8 },
  kindLabel: { fontWeight: '700', fontSize: 15, color: colors.text },
  kindLabelActive: { color: colors.primary },
  kindHint: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  kindHintActive: { color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.text,
    minHeight: 52,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: semantic.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  error: { flex: 1, color: semantic.danger, fontWeight: '600', lineHeight: 20 },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    justifyContent: 'center',
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  primaryPressed: { backgroundColor: colors.primaryHover },
  primaryDisabled: { opacity: 0.6 },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  secondary: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  secondaryText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
});
