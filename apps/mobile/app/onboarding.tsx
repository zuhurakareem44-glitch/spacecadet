/**
 * First-launch onboarding — shown ONCE (SecureStore flag in lib/prefs.ts),
 * then skipped forever. Three value pages, then a permission page that
 * asks for notifications IN CONTEXT (Android 13+ POST_NOTIFICATIONS):
 * why we ask, what it unlocks (new messages, booking updates), and a clear
 * Allow / Not now choice. Denying is a respected, remembered answer — the
 * app never re-prompts silently and never blocks browsing on it.
 *
 * The notification prompt itself uses expo-notifications (installed for
 * SDK 54); the manifest permission is declared in app.json so the system
 * dialog can actually appear.
 */
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { getLocale, STRINGS, type Locale } from '../lib/i18n';
import { useEffect } from 'react';
import { markOnboarded, setNotificationConsent } from '../lib/prefs';
import { brand, colors, neutral, radius, spacing } from '../lib/theme';
import { IconBell, IconCalendar, IconCompass, IconHeart, IconMessage } from '../lib/icons';

interface Page {
  Icon: (p: { size?: number; color?: string }) => React.ReactElement;
  titleEn: string;
  titleSw: string;
  bodyEn: string;
  bodySw: string;
}

const PAGES: Page[] = [
  {
    Icon: IconCompass,
    titleEn: 'Find it. Rent it. Buy it.',
    titleSw: 'Tafuta. Kodi. Nunua.',
    bodyEn: 'Stays, homes, land, cars and equipment around Mwanza — one marketplace, prices always in their real currency and unit.',
    bodySw: 'Malazi, nyumba, ardhi, magari na vifaa karibu na Mwanza — soko moja, bei kila wakati katika sarafu na kipimo chake halisi.',
  },
  {
    Icon: IconCalendar,
    titleEn: 'Book online, honestly',
    titleSw: 'Weka nafasi mtandaoni, kwa uaminifu',
    bodyEn: 'Bookable stays and hires get a 30-minute hold while you pay. Taken dates are checked first — the calendar never double-books.',
    bodySw: 'Malazi na kukodi kunayoweza kuwekwa mtandaoni hupata nafasi ya dakika 30 wakati unalipa. Tarehe zilizookwa hukaguliwa kwanza — kalenda haibooki mara mbili kamwe.',
  },
  {
    Icon: IconMessage,
    titleEn: 'Talk to the seller here',
    titleSw: 'Zungumza na muuzaji hapa',
    bodyEn: 'Send an enquiry from any listing and keep the whole conversation in Messages. Save the ones you love with the heart.',
    bodySw: 'Tuma swali kutoka tangazo lolote na uendelee na mazungumzo yote kwenye Ujumbe. Hifadhi unayopenda kwa moyo.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [locale, setLocaleState] = useState<Locale>('en');
  const [busy, setBusy] = useState(false);
  const sw = locale === 'sw';
  void STRINGS;

  useEffect(() => {
    void getLocale().then(setLocaleState);
  }, []);

  const isPermissions = step === PAGES.length;

  async function finish() {
    // Persist first, then navigate — but navigation ALWAYS happens:
    // a persistence failure must never strand the user here (that was
    // part of the v0.1.7 startup-loop class of bugs). The root gate
    // reads the flag once at cold start and never re-reads it, so
    // completing onboarding can never re-trigger the gate either.
    try {
      await markOnboarded();
    } finally {
      router.replace('/');
    }
  }

  async function allowNotifications() {
    setBusy(true);
    try {
      // Android channel so future push (booking/message alerts) has a home.
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'SpaceCadet updates',
          importance: Notifications.AndroidImportance.DEFAULT,
        }).catch(() => undefined);
      }
      const res = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      }).catch(() => null);
      await setNotificationConsent(res?.status === 'granted' ? 'granted' : 'denied');
    } catch {
      await setNotificationConsent('denied').catch(() => undefined);
    } finally {
      setBusy(false);
      // finish() persists, then navigates in its own finally — the
      // gate reads the flag once at cold start, so this can never
      // re-trigger onboarding.
      await finish();
    }
  }

  async function skipNotifications() {
    await setNotificationConsent('denied');
    await finish();
  }

  if (!isPermissions) {
    const page = PAGES[step]!;
    const Icon = page.Icon;
    const last = step === PAGES.length - 1;
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of ${PAGES.length + 1}`}>
          {PAGES.map((_, i) => (
            <View key={i} style={[styles.dot, i === step ? styles.dotActive : null]} />
          ))}
          <View style={styles.dot} />
        </View>

        <View style={styles.iconTile}>
          <Icon size={44} color={brand.forest} />
        </View>
        <Text style={styles.title}>{sw ? page.titleSw : page.titleEn}</Text>
        <Text style={styles.body}>{sw ? page.bodySw : page.bodyEn}</Text>

        <Pressable
          style={({ pressed }) => [styles.primary, pressed ? styles.pressed : null]}
          onPress={() => setStep(step + 1)}
          accessibilityRole="button"
          accessibilityLabel={last ? (sw ? 'Endelea' : 'Continue') : sw ? 'Ifuatayo' : 'Next'}
        >
          <Text style={styles.primaryText}>{last ? (sw ? 'Endelea' : 'Continue') : sw ? 'Ifuatayo' : 'Next'}</Text>
        </Pressable>
        <Pressable style={styles.skip} onPress={() => void finish()} accessibilityRole="button" accessibilityLabel={sw ? 'Ruka' : 'Skip'}>
          <Text style={styles.skipText}>{sw ? 'Ruka' : 'Skip'}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.dots} accessibilityLabel={sw ? 'Hatua ya mwisho' : 'Final step'}>
        {PAGES.map((_, i) => (
          <View key={i} style={styles.dot} />
        ))}
        <View style={[styles.dot, styles.dotActive]} />
      </View>

      <View style={styles.iconTile}>
        <IconBell size={44} color={brand.forest} />
      </View>
      <Text style={styles.title}>
        {sw ? 'Pata taarifa kuhusu ujumbe na nafasi zako' : 'Hear about new messages and bookings'}
      </Text>
      <Text style={styles.body}>
        {sw
          ? 'Ruhusu arifa ili upate ujumbe mpya wa muuzaji na mabadiliko ya nafasi yako mara moja. Unaweza kuzima hili baadaye wakati wowote — programu itafanya kazi sawa bila hilo.'
          : 'Allow notifications so a seller’s reply or a booking change reaches you right away. You can turn this off later at any time — the app works exactly the same without it.'}
      </Text>

      <View style={styles.benefitRow}>
        <IconMessage size={18} color={brand.forest} />
        <Text style={styles.benefitText}>{sw ? 'Majibu ya muuzaji kwenye maswali yako' : 'Seller replies to your enquiries'}</Text>
      </View>
      <View style={styles.benefitRow}>
        <IconCalendar size={18} color={brand.forest} />
        <Text style={styles.benefitText}>{sw ? 'Mabadiliko ya nafasi na ukumbusho' : 'Booking changes and reminders'}</Text>
      </View>
      <View style={styles.benefitRow}>
        <IconHeart size={18} color={brand.forest} />
        <Text style={styles.benefitText}>{sw ? 'Bei inapungua kwenye ulichohifadhi (wakati ujao)' : 'Price drops on saved listings (coming soon)'}</Text>
      </View>

      <Pressable
        style={({ pressed }) => [styles.primary, pressed ? styles.pressed : null, busy ? styles.disabled : null]}
        onPress={() => void allowNotifications()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        accessibilityLabel={sw ? 'Ruhusu arifa' : 'Allow notifications'}
      >
        <Text style={styles.primaryText}>{busy ? '…' : sw ? 'Ruhusu arifa' : 'Allow notifications'}</Text>
      </Pressable>
      <Pressable
        style={styles.skip}
        onPress={() => void skipNotifications()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={sw ? 'Si sasa' : 'Not now'}
      >
        <Text style={styles.skipText}>{sw ? 'Si sasa' : 'Not now'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  content: { padding: spacing.xl, paddingTop: spacing['4xl'], paddingBottom: spacing['4xl'] },
  dots: { flexDirection: 'row', gap: spacing.xs, justifyContent: 'center', marginBottom: spacing['3xl'] },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: neutral[300] },
  dotActive: { backgroundColor: brand.forest, width: 24 },
  iconTile: {
    width: 88,
    height: 88,
    borderRadius: radius.lg,
    backgroundColor: brand.limeSoft,
    borderWidth: 1,
    borderColor: brand.lime100,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing['2xl'],
  },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 24, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, alignSelf: 'center' },
  benefitText: { fontSize: 15, color: colors.text, fontWeight: '600' },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: spacing['3xl'],
  },
  pressed: { backgroundColor: colors.primaryHover },
  disabled: { opacity: 0.6 },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  skip: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: spacing.md },
  skipText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
});
