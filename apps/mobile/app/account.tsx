/**
 * Profile tab (My SpaceCadet identity): who you are, which parties you
 * list as, organizations, notification consent, sign-out.
 *
 * Saved listings and bookings used to live HERE — which is why the Saved
 * and Activity tabs (both pushing /account) "always opened the settings
 * page". They now have their own routes (/saved, /activity); this screen
 * keeps only profile duties and links across.
 */
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { clearSession, getSessionUser, mobileApi, type MobileParty, type SessionUser } from '../lib/api';
import { STRINGS, getLocale, setLocale as persistLocale, type Locale } from '../lib/i18n';
import { RowSkeleton } from '../lib/Skeletons';
import { getNotificationConsent, setNotificationConsent } from '../lib/prefs';
import { brand, colors, neutral, radius, semantic, spacing } from '../lib/theme';
import { IconAlert, IconBell, IconBuilding, IconCalendar, IconHeart, IconMessage, IconPlus, IconUser } from '../lib/icons';

export default function AccountScreen() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [parties, setParties] = useState<MobileParty[]>([]);
  const [showOrgForm, setShowOrgForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgBusy, setOrgBusy] = useState(false);
  const [notifConsent, setNotifConsent] = useState<'granted' | 'denied' | 'not_asked'>('not_asked');
  const [locale, setLocaleState] = useState<Locale>('en');
  const t = STRINGS[locale];
  const sw = locale === 'sw';
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, loc, consent] = await Promise.all([getSessionUser(), getLocale(), getNotificationConsent()]);
      setLocaleState(loc);
      setNotifConsent(consent);
      setUser(u);
      if (!u) {
        router.replace('/login');
        return;
      }
      const orgRows = await mobileApi.myOrganizations().catch(() => [] as MobileParty[]);
      setParties(orgRows);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your profile');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeNotifications() {
    const next = notifConsent === 'granted' ? 'denied' : 'granted';
    if (next === 'granted') {
      const res = await Notifications.requestPermissionsAsync().catch(() => null);
      const granted = res?.status === 'granted';
      await setNotificationConsent(granted ? 'granted' : 'denied');
      setNotifConsent(granted ? 'granted' : 'denied');
    } else {
      await setNotificationConsent('denied');
      setNotifConsent('denied');
    }
  }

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
      <View style={styles.container}>
        <View style={styles.content}>
          <Pressable
            style={({ pressed }) => [styles.backLink, pressed ? styles.backPressed : null]}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityRole="button"
            accessibilityLabel={sw ? 'Nyuma' : 'Back'}
          >
            <Text style={styles.backChevron}>‹</Text>
            <Text style={styles.backLinkText}>{sw ? 'Nyuma' : 'Back'}</Text>
          </Pressable>
          <Text style={styles.title}>{t.mySpace}</Text>
          <RowSkeleton count={3} />
        </View>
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
      <Pressable
        style={({ pressed }) => [styles.backLink, pressed ? styles.backPressed : null]}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityRole="button"
        accessibilityLabel={sw ? 'Nyuma' : 'Back'}
      >
        <Text style={styles.backChevron}>‹</Text>
        <Text style={styles.backLinkText}>{sw ? 'Nyuma' : 'Back'}</Text>
      </Pressable>
      <Text style={styles.title}>{t.mySpace}</Text>
      <Text style={styles.sub}>{user.displayName} · {user.email}</Text>

      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="assertive">
          <IconAlert size={17} color={semantic.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.quickLinks}>
        <Link href="/saved" asChild>
          <Pressable style={styles.quickLink} accessibilityRole="link" accessibilityLabel={t.savedListings}>
            <IconHeart size={18} color={colors.primary} />
            <Text style={styles.quickLinkText}>{t.savedListings}</Text>
          </Pressable>
        </Link>
        <Link href="/activity" asChild>
          <Pressable style={styles.quickLink} accessibilityRole="link" accessibilityLabel={t.activity}>
            <IconCalendar size={18} color={colors.primary} />
            <Text style={styles.quickLinkText}>{t.activity}</Text>
          </Pressable>
        </Link>
        <Link href="/messages" asChild>
          <Pressable style={styles.quickLink} accessibilityRole="link" accessibilityLabel={t.messages}>
            <IconMessage size={18} color={colors.primary} />
            <Text style={styles.quickLinkText}>{t.messages}</Text>
          </Pressable>
        </Link>
      </View>

      <Text style={styles.heading}>{sw ? 'Unatangaza kama' : 'You are listing as'}</Text>
      {parties.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            {sw
              ? 'Hakuna akaunti za matangazo zilizopakiwa bado. Vuta upya, au tengeneza shirika hapa chini.'
              : 'No listing parties loaded yet. Pull to refresh, or create an organization below.'}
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
                {p.kind === 'individual' ? (sw ? 'Akaunti binafsi' : 'Personal account') : `Organization · ${p.role}`}
              </Text>
            </View>
          </View>
        ))
      )}

      {showOrgForm ? (
        <View style={styles.orgForm}>
          <Text style={styles.inputLabel}>{sw ? 'Jina la biashara' : 'Business name'}</Text>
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
              <Text style={styles.orgPrimaryText}>{orgBusy ? 'Creating…' : sw ? 'Tengeneza shirika' : 'Create organization'}</Text>
            </Pressable>
            <Pressable
              style={styles.orgCancel}
              onPress={() => setShowOrgForm(false)}
              disabled={orgBusy}
              accessibilityRole="button"
            >
              <Text style={styles.orgCancelText}>{sw ? 'Ghairi' : 'Cancel'}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.addOrg, pressed ? styles.addOrgPressed : null]}
          onPress={() => setShowOrgForm(true)}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Tengeneza shirika' : 'Create an organization'}
        >
          <IconPlus size={17} color={colors.primary} />
          <Text style={styles.addOrgText}>{sw ? 'Tengeneza shirika' : 'Create an organization'}</Text>
        </Pressable>
      )}

      <Text style={styles.heading}>{sw ? 'Mapendeleo' : 'Preferences'}</Text>

      <View style={styles.settingRow}>
        <IconBell size={19} color={colors.primary} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.settingTitle}>{sw ? 'Arifa' : 'Notifications'}</Text>
          <Text style={styles.meta}>
            {notifConsent === 'granted'
              ? (sw ? 'Imeruhusiwa — ujumbe na mabadiliko ya nafasi' : 'On — seller replies and booking updates')
              : notifConsent === 'denied'
                ? (sw ? 'Imezimwa — unaweza kuwasha wakati wowote' : 'Off — you can turn this on anytime')
                : (sw ? 'Haijaombwa bado' : 'Not asked yet')}
          </Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.toggleBtn, pressed ? styles.togglePressed : null]}
          onPress={() => void changeNotifications()}
          accessibilityRole="button"
          accessibilityState={{ selected: notifConsent === 'granted' }}
          accessibilityLabel={sw ? 'Badilisha arifa' : 'Toggle notifications'}
        >
          <Text style={styles.toggleText}>
            {notifConsent === 'granted' ? (sw ? 'Imezime' : 'Turn off') : sw ? 'Washa' : 'Turn on'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.settingRow}>
        <Text style={[styles.settingTitle, { flex: 1 }]}>{sw ? 'Lugha' : 'Language'}</Text>
        <View style={styles.langToggle} accessibilityRole="radiogroup" accessibilityLabel="Language">
          {(['en', 'sw'] as Locale[]).map((l) => (
            <Pressable
              key={l}
              onPress={() => { void persistLocale(l); setLocaleState(l); }}
              accessibilityRole="radio"
              accessibilityState={{ selected: locale === l }}
              accessibilityLabel={l === 'en' ? 'English' : 'Kiswahili'}
              style={[styles.langBtn, locale === l ? styles.langBtnActive : null]}
            >
              <Text style={[styles.langBtnText, locale === l ? styles.langBtnTextActive : null]}>{l.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </View>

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
  content: { padding: spacing.lg, paddingTop: spacing['2xl'], paddingBottom: spacing['4xl'] },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingRight: spacing.md,
    marginBottom: spacing.sm,
  },
  backPressed: { opacity: 0.7 },
  backChevron: { fontSize: 26, lineHeight: 28, color: colors.primary, fontWeight: '700' },
  backLinkText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text },
  sub: { color: colors.textSecondary, marginTop: spacing.xs, fontSize: 15 },
  heading: { fontSize: 19, fontWeight: '700', color: colors.text, marginTop: spacing['2xl'], marginBottom: spacing.md },
  quickLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  quickLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  quickLinkText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  empty: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  emptyText: { color: neutral[700], fontSize: 15, lineHeight: 21 },
  meta: { color: colors.textSecondary, marginTop: spacing.xs, fontSize: 14 },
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
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    minHeight: 56,
  },
  settingTitle: { fontWeight: '700', fontSize: 16, color: colors.text },
  toggleBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  togglePressed: { backgroundColor: brand.limeSoft },
  toggleText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: neutral[100],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  langBtn: { minHeight: 36, justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  langBtnActive: { backgroundColor: colors.surface },
  langBtnText: { color: colors.textSecondary, fontWeight: '700', fontSize: 12 },
  langBtnTextActive: { color: colors.text },
});
