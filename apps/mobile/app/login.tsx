/**
 * Sign-in (SPEC §6.1 ID-001, §18.6). Token stored in SecureStore.
 * Production IdP (ADR-002) plugs in behind the same session shape.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { mobileApi, saveSession } from '../lib/api';

const DEMO = [
  { email: 'zuhura@spacecadet.example', label: 'Customer (Zuhura)' },
  { email: 'seller@spacecadet.example', label: 'Demo seller' },
  { email: 'admin@spacecadet.example', label: 'Platform admin' },
];

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('zuhura@spacecadet.example');
  const [password, setPassword] = useState('demo-password-123');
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
    <View style={styles.container}>
      <Text style={styles.title}>Sign in to SpaceCadet</Text>
      <Text style={styles.sub}>One account for renting, buying and selling. Browsing stays public.</Text>

      <Text style={styles.label}>Email</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" accessibilityLabel="Email" />
      <Text style={styles.label}>Password</Text>
      <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry accessibilityLabel="Password" />

      {error ? <Text style={styles.error} role="alert">{error}</Text> : null}

      <Pressable style={styles.primary} onPress={submit} disabled={busy} accessibilityRole="button">
        <Text style={styles.primaryText}>{busy ? 'Signing in…' : 'Sign in'}</Text>
      </Pressable>

      <View style={styles.demoBox}>
        <Text style={styles.demoTitle}>Demo accounts (password: demo-password-123)</Text>
        {DEMO.map((a) => (
          <Pressable key={a.email} onPress={() => setEmail(a.email)} accessibilityRole="button">
            <Text style={styles.demoLink}>{a.label} — {a.email}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fbfaf7', padding: 20 },
  title: { fontSize: 24, fontWeight: '800', color: '#0b2a4a' },
  sub: { color: '#64748b', marginTop: 6, marginBottom: 18 },
  label: { fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#cfd6dd', borderRadius: 10, padding: 12, backgroundColor: '#ffffff', fontSize: 16 },
  primary: { backgroundColor: '#0e7c7b', borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 20 },
  primaryText: { color: '#ffffff', fontWeight: '700', fontSize: 16 },
  error: { color: '#b91c1c', marginTop: 12, fontWeight: '600' },
  demoBox: { backgroundColor: '#f6f1e7', borderRadius: 12, padding: 14, marginTop: 24 },
  demoTitle: { fontWeight: '700', color: '#0b2a4a' },
  demoLink: { color: '#0e7c7b', marginTop: 8, fontWeight: '600' },
});
