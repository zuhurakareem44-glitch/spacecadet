/**
 * Listing detail (SPEC §18.6, Directive §11): deep-linkable
 * (spacecadet://listing/:slug), offline-honest, availability checked before
 * holds, save/report actions, view recorded for signed-in users.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getToken, mobileApi, type MobileListing } from '../../lib/api';
import { STRINGS, getLocale, type Locale } from '../../lib/i18n';

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [listing, setListing] = useState<(MobileListing & { media: unknown[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enquiryText, setEnquiryText] = useState('');
  const [saved, setSaved] = useState(false);
  const [locale, setLocaleState] = useState<Locale>('en');
  const [bookedRanges, setBookedRanges] = useState<Array<{ startsAt: string; endsAt: string }>>([]);
  const t = STRINGS[locale];

  useEffect(() => {
    void getLocale().then(setLocaleState);
    (async () => {
      try {
        const res = await mobileApi.getListing(String(id));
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
        setError(locale === 'sw' ? 'Ingia kwanza (kibonyezo cha Kuingia).' : 'Please sign in first.');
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
        setMessage(`Hold placed (${hold.status}) — ${hold.totalMinor} ${hold.currency}. ${locale === 'sw' ? 'Nafasi inathibitishwa tu baada ya malipo yaliyothibitishwa.' : 'Booking confirms only after a verified provider event.'}`);
      } else {
        const res = await mobileApi.createEnquiry(offer.id, enquiryText || undefined);
        setMessage(`Enquiry sent (${res.status}). ${locale === 'sw' ? 'Muuzaji atajibu kwenye SpaceCadet Yangu.' : 'The seller responds in My SpaceCadet.'}`);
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
      setError(locale === 'sw' ? 'Ingia kwanza kuhifadhi.' : 'Sign in to save listings.');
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
      locale === 'sw' ? 'Ripoti tangazo hili kwa timu ya usimamizi?' : 'Report this listing to moderation?',
      [
        { text: locale === 'sw' ? 'Ghairi' : 'Cancel', style: 'cancel' },
        {
          text: locale === 'sw' ? 'Ripoti' : 'Report',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await mobileApi.reportListing(listing.id, 'reported_in_app');
                setMessage(locale === 'sw' ? 'Asante — ripoti imepokelewa.' : 'Thank you — report received by moderation.');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not file report');
              }
            })();
          },
        },
      ],
    );
  }

  if (loading) return <ActivityIndicator size="large" color="#0e7c7b" style={styles.loader} accessibilityLabel="Loading listing" />;
  if (!listing) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>{error ?? 'Listing not found'}</Text>
      </View>
    );
  }

  const offer = listing.offers[0];
  const published = listing.status === 'published';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.category}>{listing.categorySlug.replace(/-/g, ' ')}</Text>
      <Text style={styles.title}>{listing.title}</Text>
      <Text style={styles.desc}>{listing.description}</Text>

      <View style={styles.actionRow}>
        <Pressable
          style={[styles.chipBtn, saved ? styles.chipBtnActive : null]}
          onPress={() => void toggleSave()}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? t.saved : t.save}
        >
          <Text style={[styles.chipBtnText, saved ? styles.chipBtnTextActive : null]}>{saved ? `♥ ${t.saved}` : `♡ ${t.save}`}</Text>
        </Pressable>
        <Pressable style={styles.chipBtn} onPress={report} accessibilityRole="button" accessibilityLabel={t.report}>
          <Text style={styles.chipBtnText}>⚑ {t.report}</Text>
        </Pressable>
      </View>

      {!published ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>
            {locale === 'sw' ? 'Tangazo hili halipatikani kwa sasa' : 'This listing is not currently available'} ({listing.status.replace(/_/g, ' ')}).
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
                  {locale === 'sw' ? 'Tarehe zilizookwa:' : 'Reserved dates:'}{' '}
                  {bookedRanges.slice(0, 3).map((r) => `${new Date(r.startsAt).toLocaleDateString()}–${new Date(r.endsAt).toLocaleDateString()}`).join(' · ')}
                </Text>
              ) : null}
              <Pressable
                style={styles.primary}
                onPress={() => void act('book')}
                disabled={busy || !published}
                accessibilityRole="button"
                accessibilityLabel={t.holdAndPay}
              >
                <Text style={styles.primaryText}>{busy ? '…' : `${t.holdAndPay} (${locale === 'sw' ? 'siku 7 baadaye' : 'in 7 days'})`}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder={locale === 'sw' ? 'Ujumbe kwa muuzaji (hiari)' : 'Message to seller (optional)'}
                value={enquiryText}
                onChangeText={setEnquiryText}
                accessibilityLabel="Enquiry message"
              />
              <Pressable
                style={styles.primary}
                onPress={() => void act('enquire')}
                disabled={busy || !published}
                accessibilityRole="button"
                accessibilityLabel={t.sendEnquiry}
              >
                <Text style={styles.primaryText}>{busy ? '…' : t.sendEnquiry}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      {message ? <Text style={styles.success} accessibilityLiveRegion="polite">{message}</Text> : null}
      {error ? <Text style={styles.error} accessibilityLiveRegion="assertive">{error}</Text> : null}

      <Text style={styles.note}>
        {locale === 'sw'
          ? 'Maswali/muamila kamwe hayadai SpaceCadet hubeba pesa zako au kuhakikisha uhamisho wa kisheria. Nafasi za mtandaoni huisha baada ya dakika 30 bila malipo yaliyothibitishwa.'
          : 'Enquiry/deal listings never imply SpaceCadet holds your money or guarantees legal transfer. Booked-online holds expire after 30 minutes if payment isn’t confirmed.'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fbfaf7' },
  content: { padding: 16 },
  loader: { marginTop: 48 },
  category: { textTransform: 'uppercase', color: '#0e7c7b', fontWeight: '700', fontSize: 12 },
  title: { fontSize: 24, fontWeight: '800', color: '#0b2a4a', marginTop: 6 },
  desc: { color: '#334155', marginTop: 10, lineHeight: 22 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  chipBtn: { borderWidth: 1, borderColor: '#cfd6dd', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: '#ffffff' },
  chipBtnActive: { backgroundColor: '#0e7c7b', borderColor: '#0e7c7b' },
  chipBtnText: { fontWeight: '700', color: '#0b2a4a' },
  chipBtnTextActive: { color: '#ffffff' },
  warning: { backgroundColor: '#fef3c7', borderRadius: 10, padding: 12, marginTop: 14 },
  warningText: { color: '#92400e', fontWeight: '600' },
  card: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e7e2d6', borderRadius: 14, padding: 16, marginTop: 16 },
  price: { fontSize: 20, fontWeight: '800', color: '#0b2a4a' },
  mode: { color: '#64748b', marginTop: 4, textTransform: 'capitalize' },
  availNote: { color: '#64748b', fontSize: 12, marginTop: 8 },
  primary: { backgroundColor: '#0e7c7b', borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 14 },
  primaryText: { color: '#ffffff', fontWeight: '700', fontSize: 16 },
  input: { borderWidth: 1, borderColor: '#cfd6dd', borderRadius: 10, padding: 12, marginTop: 14, backgroundColor: '#ffffff', minHeight: 48 },
  success: { color: '#065f46', marginTop: 14, fontWeight: '600' },
  error: { color: '#b91c1c', marginTop: 14, fontWeight: '600', padding: 16 },
  note: { color: '#94a3b8', fontSize: 12, marginTop: 18, lineHeight: 18 },
});
