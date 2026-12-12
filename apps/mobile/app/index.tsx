/**
 * Explore: mobile-first, low-bandwidth friendly list. Public browsing
 * needs no account; prices always show currency + unit. Sharp search
 * panel, category chips, image-led cards with a designed fallback (never
 * fake photos), mode badge carried by text + colour.
 *
 * Fixes in this pass:
 *  - hero top section has clear bottom padding before the search panel
 *    (was cramped against the chips row);
 *  - dedicated Price ↑ / Price ↓ sort buttons in the search section
 *    (were present as chips but buried/unlabelled — now explicit buttons
 *    with arrows that toggle asc/desc);
 *  - skeleton cards while loading (was a bare spinner);
 *  - a "Recommended for you" rail (newest published) above the feed;
 *  - covers use the API's absolute coverObjectKey, falling back to the
 *    designed category tile — never a 404 poster.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { getToken, mediaUri, mobileApi, subscribeSession, type MobileListing } from '../lib/api';
import { STRINGS, getLocale, setLocale as persistLocale, type Locale, type MobileStrings } from '../lib/i18n';
import { ListingCardSkeleton, ListingFeedSkeleton } from '../lib/Skeletons';
import { brand, colors, neutral, radius, semantic, spacing } from '../lib/theme';
import {
  IconBed,
  IconBuilding,
  IconCar,
  IconCompass,
  IconHome,
  IconImage,
  IconLand,
  IconSearch,
  IconWrench,
} from '../lib/icons';

type SortKey = 'newest' | 'price_asc' | 'price_desc';

const CATEGORIES = [
  { slug: '', label: 'All', labelSw: 'Yote' },
  { slug: 'stays', label: 'Stays', labelSw: 'Malazi' },
  { slug: 'residential-property', label: 'Property', labelSw: 'Nyumba' },
  { slug: 'land', label: 'Land', labelSw: 'Ardhi' },
  { slug: 'vehicles', label: 'Vehicles', labelSw: 'Magari' },
  { slug: 'equipment', label: 'Equipment', labelSw: 'Vifaa' },
];

const MODE_STYLES: Record<string, { label: string; bg: string; fg: string }> = {
  managed_booking: { label: 'Book online', bg: brand.primary, fg: '#FFFFFF' },
  enquiry_only: { label: 'Enquiry', bg: neutral[100], fg: neutral[700] },
  offer_and_deal: { label: 'Make an offer', bg: brand.lime100, fg: '#075C3B' },
  external_transaction: { label: 'Off-platform deal', bg: neutral[100], fg: neutral[700] },
};

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  stays: <IconBed size={26} color={brand.emerald} />,
  'residential-property': <IconHome size={26} color={brand.emerald} />,
  'commercial-property': <IconBuilding size={26} color={brand.emerald} />,
  land: <IconLand size={26} color={brand.emerald} />,
  vehicles: <IconCar size={26} color={brand.emerald} />,
  equipment: <IconWrench size={26} color={brand.emerald} />,
};

/** Absolute cover URL when the API provides one; otherwise null (fallback tile). */
function coverOf(item: MobileListing): string | null {
  return typeof item.coverObjectKey === 'string' && item.coverObjectKey !== ''
    ? mediaUri(item.coverObjectKey)
    : null;
}

function formatMobilePrice(amountMinor: string, currency: string, priceUnit: string): string {
  const exponent = currency === 'UGX' || currency === 'RWF' ? 0 : 2;
  const value = BigInt(amountMinor);
  const whole = exponent === 0 ? value.toString() : (value / 100n).toString();
  const fraction = exponent === 0 ? '' : `.${(value % 100n).toString().padStart(2, '0')}`;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const unit =
    priceUnit === 'per_night' ? '/night'
    : priceUnit === 'per_day' ? '/day'
    : priceUnit === 'per_month' ? '/month'
    : priceUnit === 'per_week' ? '/week'
    : priceUnit === 'per_hour' ? '/hour'
    : priceUnit === 'per_acre' ? '/acre'
    : '';
  return `${currency} ${grouped}${fraction} ${unit}`.trim();
}

