/**
 * My SpaceCadet (SPEC §18.3): bookings with live server status — offline
 * never shows a fake success (§18.6); refresh re-reads the API.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { clearSession, getSessionUser, mobileApi, type SessionUser } from '../lib/api';

interface BookingRow {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  currency: string;
}

export default function AccountScreen() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const u = await getSessionUser();
      setUser(u);
      if (!u) {
        router.replace('/login');
        return;
      }
      const rows = await mobileApi.myBookings();
      setBookings(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <ActivityIndicator size="large" color="#0e7c7b" style={styles.loader} />;
  if (!user) return null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
    >
      <Text style={styles.title}>My SpaceCadet</Text>
      <Text style={styles.sub}>{user.displayName} · {user.email}</Text>

      {error ? <Text style={styles.error} role="alert">{error}</Text> : null}

      <Text style={styles.heading}>Your bookings</Text>
      {bookings.length === 0 ? (
        <Text style={styles.empty}>No bookings yet. Holds appear here with live status and price snapshots.</Text>
      ) : (
        bookings.map((b) => (
          <View key={b.id} style={styles.card}>
            <Text style={styles.status}>{b.status.replace(/_/g, ' ')}</Text>
            <Text style={styles.meta}>
              {new Date(b.startsAt).toLocaleDateString()} → {new Date(b.endsAt).toLocaleDateString()}
            </Text>
            <Text style={styles.total}>{b.totalMinor} {b.currency}</Text>
          </View>
        ))
      )}

      <Pressable
        style={styles.signOut}
        onPress={async () => {
          await clearSession();
          router.replace('/');
        }}
        accessibilityRole="button"
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fbfaf7' },
  content: { padding: 16 },
  loader: { marginTop: 48 },
  title: { fontSize: 24, fontWeight: '800', color: '#0b2a4a' },
  sub: { color: '#64748b', marginTop: 4 },
  heading: { fontSize: 18, fontWeight: '700', color: '#0b2a4a', marginTop: 22, marginBottom: 10 },
  empty: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e7e2d6', borderRadius: 12, padding: 16, color: '#475569' },
  card: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e7e2d6', borderRadius: 12, padding: 14, marginBottom: 10 },
  status: { fontWeight: '700', textTransform: 'capitalize', color: '#14202e' },
  meta: { color: '#64748b', marginTop: 4 },
  total: { fontWeight: '800', color: '#0b2a4a', marginTop: 6 },
  error: { color: '#b91c1c', fontWeight: '600', marginTop: 12 },
  signOut: { borderWidth: 1, borderColor: '#b91c1c', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 24 },
  signOutText: { color: '#b91c1c', fontWeight: '700' },
});
