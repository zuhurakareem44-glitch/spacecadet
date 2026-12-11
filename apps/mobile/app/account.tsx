/**
 * My SpaceCadet: saved listings + bookings with live server status —
 * offline never shows a fake success; refresh re-reads the API. Status
 * is always text + colour, never colour alone.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Link } from 'expo-router';
import { clearSession, getSessionUser, mobileApi, type MobileListing, type MobileParty, type SessionUser } from '../lib/api';
import { STRINGS, getLocale, type Locale } from '../lib/i18n';
import { brand, colors, neutral, radius, semantic, spacing } from '../lib/theme';
import { IconAlert, IconBuilding, IconPlus, IconUser } from '../lib/icons';

interface BookingRow {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  currency: string;
}

function statusPill(status: string): { bg: string; fg: string } {
  const s = status.toLowerCase();
  if (s.includes('confirm') || s.includes('complete') || s.includes('paid')) return { bg: semantic.successSoft, fg: '#0C5C3E' };
  if (s.includes('pending') || s.includes('hold') || s.includes('review')) return { bg: semantic.warningSoft, fg: '#7C4A08' };
  if (s.includes('cancel') || s.includes('reject') || s.includes('fail')) return { bg: semantic.dangerSoft, fg: '#8F2B2B' };
  return { bg: neutral[100], fg: neutral[700] };
}

export default function AccountScreen() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [saved, setSaved] = useState<MobileListing[]>([]);
  const [parties, setParties] = useState<MobileParty[]>([]);
  const [showOrgForm, setShowOrgForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgBusy, setOrgBusy] = useState(false);
  const [locale, setLocaleState] = useState<Locale>('en');
  const t = STRINGS[locale];
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, loc] = await Promise.all([getSessionUser(), getLocale()]);
      setLocaleState(loc);
      setUser(u);
      if (!u) {
        router.replace('/login');
        return;
      }
      const [rows, savedRows, orgRows] = await Promise.all([
        mobileApi.myBookings(),
        mobileApi.mySaved().catch(() => [] as MobileListing[]),
        mobileApi.myOrganizations().catch(() => [] as MobileParty[]),
      ]);
      setBookings(rows);
      setSaved(savedRows);
      setParties(orgRows);
      setError(null);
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

  async function createOrg() {
    const name = orgName.trim();
    if (name.length < 2) {
      setError('Enter the business name as it should appear to buyers.');
      return;
    }
    setOrgBusy(true);
    setError(null);
    try {
      const created = await mobileApi.createOrganization(name);
      setParties((prev) => [
        ...prev.filter((p) => p.id !== created.id),
        { id: created.id, kind: 'organization', displayName: created.legalName, role: created.role },
      ]);
      setOrgName('');
      setShowOrgForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the organization');
    } finally {
      setOrgBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading your SpaceCadet" />
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }
  if (!user) return null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <Text style={styles.title}>{t.mySpace}</Text>
      <Text style={styles.sub}>{user.displayName} · {user.email}</Text>

      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="assertive">
          <IconAlert size={17} color={semantic.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      <Text style={styles.heading}>You are listing as</Text>
      {parties.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            No listing parties loaded yet. Pull to refresh, or create an organization below.
          </Text>
        </View>
      ) : (
        parties.map((p) => (
          <View key={p.id} style={styles.partyRow}>
            <View style={styles.partyIcon}>
              {p.kind === 'individual' ? (
                <IconUser size={18} color={colors.primary} />
              ) : (
                <IconBuilding size={18} color={colors.primary} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.partyName} numberOfLines={1}>{p.displayName}</Text>
              <Text style={styles.meta}>
                {p.kind === 'individual' ? 'Personal account' : `Organization · ${p.role}`}
              </Text>
            </View>
          </View>
        ))
      )}

      {showOrgForm ? (
        <View style={styles.orgForm}>
          <Text style={styles.inputLabel}>Business name</Text>
          <TextInput
            style={styles.input}
            value={orgName}
            onChangeText={setOrgName}
            placeholder="e.g. Lakeview Stays Ltd"
            placeholderTextColor={neutral[500]}
            accessibilityLabel="Business name"
            autoFocus
          />
          <View style={styles.orgActions}>
            <Pressable
              style={({ pressed }) => [styles.orgPrimary, pressed ? styles.orgPrimaryPressed : null]}
              onPress={() => void createOrg()}
              disabled={orgBusy}
              accessibilityRole="button"
              accessibilityState={{ disabled: orgBusy }}
            >
              <Text style={styles.orgPrimaryText}>{orgBusy ? 'Creating…' : 'Create organization'}</Text>
            </Pressable>
            <Pressable
              style={styles.orgCancel}
              onPress={() => setShowOrgForm(false)}
              disabled={orgBusy}
              accessibilityRole="button"
            >
              <Text style={styles.orgCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.addOrg, pressed ? styles.addOrgPressed : null]}
          onPress={() => setShowOrgForm(true)}
          accessibilityRole="button"
          accessibilityLabel="Create an organization"
        >
          <IconPlus size={17} color={colors.primary} />
          <Text style={styles.addOrgText}>Create an organization</Text>
        </Pressable>
      )}

      <Text style={styles.heading}>{t.savedListings}</Text>
      {saved.length === 0 ? (
        <Text style={styles.empty}>{t.noSaved}</Text>
      ) : (
        saved.map((s) => (
          <Link key={s.id} href={`/listing/${s.slug ?? s.id}`} asChild>
            <Pressable
              style={({ pressed }) => [styles.card, pressed ? styles.cardPressed : null]}
              accessibilityRole="link"
              accessibilityLabel={s.title}
            >
              <Text style={styles.cardTitle} numberOfLines={1}>{s.title}</Text>
              <Text style={styles.meta}>{s.categorySlug.replace(/-/g, ' ')}</Text>
            </Pressable>
          </Link>
        ))
      )}

      <Text style={styles.heading}>{t.yourBookings}</Text>
      {bookings.length === 0 ? (
        <Text style={styles.empty}>{t.noBookings}</Text>
      ) : (
        bookings.map((b) => {
          const pill = statusPill(b.status);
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
            </View>
          );
        })
      )}

      <Pressable
        style={({ pressed }) => [styles.signOut, pressed ? styles.signOutPressed : null]}
        onPress={async () => {
          await clearSession();
          router.replace('/');
        }}
        accessibilityRole="button"
      >
        <Text style={styles.signOutText}>{t.signOut}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  content: { padding: spacing.lg, paddingBottom: spacing['4xl'] },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.page, gap: spacing.sm },
  loadingText: { color: colors.textMuted, fontSize: 14 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text },
  sub: { color: colors.textSecondary, marginTop: spacing.xs, fontSize: 15 },
  heading: { fontSize: 19, fontWeight: '700', color: colors.text, marginTop: spacing['2xl'], marginBottom: spacing.md },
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
  cardPressed: { opacity: 0.8 },
  cardTitle: { fontWeight: '600', fontSize: 16, color: colors.text },
  bookingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  pill: { borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10, overflow: 'hidden' },
  pillText: { fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  meta: { color: colors.textSecondary, marginTop: spacing.xs, fontSize: 14 },
  total: { fontWeight: '800', color: colors.text, fontSize: 16 },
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
  signOut: {
    borderWidth: 1,
    borderColor: semantic.danger,
    borderRadius: radius.sm,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: spacing['2xl'],
  },
  signOutPressed: { backgroundColor: semantic.dangerSoft },
  signOutText: { color: semantic.danger, fontWeight: '700', fontSize: 15 },
  partyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  partyIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: brand.limeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partyName: { fontWeight: '600', fontSize: 16, color: colors.text },
  emptyText: { color: neutral[700], fontSize: 15, lineHeight: 21 },
  orgForm: {
    backgroundColor: brand.limeSoft,
    borderWidth: 1,
    borderColor: brand.lime100,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.sm,
  },
  inputLabel: { fontWeight: '600', fontSize: 13, color: neutral[800], marginBottom: spacing.xs },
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
  orgActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  orgPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 13,
  },
  orgPrimaryPressed: { backgroundColor: colors.primaryHover },
  orgPrimaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  orgCancel: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.surface,
  },
  orgCancelText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  addOrg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    marginTop: spacing.sm,
  },
  addOrgPressed: { opacity: 0.75 },
  addOrgText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
});
