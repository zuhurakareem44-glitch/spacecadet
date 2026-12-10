/**
 * Explore (SPEC §18.2/§18.6): mobile-first, low-bandwidth friendly list.
 * Public browsing needs no account; prices always show currency + unit.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { mobileApi, type MobileListing } from '../lib/api';
import { STRINGS, getLocale, setLocale as persistLocale, type Locale } from '../lib/i18n';

const SORTS = [
  { key: 'newest', en: 'Newest', sw: 'Mpya' },
  { key: 'price_asc', en: 'Price ↑', sw: 'Bei ↑' },
  { key: 'price_desc', en: 'Price ↓', sw: 'Bei ↓' },
];

const CATEGORIES = [
  { slug: '', label: 'All' },
  { slug: 'stays', label: 'Stays' },
  { slug: 'residential-property', label: 'Property' },
  { slug: 'land', label: 'Land' },
  { slug: 'vehicles', label: 'Vehicles' },
  { slug: 'equipment', label: 'Equipment' },
];

const MODE_LABELS: Record<string, string> = {
  managed_booking: 'Book online',
  enquiry_only: 'Enquiry only',
  offer_and_deal: 'Make an offer',
  external_transaction: 'Off-platform deal',
};

function formatMobilePrice(amountMinor: string, currency: string, priceUnit: string): string {
  const exponent = currency === 'UGX' || currency === 'RWF' ? 0 : 2;
  const value = BigInt(amountMinor);
  const whole = exponent === 0 ? value.toString() : (value / 100n).toString();
  const fraction = exponent === 0 ? '' : `.${(value % 100n).toString().padStart(2, '0')}`;
  const unit =
    priceUnit === 'per_night' ? '/night'
    : priceUnit === 'per_day' ? '/day'
    : priceUnit === 'per_month' ? '/month'
    : priceUnit === 'per_week' ? '/week'
    : priceUnit === 'per_hour' ? '/hour'
    : '';
  return `${currency} ${whole}${fraction} ${unit}`.trim();
}

export default function ExploreScreen() {
  const [listings, setListings] = useState<MobileListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('newest');
  const [locale, setLocaleState] = useState<Locale>('en');
  const t = STRINGS[locale];

  useEffect(() => {
    void getLocale().then(setLocaleState);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await mobileApi.search({ q: query || undefined, category: category || undefined, sort, limit: 20 });
      setListings(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load listings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [query, category, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t.tagline}</Text>
            <Text style={styles.heroSub}>Mwanza, Tanzania · prices in TZS with units shown</Text>
          </View>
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
      </View>

      <TextInput
        style={styles.input}
        placeholder={t.searchPlaceholder}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={load}
        returnKeyType="search"
        accessibilityLabel={t.search}
      />

      <View style={styles.chips}>
        {CATEGORIES.map((c) => (
          <Pressable
            key={c.slug || 'all'}
            onPress={() => setCategory(c.slug)}
            style={[styles.chip, category === c.slug ? styles.chipActive : null]}
            accessibilityRole="button"
            accessibilityState={{ selected: category === c.slug }}
            accessibilityLabel={c.label}
          >
            <Text style={[styles.chipText, category === c.slug ? styles.chipTextActive : null]}>{c.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.chips} accessibilityLabel={t.sortLabel}>
        {SORTS.map((s) => (
          <Pressable
            key={s.key}
            onPress={() => setSort(s.key)}
            style={[styles.chip, sort === s.key ? styles.chipActive : null]}
            accessibilityRole="button"
            accessibilityState={{ selected: sort === s.key }}
            accessibilityLabel={locale === 'sw' ? s.sw : s.en}
          >
            <Text style={[styles.chipText, sort === s.key ? styles.chipTextActive : null]}>{locale === 'sw' ? s.sw : s.en}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <View accessibilityLabel="Loading listings">
          <ActivityIndicator size="large" color="#0e7c7b" style={styles.loader} />
          <Text style={styles.loadingText}>{locale === 'sw' ? 'Inapakia…' : 'Loading…'}</Text>
        </View>
      ) : error ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{error}</Text>
          <Pressable style={styles.retry} onPress={load} accessibilityRole="button" accessibilityLabel={t.retry}>
            <Text style={styles.retryText}>{t.retry}</Text>
          </Pressable>
        </View>
      ) : listings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t.noResults}</Text>
          <Text style={styles.emptySub}>{t.noResultsHint}</Text>
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
          renderItem={({ item }) => {
            const offer = item.offers[0];
            return (
              <Link href={`/listing/${item.slug ?? item.id}`} asChild>
                <Pressable style={styles.card} accessibilityRole="link">
                  <Text style={styles.badge}>{offer ? (MODE_LABELS[offer.transactionMode] ?? offer.transactionMode) : ''}</Text>
                  <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.cardDesc} numberOfLines={2}>{item.description}</Text>
                  {offer ? (
                    <Text style={styles.price}>{formatMobilePrice(offer.amountMinor, offer.currency, offer.priceUnit)}</Text>
                  ) : null}
                  <Text style={styles.meta}>{item.categorySlug.replace(/-/g, ' ')}</Text>
                </Pressable>
              </Link>
            );
          }}
        />
      )}

      <View style={styles.footerNav}>
        <Link href="/login" style={styles.footerLink} accessibilityLabel={t.signIn}>{t.signIn}</Link>
        <Link href="/account" style={styles.footerLink} accessibilityLabel={t.mySpace}>{t.mySpace}</Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fbfaf7', padding: 16 },
  hero: { backgroundColor: '#0b2a4a', borderRadius: 16, padding: 18, marginBottom: 14 },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  langToggle: { flexDirection: 'row', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 8, overflow: 'hidden' },
  langBtn: { paddingVertical: 6, paddingHorizontal: 10 },
  langBtnActive: { backgroundColor: '#e8a33d' },
  langBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 12 },
  langBtnTextActive: { color: '#0b2a4a' },
  loadingText: { textAlign: 'center', color: '#64748b', marginTop: 8 },
  heroTitle: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  heroSub: { color: '#cbd5e1', marginTop: 4, fontSize: 13 },
  input: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cfd6dd', borderRadius: 10, padding: 12, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 },
  chip: { borderWidth: 1, borderColor: '#0e7c7b', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipActive: { backgroundColor: '#0e7c7b' },
  chipText: { color: '#0e7c7b', fontWeight: '600' },
  chipTextActive: { color: '#ffffff' },
  loader: { marginTop: 40 },
  empty: { alignItems: 'center', padding: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0b2a4a', textAlign: 'center' },
  emptySub: { color: '#64748b', marginTop: 6, textAlign: 'center' },
  retry: { marginTop: 12, backgroundColor: '#0e7c7b', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18 },
  retryText: { color: '#ffffff', fontWeight: '700' },
  card: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e7e2d6', borderRadius: 14, padding: 16, marginBottom: 12 },
  badge: { alignSelf: 'flex-start', backgroundColor: '#e8a33d', color: '#0b2a4a', fontSize: 11, fontWeight: '700', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9, overflow: 'hidden' },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#14202e', marginTop: 8 },
  cardDesc: { color: '#64748b', marginTop: 4 },
  price: { fontSize: 18, fontWeight: '800', color: '#0b2a4a', marginTop: 8 },
  meta: { color: '#94a3b8', fontSize: 12, textTransform: 'uppercase', marginTop: 4 },
  footerNav: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 },
  footerLink: { color: '#0e7c7b', fontWeight: '700', fontSize: 16 },
});
