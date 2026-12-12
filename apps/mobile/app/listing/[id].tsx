/**
 * Listing detail: deep-linkable (spacecadet://listing/:slug),
 * offline-honest, availability checked before holds, save/report
 * actions, view recorded for signed-in users. The CTA matches the
 * transaction model — "Hold & pay" only for managed bookings, never for
 * enquiry-led sales.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getToken, mediaUri, mobileApi, type MobileListing } from '../../lib/api';
import { STRINGS, getLocale, type Locale } from '../../lib/i18n';
import { colors, neutral, radius, semantic, spacing } from '../../lib/theme';
import { IconAlert, IconCheck, IconFlag, IconHeart, IconHeartFilled, IconImage } from '../../lib/icons';

interface MediaItem {
  id?: string;
  objectKey?: string;
  moderationState?: string;
}

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [listing, setListing] = useState<(MobileListing & { media: MediaItem[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enquiryText, setEnquiryText] = useState('');
  const [saved, setSaved] = useState(false);
  const [locale, setLocaleState] = useState<Locale>('en');
  const [bookedRanges, setBookedRanges] = useState<Array<{ startsAt: string; endsAt: string }>>([]);
  const t = STRINGS[locale];
  const sw = locale === 'sw';

  useEffect(() => {
    void getLocale().then(setLocaleState);
    (async () => {
      try {
        const res = (await mobileApi.getListing(String(id))) as MobileListing & { media: MediaItem[] };
        setListing(res);
        if (await getToken()) {
          void mobileApi.recordView(res.id).catch(() => undefined);
          try {
            const savedList = await mobileApi.mySaved();
            if (savedList.some((s) => s.id === res.id)) setSaved(true);
          } catch { /* best effort */ }
        }
        const offer = res.offers[0];
        if (offer?.transactionMode === 'managed_booking') {
          try {
            const avail = await mobileApi.offerAvailability(offer.id);
            setBookedRanges(avail.bookedRanges ?? []);
          } catch { /* best effort */ }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load this listing');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  async function act(kind: 'book' | 'enquire') {
    if (!listing) return;
    const offer = listing.offers[0];
    if (!offer) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (!(await getToken())) {
        setError(sw ? 'Ingia kwanza (kibonyezo cha Kuingia).' : 'Please sign in first.');
        return;
      }
      if (kind === 'book') {
        const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        const end = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000);
        const taken = bookedRanges.some(
          (r) => start.getTime() < new Date(r.endsAt).getTime() && new Date(r.startsAt).getTime() < end.getTime(),
        );
        if (taken) {
          setError(t.datesTaken);
          return;
        }
        const hold = await mobileApi.placeHold(offer.id, { startsAt: start.toISOString(), endsAt: end.toISOString() });
        setMessage(`Hold placed (${hold.status}) — ${hold.totalMinor} ${hold.currency}. ${sw ? 'Nafasi inathibitishwa tu baada ya malipo yaliyothibitishwa.' : 'Booking confirms only after a verified provider event.'}`);
      } else {
        const res = await mobileApi.createEnquiry(offer.id, enquiryText || undefined);
        setMessage(`Enquiry sent (${res.status}). ${sw ? 'Muuzaji atajibu kwenye SpaceCadet Yangu.' : 'The seller responds in My SpaceCadet.'}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function toggleSave() {
    if (!listing) return;
    if (!(await getToken())) {
      setError(sw ? 'Ingia kwanza kuhifadhi.' : 'Sign in to save listings.');
      return;
    }
    const next = !saved;
    setSaved(next);
    try {
      if (next) await mobileApi.saveListing(listing.id);
      else await mobileApi.unsaveListing(listing.id);
    } catch (err) {
      setSaved(!next);
      setError(err instanceof Error ? err.message : 'Could not update saved listings');
    }
  }

  function report() {
    if (!listing) return;
    Alert.alert(
      t.report,
      sw ? 'Ripoti tangazo hili kwa timu ya usimamizi?' : 'Report this listing to moderation?',
      [
        { text: sw ? 'Ghairi' : 'Cancel', style: 'cancel' },
        {
          text: sw ? 'Ripoti' : 'Report',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await mobileApi.reportListing(listing.id, 'reported_in_app');
                setMessage(sw ? 'Asante — ripoti imepokelewa.' : 'Thank you — report received by moderation.');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not file report');
              }
            })();
          },
        },
      ],
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading listing" />
        <Text style={styles.loadingText}>{sw ? 'Inapakia…' : 'Loading…'}</Text>
      </View>
    );
  }
  if (!listing) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText} accessibilityLiveRegion="assertive">{error ?? 'Listing not found'}</Text>
      </View>
    );
  }

  const offer = listing.offers[0];
  const published = listing.status === 'published';
  const cover = mediaUri(listing.media.find((m) => m.moderationState === 'approved' && m.objectKey)?.objectKey ?? null);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.gallery}>
        {cover ? (
          <Image source={{ uri: cover }} style={styles.coverImage} resizeMode="cover" accessibilityLabel={listing.title} />
        ) : (
          <View style={[styles.coverImage, styles.coverFallback]}>
            <IconImage size={34} color={colors.primary} />
            <Text style={styles.coverFallbackText}>{listing.categorySlug.replace(/-/g, ' ')}</Text>
            <Text style={styles.coverFallbackSub}>{sw ? 'Hakuna picha zilizoidhinishwa bado' : 'No approved photos yet'}</Text>
          </View>
        )}
      </View>

      <Text style={styles.category}>{listing.categorySlug.replace(/-/g, ' ')}</Text>
      <Text style={styles.title}>{listing.title}</Text>
      <Text style={styles.desc}>{listing.description}</Text>

      <View style={styles.actionRow}>
        <Pressable
          style={({ pressed }) => [styles.chipBtn, saved ? styles.chipBtnActive : null, pressed ? styles.chipPressed : null]}
          onPress={() => void toggleSave()}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? t.saved : t.save}
        >
          {saved ? <IconHeartFilled size={17} /> : <IconHeart size={17} color={neutral[800]} />}
          <Text style={[styles.chipBtnText, saved ? styles.chipBtnTextActive : null]}>{saved ? t.saved : t.save}</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.chipBtn, pressed ? styles.chipPressed : null]}
          onPress={report}
          accessibilityRole="button"
          accessibilityLabel={t.report}
        >
          <IconFlag size={16} color={neutral[600]} />
          <Text style={styles.chipBtnTextMuted}>{t.report}</Text>
        </Pressable>
      </View>

      {!published ? (
        <View style={styles.warning} accessibilityLiveRegion="polite">
          <IconAlert size={18} color={semantic.warning} />
          <Text style={styles.warningText}>
            {sw ? 'Tangazo hili halipatikani kwa sasa' : 'This listing is not currently available'} ({listing.status.replace(/_/g, ' ')}).
          </Text>
        </View>
      ) : null}

      {offer ? (
        <View style={styles.card}>
          <Text style={styles.price}>
            {offer.amountMinor} {offer.currency} · {offer.priceUnit.replace(/_/g, ' ')}
          </Text>
          <Text style={styles.mode}>{offer.transactionMode.replace(/_/g, ' ')}</Text>
          {offer.transactionMode === 'managed_booking' ? (
            <>
              {bookedRanges.length > 0 ? (
                <Text style={styles.availNote}>
                  {sw ? 'Tarehe zilizookwa:' : 'Reserved dates:'}{' '}
                  {bookedRanges.slice(0, 3).map((r) => `${new Date(r.startsAt).toLocaleDateString()}–${new Date(r.endsAt).toLocaleDateString()}`).join(' · ')}
                </Text>
              ) : null}
              <Pressable
                style={({ pressed }) => [styles.primary, pressed ? styles.primaryPressed : null]}
                onPress={() => void act('book')}
                disabled={busy || !published}
                accessibilityRole="button"
                accessibilityLabel={t.holdAndPay}
                accessibilityState={{ disabled: busy || !published }}
              >
                <Text style={styles.primaryText}>{busy ? '…' : `${t.holdAndPay} (${sw ? 'siku 7 baadaye' : 'in 7 days'})`}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.inputLabel}>{sw ? 'Ujumbe kwa muuzaji' : 'Message to seller'}</Text>
              <TextInput
                style={styles.input}
                placeholder={sw ? 'Ujumbe kwa muuzaji (hiari)' : 'Message to seller (optional)'}
                placeholderTextColor={neutral[500]}
                value={enquiryText}
                onChangeText={setEnquiryText}
                accessibilityLabel="Enquiry message"
                multiline
              />
              <Pressable
                style={({ pressed }) => [styles.primary, pressed ? styles.primaryPressed : null]}
                onPress={() => void act('enquire')}
                disabled={busy || !published}
                accessibilityRole="button"
                accessibilityLabel={t.sendEnquiry}
                accessibilityState={{ disabled: busy || !published }}
              >
                <Text style={styles.primaryText}>{busy ? '…' : t.sendEnquiry}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      {message ? (
        <View style={styles.feedbackOk} accessibilityLiveRegion="polite">
          <IconCheck size={17} color={semantic.success} />
          <Text style={styles.feedbackOkText}>{message}</Text>
        </View>
      ) : null}
      {error ? (
        <View style={styles.feedbackErr} accessibilityLiveRegion="assertive">
          <IconAlert size={17} color={semantic.danger} />
          <Text style={styles.feedbackErrText}>{error}</Text>
        </View>
      ) : null}

      <Text style={styles.note}>
        {sw
          ? 'Maswali/muamila kamwe hayadai SpaceCadet hubeba pesa zako au kuhakikisha uhamisho wa kisheria. Nafasi za mtandaoni huisha baada ya dakika 30 bila malipo yaliyothibitishwa.'
          : 'Enquiry/deal listings never imply SpaceCadet holds your money or guarantees legal transfer. Booked-online holds expire after 30 minutes if payment isn’t confirmed.'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  content: { padding: spacing.lg, paddingBottom: spacing['4xl'] },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.page, gap: spacing.sm },
  loadingText: { color: colors.textMuted, fontSize: 14 },
  gallery: { marginBottom: spacing.lg },
  coverImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: neutral[100] },
  coverFallback: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, backgroundColor: '#F5FBE3' },
  coverFallbackText: { color: colors.textSecondary, fontWeight: '700', fontSize: 14, textTransform: 'capitalize', marginTop: spacing.sm },
  coverFallbackSub: { color: colors.textMuted, fontSize: 12 },
  category: { textTransform: 'uppercase', letterSpacing: 0.6, color: colors.primary, fontWeight: '700', fontSize: 12 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.text, marginTop: spacing.xs },
  desc: { color: neutral[700], marginTop: spacing.md, lineHeight: 23, fontSize: 15 },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  chipBtnActive: { backgroundColor: neutral[900], borderColor: neutral[900] },
  chipPressed: { opacity: 0.7 },
  chipBtnText: { fontWeight: '700', color: colors.text, fontSize: 14 },
  chipBtnTextMuted: { fontWeight: '600', color: neutral[600], fontSize: 14 },
  chipBtnTextActive: { color: '#FFFFFF' },
  warning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: semantic.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  warningText: { flex: 1, color: '#7C4A08', fontWeight: '600', lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginTop: spacing.lg,
  },
  price: { fontSize: 21, fontWeight: '800', color: colors.text },
  mode: { color: colors.textSecondary, marginTop: 4, textTransform: 'capitalize', fontSize: 14 },
  availNote: { color: colors.textMuted, fontSize: 12, marginTop: spacing.sm, lineHeight: 17 },
  inputLabel: { fontWeight: '600', fontSize: 13, color: neutral[800], marginTop: spacing.lg, marginBottom: spacing.xs },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  primaryPressed: { backgroundColor: colors.primaryHover },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    minHeight: 52,
    fontSize: 16,
    color: colors.text,
  },
  feedbackOk: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: semantic.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  feedbackOkText: { flex: 1, color: semantic.success, fontWeight: '600', lineHeight: 20 },
  feedbackErr: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: semantic.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  feedbackErrText: { flex: 1, color: semantic.danger, fontWeight: '600', lineHeight: 20 },
  errorText: { color: semantic.danger, fontWeight: '600', padding: spacing.lg, lineHeight: 21 },
  note: { color: colors.textMuted, fontSize: 12, marginTop: spacing.xl, lineHeight: 18 },
});
