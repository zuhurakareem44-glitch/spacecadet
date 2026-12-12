/**
 * Activity tab — its OWN route (was: the Activity tab pushed /account).
 * Your bookings with live server status (cancel available on cancellable
 * holds/confirmed bookings — the server derives customer vs seller, so
 * this client just calls cancel) + recently viewed listings.
 */
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { getToken, mobileApi, type MobileListing } from '../lib/api';
import { getLocale, STRINGS, type Locale } from '../lib/i18n';
import { RowSkeleton } from '../lib/Skeletons';
import { colors, neutral, radius, semantic, spacing } from '../lib/theme';
import { IconAlert, IconCalendar } from '../lib/icons';

interface BookingRow {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  currency: string;
  offerId?: string;
}

const CANCELLABLE = ['held', 'pending_payment', 'confirmed', 'disputed', 'draft'];

function statusPill(status: string): { bg: string; fg: string } {
  const s = status.toLowerCase();
  if (s.includes('confirm') || s.includes('complete') || s.includes('paid')) return { bg: semantic.successSoft, fg: '#0C5C3E' };
  if (s.includes('pending') || s.includes('hold') || s.includes('review')) return { bg: semantic.warningSoft, fg: '#7C4A08' };
  if (s.includes('cancel') || s.includes('reject') || s.includes('fail') || s.includes('expir')) return { bg: semantic.dangerSoft, fg: '#8F2B2B' };
  return { bg: neutral[100], fg: neutral[700] };
}

export default function ActivityScreen() {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [recent, setRecent] = useState<MobileListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [locale, setLocaleState] = useState<Locale>('en');
  const t = STRINGS[locale];
  const sw = locale === 'sw';

  useEffect(() => {
    void getLocale().then(setLocaleState);
  }, []);

  const load = useCallback(async () => {
    try {
      if (!(await getToken())) {
        router.replace('/login');
        return;
      }
      const [b, r] = await Promise.all([
        mobileApi.myBookings().catch(() => [] as BookingRow[]),
        mobileApi.myRecent().catch(() => [] as MobileListing[]),
      ]);
      setBookings(b);
      setRecent(r);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your activity');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  function confirmCancel(booking: BookingRow) {
    Alert.alert(
      t.cancelBooking,
      sw
        ? 'Ghairi nafasi hii? Bei iliyohifadhiwa itaachiliwa na tarehe zitapatikana tena.'
        : 'Cancel this booking? The held dates are released immediately.',
      [
        { text: t.keepBooking, style: 'cancel' },
        {
          text: t.cancelBooking,
          style: 'destructive',
          onPress: () => void cancel(booking),
        },
      ],
    );
  }

  async function cancel(booking: BookingRow) {
    setBusyId(booking.id);
    setError(null);
    try {
      const res = await mobileApi.cancelBooking(booking.id);
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? { ...b, status: res.status } : b)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel this booking');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>{t.activity}</Text>
        <RowSkeleton count={3} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <Text style={styles.heading}>{t.activity}</Text>

      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="assertive">
          <IconAlert size={17} color={semantic.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Text style={styles.section}>{t.yourBookings}</Text>
      {bookings.length === 0 ? (
        <Text style={styles.empty}>{t.noBookings}</Text>
      ) : (
        bookings.map((b) => {
          const pill = statusPill(b.status);
          const cancellable = CANCELLABLE.includes(b.status);
          const busy = busyId === b.id;
          return (
            <View key={b.id} style={styles.card}>
              <View style={styles.bookingRow}>
                <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                  <Text style={[styles.pillText, { color: pill.fg }]}>{b.status.replace(/_/g, ' ')}</Text>
                </View>
                <Text style={styles.total}>{b.totalMinor} {b.currency}</Text>
              </View>
              <Text style={styles.meta}>
                {new Date(b.startsAt).toLocaleDateString()} → {new Date(b.endsAt).toLocaleDateString()}
              </Text>
              {cancellable ? (
                <Pressable
                  style={({ pressed }) => [styles.cancelBtn, pressed ? styles.cancelPressed : null, busy ? styles.cancelBusy : null]}
                  onPress={() => confirmCancel(b)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy, busy }}
                  accessibilityLabel={`${t.cancelBooking} — ${b.status.replace(/_/g, ' ')}`}
                >
                  <Text style={styles.cancelText}>{busy ? '…' : t.cancelBooking}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}

      {recent.length > 0 ? (
        <>
          <Text style={styles.section}>{sw ? 'Ulizotazama hivi karibuni' : 'Recently viewed'}</Text>
          {recent.slice(0, 8).map((r) => (
            <Link key={r.id} href={`/listing/${r.slug ?? r.id}`} asChild>
              <Pressable
                style={({ pressed }) => [styles.recentRow, pressed ? styles.recentPressed : null]}
                accessibilityRole="link"
                accessibilityLabel={r.title}
              >
                <IconCalendar size={18} color={colors.primary} />
                <Text style={styles.recentTitle} numberOfLines={1}>{r.title}</Text>
              </Pressable>
            </Link>
          ))}
        </>
      ) : null}

      <FlatList data={[]} renderItem={null} ListEmptyComponent={null} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  content: { padding: spacing.lg, paddingTop: spacing['2xl'], paddingBottom: spacing['4xl'] },
  heading: { fontSize: 24, fontWeight: '800', color: colors.text },
  section: { fontSize: 19, fontWeight: '700', color: colors.text, marginTop: spacing['2xl'], marginBottom: spacing.md },
  empty: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    color: neutral[700],
    fontSize: 15,
    lineHeight: 21,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  bookingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  pill: { borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10, overflow: 'hidden' },
  pillText: { fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  total: { fontWeight: '800', color: colors.text, fontSize: 16 },
  meta: { color: colors.textSecondary, marginTop: spacing.xs, fontSize: 14 },
  cancelBtn: {
    borderWidth: 1,
    borderColor: semantic.danger,
    borderRadius: radius.sm,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: spacing.md,
  },
  cancelPressed: { backgroundColor: semantic.dangerSoft },
  cancelBusy: { opacity: 0.6 },
  cancelText: { color: semantic.danger, fontWeight: '700', fontSize: 15 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    minHeight: 52,
  },
  recentPressed: { opacity: 0.8 },
  recentTitle: { flex: 1, fontWeight: '600', fontSize: 16, color: colors.text },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: semantic.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  errorText: { flex: 1, color: semantic.danger, fontWeight: '600', lineHeight: 20 },
});