function ListingCard({ item, sw }: { item: MobileListing; sw: boolean }) {
  const offer = item.offers[0];
  const mode = offer ? MODE_STYLES[offer.transactionMode] : undefined;
  const cover = coverOf(item);
  return (
    <Link href={`/listing/${item.slug ?? item.id}`} asChild>
      <Pressable
        style={({ pressed }) => [styles.card, pressed ? styles.cardPressed : null]}
        accessibilityRole="link"
        accessibilityLabel={item.title}
      >
        <View style={styles.cardImageWrap}>
          {cover ? (
            <Image source={{ uri: cover }} style={styles.cardImage} resizeMode="cover" accessibilityLabel={item.title} />
          ) : (
            <View style={[styles.cardImage, styles.cardFallback]}>
              {CATEGORY_ICONS[item.categorySlug] ?? <IconImage size={26} color={brand.emerald} />}
            </View>
          )}
          {mode ? (
            <View style={[styles.badge, { backgroundColor: mode.bg }]}>
              <Text style={[styles.badgeText, { color: mode.fg }]}>{mode.label}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
        <Text style={styles.cardDesc} numberOfLines={2}>{item.description}</Text>
        {offer ? (
          <Text style={styles.price}>{formatMobilePrice(offer.amountMinor, offer.currency, offer.priceUnit)}</Text>
        ) : (
          <Text style={styles.priceOnEnquiry}>{sw ? 'Bei kwa maswali' : 'Price on enquiry'}</Text>
        )}
        <Text style={styles.meta}>{item.categorySlug.replace(/-/g, ' ')}</Text>
      </Pressable>
    </Link>
  );
}

export default function ExploreScreen() {
  const [listings, setListings] = useState<MobileListing[]>([]);
  const [recommended, setRecommended] = useState<MobileListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<SortKey>('newest');
  const [locale, setLocaleState] = useState<Locale>('en');
  // Search tools collapsed by default: the hero + feed get the space,
  // and the search panel opens from the compact search bar.
  const [searchOpen, setSearchOpen] = useState(false);
  const t = STRINGS[locale];
  const sw = locale === 'sw';
  const searching = query.trim() !== '' || category !== '' || sort !== 'newest';

  useEffect(() => {
    void getLocale().then(setLocaleState);
  }, []);

  const load = useCallback(async () => {
    try {
      const [res, recRes] = await Promise.all([
        mobileApi.search({ q: query || undefined, category: category || undefined, sort, limit: 20 }),
        // Recommended rail: newest published across categories (signed-in
        // or not — it is discovery, not personal data). Best-effort.
        mobileApi.search({ sort: 'newest', limit: 6 }).catch(() => null),
      ]);
      setListings(res.items);
      setRecommended(recRes?.items ?? []);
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

  const togglePriceSort = useCallback(
    (direction: 'price_asc' | 'price_desc') => {
      setSort((prev) => (prev === direction ? 'newest' : direction));
    },
    [],
  );

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroKicker}>Mwanza, Tanzania</Text>
            <Text style={styles.heroTitle}>{t.tagline}</Text>
            <Text style={styles.heroSub}>
              {sw ? 'Bei huonyesha kipimo na sarafu yake.' : 'Prices always show their unit and currency.'}
            </Text>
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

        {/* Compact search entry. Tapping opens the full search tools
            (input, categories, sort) below — collapsed by default so the
            feed gets the screen. The query text stays visible here. */}
        <Pressable
          style={({ pressed }) => [styles.searchPill, styles.searchEntry, pressed ? styles.chipPressed : null]}
          onPress={() => setSearchOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: searchOpen }}
          accessibilityLabel={searchOpen ? (sw ? 'Funga utafutaji' : 'Collapse search') : (sw ? 'Fungua utafutaji' : 'Expand search')}
        >
          <IconSearch size={19} color={neutral[500]} />
          <Text style={[styles.searchEntryText, query ? styles.searchEntryTextActive : null]} numberOfLines={1}>
            {query || t.searchPlaceholder}
          </Text>
          <Text style={styles.searchChevron}>{searchOpen ? '▾' : '▸'}</Text>
        </Pressable>
      </View>

      {/* Collapsible search tools — collapsed by default for more feed
          space. Opened from the compact search entry inside the hero. */}
      {searchOpen ? (
        <View>
          <View style={styles.searchPill}>
            <IconSearch size={19} color={neutral[500]} />
            <TextInput
              style={styles.searchInput}
              placeholder={t.searchPlaceholder}
              placeholderTextColor={neutral[500]}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={load}
              returnKeyType="search"
              accessibilityLabel={t.search}
            />
          </View>

          <View style={styles.chips} accessibilityLabel={t.sortLabel}>
            {CATEGORIES.map((c) => {
              const active = category === c.slug;
              const label = sw ? c.labelSw : c.label;
              return (
                <Pressable
                  key={c.slug || 'all'}
                  onPress={() => setCategory(c.slug)}
                  style={({ pressed }) => [styles.chip, active ? styles.chipActive : null, pressed ? styles.chipPressed : null]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={label}
                >
                  <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Price sort buttons (explicit, in the search section) */}
          <View style={styles.sortRow} accessibilityLabel={t.sortLabel}>
            <Pressable
              onPress={() => setSort('newest')}
              style={({ pressed }) => [styles.sortBtn, sort === 'newest' ? styles.sortBtnActive : null, pressed ? styles.chipPressed : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: sort === 'newest' }}
              accessibilityLabel={t.newest}
            >
              <Text style={[styles.sortBtnText, sort === 'newest' ? styles.sortBtnTextActive : null]}>{t.newest}</Text>
            </Pressable>
            <Pressable
              onPress={() => togglePriceSort('price_asc')}
              style={({ pressed }) => [styles.sortBtn, sort === 'price_asc' ? styles.sortBtnActive : null, pressed ? styles.chipPressed : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: sort === 'price_asc' }}
              accessibilityLabel={t.priceUp}
            >
              <Text style={[styles.sortBtnText, sort === 'price_asc' ? styles.sortBtnTextActive : null]}>{t.priceUp}</Text>
            </Pressable>
            <Pressable
              onPress={() => togglePriceSort('price_desc')}
              style={({ pressed }) => [styles.sortBtn, sort === 'price_desc' ? styles.sortBtnActive : null, pressed ? styles.chipPressed : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: sort === 'price_desc' }}
              accessibilityLabel={t.priceDown}
            >
              <Text style={[styles.sortBtnText, sort === 'price_desc' ? styles.sortBtnTextActive : null]}>{t.priceDown}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {loading ? (
        <ListingFeedSkeleton count={3} />
      ) : error ? (
        <View style={styles.empty} accessibilityLiveRegion="assertive">
          <Text style={styles.emptyTitle}>{error}</Text>
          <Pressable style={styles.retry} onPress={load} accessibilityRole="button" accessibilityLabel={t.retry}>
            <Text style={styles.retryText}>{t.retry}</Text>
          </Pressable>
        </View>
      ) : listings.length === 0 ? (
        <View style={styles.empty}>
          <IconCompass size={28} color={brand.primary} />
          <Text style={styles.emptyTitle}>{t.noResults}</Text>
          <Text style={styles.emptySub}>{t.noResultsHint}</Text>
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
          ListHeaderComponent={
            !searching && recommended.length > 0 ? (
              <View style={styles.railWrap}>
                <Text style={styles.railTitle}>{t.recommended}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                  {recommended.map((item) => (
                    <View key={item.id} style={styles.railCard}>
                      <ListingCard item={item} sw={sw} />
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : null
          }
          renderItem={({ item }) => <ListingCard item={item} sw={sw} />}
        />
      )}

      <SignedOutFooter sw={sw} t={t} />
    </View>
  );
}

function SignedOutFooter({ sw, t }: { sw: boolean; t: MobileStrings }) {
  // null = unknown yet. While unknown, render NOTHING (never flash the
  // signed-out links), then subscribe so login/logout removes them in
  // the same tick the session changes — the Sign in / Create account
  // row must never sit on top of the signed-in bottom navigation.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void getToken().then((token) => {
        if (alive) setSignedIn(Boolean(token));
      });
    };
    refresh();
    const unsubscribe = subscribeSession(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  if (signedIn !== false) return null;
  return (
    <View style={styles.footerNav}>
      <Link href="/login" style={styles.footerLink} accessibilityLabel={t.signIn}>{t.signIn}</Link>
      <Link href="/register" style={styles.footerLink} accessibilityLabel={sw ? 'Fungua akaunti' : 'Create account'}>{sw ? 'Fungua akaunti' : 'Create account'}</Link>
      <Link href="/account" style={styles.footerLink} accessibilityLabel={t.mySpace}>{t.mySpace}</Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page, paddingHorizontal: spacing.lg, paddingTop: spacing['2xl'] },
  hero: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopWidth: 3,
    borderTopColor: brand.emerald,
    borderRadius: radius.sm,
    padding: spacing.xl,
    // Requested: generous bottom padding on the top section so the search
    // entry never crowds the hero copy and the block breathes before the
    // feed starts.
    paddingBottom: spacing['3xl'],
    marginBottom: spacing['3xl'],
  },
  searchEntry: { marginTop: spacing['2xl'] },
  searchEntryText: { flex: 1, fontSize: 16, color: neutral[500] },
  searchEntryTextActive: { color: colors.text, fontWeight: '600' },
  searchChevron: { fontSize: 16, color: neutral[500], fontWeight: '700' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  heroKicker: { color: brand.emerald, fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  heroTitle: { color: colors.text, fontSize: 26, lineHeight: 32, fontWeight: '800', marginTop: 4 },
  heroSub: { color: colors.textSecondary, fontSize: 13, marginTop: 6, lineHeight: 18 },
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
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  chipActive: { backgroundColor: neutral[900], borderColor: neutral[900] },
  chipPressed: { opacity: 0.7 },
  chipText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  chipTextActive: { color: '#FFFFFF' },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  sortBtn: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
  },
  sortBtnActive: { backgroundColor: brand.forest, borderColor: brand.forest },
  sortBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  sortBtnTextActive: { color: '#FFFFFF' },
  listContent: { paddingTop: spacing.lg, paddingBottom: spacing.md },
  railWrap: { marginBottom: spacing.lg },
  railTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: spacing.md },
  rail: { gap: spacing.lg, paddingRight: spacing.lg },
  railCard: { width: 260 },
  empty: { alignItems: 'center', padding: spacing['2xl'], gap: spacing.sm },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptySub: { color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  retry: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  card: { marginBottom: spacing['2xl'] },
  cardPressed: { opacity: 0.85 },
  cardImageWrap: { position: 'relative' },
  cardImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: neutral[100] },
  cardFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: brand.limeSoft },
  badge: {
    position: 'absolute',
    left: spacing.md,
    top: spacing.md,
    borderRadius: radius.xs,
    paddingVertical: 4,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  cardTitle: { fontSize: 17, fontWeight: '600', lineHeight: 22, color: colors.text, marginTop: spacing.md },
  cardDesc: { color: colors.textSecondary, marginTop: 4, lineHeight: 20, fontSize: 14 },
  price: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  priceOnEnquiry: { fontSize: 14, fontWeight: '600', color: colors.textMuted, marginTop: spacing.sm },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 4, textTransform: 'capitalize' },
  footerNav: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.md },
  footerLink: { color: brand.primary, fontWeight: '700', fontSize: 16, paddingVertical: 8 },
  _successSoft: { color: semantic.success },
});

// Keep the skeleton import used even when the feed is short.
export { ListingCardSkeleton as _ListingCardSkeletonUnused };
