/**
 * Listing detail (SPEC §18.6): deep-linkable (spacecadet://listing/:slug),
 * honest about offline state, booking holds explicit — never fake success.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getToken, mobileApi, type MobileListing } from '../../lib/api';

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [listing, setListing] = useState<(MobileListing & { media: unknown[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enquiryText, setEnquiryText] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await mobileApi.getListing(String(id));
        setListing(res);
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
        setError('Please sign in first (use the Sign in tab). Demo password: demo-password-123.');
        return;
      }
      if (kind === 'book') {
        const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const end = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString();
        const hold = await mobileApi.placeHold(offer.id, { startsAt: start, endsAt: end });
        setMessage(`Hold placed (${hold.status}) — ${hold.totalMinor} ${hold.currency}. Confirm payment in My SpaceCadet; the booking confirms only after a verified provider event.`);
      } else {
        const res = await mobileApi.createEnquiry(offer.id, enquiryText || undefined);
        setMessage(`Enquiry sent (${res.status}). The seller responds in My SpaceCadet.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <ActivityIndicator size="large" color="#0e7c7b" style={styles.loader} />;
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

      {!published ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>This listing is not currently available ({listing.status.replace(/_/g, ' ')}).</Text>
        </View>
      ) : null}

      {offer ? (
        <View style={styles.card}>
          <Text style={styles.price}>
            {offer.amountMinor} {offer.currency} · {offer.priceUnit.replace(/_/g, ' ')}
          </Text>
          <Text style={styles.mode}>{offer.transactionMode.replace(/_/g, ' ')}</Text>
          {offer.transactionMode === 'managed_booking' ? (
            <Pressable style={styles.primary} onPress={() => void act('book')} disabled={busy || !published} accessibilityRole="button">
              <Text style={styles.primaryText}>{busy ? 'Placing hold…' : 'Hold & pay (dates in 7 days)'}</Text>
            </Pressable>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="Message to seller (optional)"
                value={enquiryText}
                onChangeText={setEnquiryText}
                accessibilityLabel="Enquiry message"
              />
              <Pressable style={styles.primary} onPress={() => void act('enquire')} disabled={busy || !published} accessibilityRole="button">
                <Text style={styles.primaryText}>{busy ? 'Sending…' : 'Send enquiry'}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      {message ? <Text style={styles.success} role="alert">{message}</Text> : null}
      {error ? <Text style={styles.error} role="alert">{error}</Text> : null}

      <Text style={styles.note}>
        Enquiry/deal listings never imply SpaceCadet holds your money or guarantees legal transfer.
        Booked-online holds expire after 30 minutes if payment isn’t confirmed.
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
  warning: { backgroundColor: '#fef3c7', borderRadius: 10, padding: 12, marginTop: 14 },
  warningText: { color: '#92400e', fontWeight: '600' },
  card: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e7e2d6', borderRadius: 14, padding: 16, marginTop: 16 },
  price: { fontSize: 20, fontWeight: '800', color: '#0b2a4a' },
  mode: { color: '#64748b', marginTop: 4, textTransform: 'capitalize' },
  primary: { backgroundColor: '#0e7c7b', borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 14 },
  primaryText: { color: '#ffffff', fontWeight: '700', fontSize: 16 },
  input: { borderWidth: 1, borderColor: '#cfd6dd', borderRadius: 10, padding: 12, marginTop: 14, backgroundColor: '#ffffff' },
  success: { color: '#065f46', marginTop: 14, fontWeight: '600' },
  error: { color: '#b91c1c', marginTop: 14, fontWeight: '600', padding: 16 },
  note: { color: '#94a3b8', fontSize: 12, marginTop: 18, lineHeight: 18 },
});
