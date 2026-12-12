/**
 * Sign-in — focused full-screen flow (no bottom navigation shown).
 * Token stored in SecureStore. Production IdP (ADR-002) plugs in behind
 * the same session shape. Native inputs with 48dp height; keyboard
 * avoids the submit button via KeyboardAvoidingView.
 */
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { mobileApi, saveSession } from '../lib/api';
import { colors, neutral, radius, semantic, spacing } from '../lib/theme';
import { IconAlert } from '../lib/icons';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await mobileApi.login(email, password);
      await saveSession(res.accessToken, res.user);
      router.replace('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Sign in to SpaceCadet</Text>
        <Text style={styles.sub}>One account for renting, buying and selling. Browsing stays public.</Text>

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
        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          accessibilityLabel="Password"
          placeholder="Your password"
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
          <Text style={styles.primaryText}>{busy ? 'Signing in…' : 'Sign in'}</Text>
        </Pressable>

        <Pressable
          style={styles.secondary}
          onPress={() => router.push('/register')}
          accessibilityRole="button"
          accessibilityLabel="No account yet? Create one"
        >
          <Text style={styles.secondaryText}>No account yet? Create one</Text>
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
