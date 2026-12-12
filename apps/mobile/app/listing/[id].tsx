/**
 * Listing detail: deep-linkable (spacecadet://listing/:slug),
 * offline-honest, availability checked before holds, save/report
 * actions, view recorded for signed-in users. The CTA matches the
 * transaction model — "Hold & pay" only for managed bookings, never for
 * enquiry-led sales.
 *
 * Fixes in this pass:
 *  - photo gallery over ALL approved media (was: single cover only),
 *    using the API-resolved absolute `url` per photo;
 *  - "You may also like" recommendations (GET /listings/:id/related) —
 *    previously missing entirely in the APK;
 *  - enquiry now opens the real conversation (Messages) instead of
 *    promising "the seller responds in My SpaceCadet" with nowhere to go;
 *  - skeleton while loading (was a bare spinner).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { getToken, mediaUri, mobileApi, type MobileListing, type MobileMedia } from '../../lib/api';
import { STRINGS, getLocale, type Locale } from '../../lib/i18n';
import { ListingDetailSkeleton } from '../../lib/Skeletons';
import { colors, neutral, radius, semantic, spacing } from '../../lib/theme';
import {
  IconAlert,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconFlag,
  IconHeart,
  IconHeartFilled,
  IconImage,
  IconMessage,
} from '../../lib/icons';

type ListingDetail = MobileListing & {
  media: MobileMedia[];
  seller?: { displayName?: string } | null;
};

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [related, setRelated] = useState<MobileListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enquiryText, setEnquiryText] = useState('');
  const [saved, setSaved] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [locale, setLocaleState] = useState<Locale>('en');
  const [bookedRanges, setBookedRanges] = useState<Array<{ startsAt: string; endsAt: string }>>([]);
  const t = STRINGS[locale];
  const sw = locale === 'sw';

  const photos = useMemo(() => {
    if (!listing) return [];
    const approved = listing.media
      .filter((m) => m.moderationState === 'approved')
      .sort((a, b) => {
        const coverDiff = (b.isCover ? 1 : 0) - (a.isCover ? 1 : 0);
        if (coverDiff !== 0) return coverDiff;
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });
    const uris = approved
      .map((m) => mediaUri(m.url ?? m.objectKey ?? null))
      .filter((u): u is string => Boolean(u));
    if (uris.length === 0) {
      const cover = mediaUri(listing.coverObjectKey ?? null);
      return cover ? [cover] : [];
    }
    return uris;
  }, [listing]);

  useEffect(() => {
    void getLocale().then(setLocaleState);
    (async () => {
      try {
        const res = (await mobileApi.getListing(String(id))) as ListingDetail;
        setListing(res);
        setPhotoIndex(0);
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
        // Recommendations (best-effort: never block the detail on them).
        const rel = await mobileApi.getRelated(res.id).catch(() => [] as MobileListing[]);
        setRelated(rel.filter((r) => r.id !== res.id));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load this listing');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const stepPhoto = useCallback(
    (dir: 1 | -1) => {
      if (photos.length < 2) return;
      setPhotoIndex((i) => (i + dir + photos.length) % photos.length);
    },
    [photos.length],
  );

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
        const res = await mobileApi.createEnquiry(offer.id, enquiryText || undefined) as unknown as {
          id: string;
          status: string;
          conversationId?: string | null;
        };
        setMessage(`Enquiry sent (${res.status}). ${sw ? 'Muuzaji atajibu kwenye Ujumbe.' : 'The seller replies in Messages.'}`);
        if (res.conversationId) {
          router.push(`/messages/${res.conversationId}` as never);
        }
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
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <ListingDetailSkeleton />
      </ScrollView>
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
  const currentPhoto = photos[Math.min(photoIndex, Math.max(0, photos.length - 1))];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable
        style={({ pressed }) => [styles.backLink, pressed ? styles.backPressed : null]}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityRole="button"
        accessibilityLabel={sw ? 'Nyuma' : 'Back'}
      >
        <IconChevronLeft size={19} color={colors.primary} />
        <Text style={styles.backLinkText}>{sw ? 'Nyuma' : 'Back'}</Text>
      </Pressable>

      <View style={styles.gallery}>
        {currentPhoto ? (
          <View>
            <Image source={{ uri: currentPhoto }} style={styles.coverImage} resizeMode="cover" accessibilityLabel={listing.title} />
            {photos.length > 1 ? (
              <>
                <Pressable
                  style={[styles.galleryArrow, styles.arrowLeft]}
                  onPress={() => stepPhoto(-1)}
                  accessibilityRole="button"
                  accessibilityLabel={sw ? 'Picha iliyotangulia' : 'Previous photo'}
                >
                  <IconChevronLeft size={22} color={colors.text} />
                </Pressable>
                <Pressable
                  style={[styles.galleryArrow, styles.arrowRight]}
                  onPress={() => stepPhoto(1)}
                  accessibilityRole="button"
                  accessibilityLabel={sw ? 'Picha inayofuata' : 'Next photo'}
                >
                  <IconChevronRight size={22} color={colors.text} />
                </Pressable>
                <View style={styles.photoCounter}>
                  <Text style={styles.photoCounterText}>
                    {Math.min(photoIndex + 1, photos.length)} / {photos.length}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        ) : (
          <View style={[styles.coverImage, styles.coverFallback]}>
            <IconImage size={34} color={colors.primary} />
            <Text style={styles.coverFallbackText}>{listing.categorySlug.replace(/-/g, ' ')}</Text>
            <Text style={styles.coverFallbackSub}>{sw ? 'Hakuna picha zilizoidhinishwa bado' : 'No approved photos yet'}</Text>
          </View>
        )}
        {photos.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbs} contentContainerStyle={styles.thumbsContent}>
            {photos.map((uri, i) => (
              <Pressable
                key={`${uri}-${i}`}
                onPress={() => setPhotoIndex(i)}
                accessibilityRole="button"
                accessibilityState={{ selected: i === photoIndex }}
                accessibilityLabel={`${sw ? 'Picha' : 'Photo'} ${i + 1}`}
                style={[styles.thumb, i === photoIndex ? styles.thumbActive : null]}
              >
                <Image source={{ uri }} style={styles.thumbImage} resizeMode="cover" />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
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
          onPress={() => router.push('/messages' as never)}
          accessibilityRole="button"
          accessibilityLabel={t.messages}
        >
          <IconMessage size={16} color={neutral[800]} />
          <Text style={styles.chipBtnText}>{t.messages}</Text>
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

      {related.length > 0 ? (
        <View style={styles.relatedWrap}>
          <Text style={styles.relatedTitle}>{t.relatedListings}</Text>
          {related.map((r) => {
            const cover = mediaUri(r.coverObjectKey ?? null);
            const relOffer = r.offers[0];
            return (
              <Link key={r.id} href={`/listing/${r.slug ?? r.id}`} asChild>
                <Pressable
                  style={({ pressed }) => [styles.relatedRow, pressed ? styles.relatedPressed : null]}
                  accessibilityRole="link"
                  accessibilityLabel={r.title}
                >
                  {cover ? (
                    <Image source={{ uri: cover }} style={styles.relatedThumb} resizeMode="cover" accessibilityLabel={r.title} />
                  ) : (
                    <View style={[styles.relatedThumb, styles.coverFallback]}>
                      <IconImage size={20} color={colors.primary} />
                    </View>
                  )}
                  <View style={styles.relatedBody}>
                    <Text style={styles.relatedName} numberOfLines={2}>{r.title}</Text>
                    {relOffer ? (
                      <Text style={styles.relatedPrice}>
                        {relOffer.amountMinor} {relOffer.currency} · {relOffer.priceUnit.replace(/_/g, ' ')}
                      </Text>
                    ) : (
                      <Text style={styles.relatedMeta}>{sw ? 'Bei kwa maswali' : 'Price on enquiry'}</Text>
                    )}
                  </View>
                </Pressable>
              </Link>
            );
          })}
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
  backLinkText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  gallery: { marginBottom: spacing.lg },
  coverImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: neutral[100] },
  coverFallback: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, backgroundColor: '#F5FBE3' },
  coverFallbackText: { color: colors.textSecondary, fontWeight: '700', fontSize: 14, textTransform: 'capitalize', marginTop: spacing.sm },
  coverFallbackSub: { color: colors.textMuted, fontSize: 12 },
  galleryArrow: {
    position: 'absolute',
    top: '42%',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: { left: spacing.md },
  arrowRight: { right: spacing.md },
  photoCounter: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: neutral[900],
    borderRadius: radius.xs,
    paddingVertical: 3,
    paddingHorizontal: 8,
    opacity: 0.85,
  },
  photoCounterText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  thumbs: { marginTop: spacing.sm },
  thumbsContent: { gap: spacing.sm },
  thumb: {
    width: 64,
    height: 48,
    borderRadius: radius.xs,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    opacity: 0.75,
  },
  thumbActive: { borderColor: colors.primary, opacity: 1 },
  thumbImage: { width: '100%', height: '100%' },
  category: { textTransform: 'uppercase', letterSpacing: 0.6, color: colors.primary, fontWeight: '700', fontSize: 12 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.text, marginTop: spacing.xs },
  desc: { color: neutral[700], marginTop: spacing.md, lineHeight: 23, fontSize: 15 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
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
  relatedWrap: { marginTop: spacing['2xl'] },
  relatedTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: spacing.md },
  relatedRow: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 72,
  },
  relatedPressed: { opacity: 0.8 },
  relatedThumb: { width: 84, height: 64, borderRadius: radius.sm, backgroundColor: neutral[100] },
  relatedBody: { flex: 1, minWidth: 0, justifyContent: 'center' },
  relatedName: { fontSize: 15, fontWeight: '600', color: colors.text },
  relatedPrice: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 4 },
  relatedMeta: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  note: { color: colors.textMuted, fontSize: 12, marginTop: spacing.xl, lineHeight: 18 },
});
