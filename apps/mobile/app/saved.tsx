/**
 * Saved listings tab — its OWN route (was: the Saved tab pushed /account,
 * the profile/settings page, which is exactly the reported bug).
 * Pull-to-refresh, tap a card to open the listing, heart to unsave.
 */
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { getToken, mediaUri, mobileApi, type MobileListing } from '../lib/api';
import { getLocale, STRINGS, type Locale } from '../lib/i18n';
import { ListingFeedSkeleton } from '../lib/Skeletons';
import { brand, colors, neutral, spacing } from '../lib/theme';
import { IconAlert, IconHeartFilled, IconImage } from '../lib/icons';

export default function SavedScreen() {
  const router = useRouter();
  const [saved, setSaved] = useState<MobileListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      const rows = await mobileApi.mySaved();
      setSaved(rows);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load saved listings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function unsave(item: MobileListing) {
    setSaved((prev) => prev.filter((s) => s.id !== item.id));
    try {
      await mobileApi.unsaveListing(item.id);
    } catch (err) {
      setSaved((prev) => [item, ...prev.filter((s) => s.id !== item.id)]);
      setError(err instanceof Error ? err.message : 'Could not remove from saved');
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ListingFeedSkeleton count={3} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{t.savedListings}</Text>
      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="assertive">
          <IconAlert size={17} color={colors.primary} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
      {saved.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t.noSaved}</Text>
          <Link href="/" asChild>
            <Pressable style={styles.browse} accessibilityRole="link" accessibilityLabel={t.explore}>
              <Text style={styles.browseText}>{sw ? 'Vinjari matangazo' : 'Browse listings'}</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <FlatList
          data={saved}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
          renderItem={({ item }) => {
            const cover = mediaUri(item.coverObjectKey ?? null);
            return (
              <View style={styles.card}>
                <Link href={`/listing/${item.slug ?? item.id}`} asChild>
                  <Pressable accessibilityRole="link" accessibilityLabel={item.title}>
                    {cover ? (
                      <Image source={{ uri: cover }} style={styles.cover} resizeMode="cover" accessibilityLabel={item.title} />
                    ) : (
                      <View style={[styles.cover, styles.coverFallback]}>
                        <IconImage size={26} color={brand.emerald} />
                      </View>
                    )}
                    <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
                    <Text style={styles.meta}>{item.categorySlug.replace(/-/g, ' ')}</Text>
                  </Pressable>
                </Link>
                <Pressable
                  style={styles.remove}
                  onPress={() => void unsave(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`${sw ? 'Ondoa' : 'Remove'} ${item.title}`}
                >
                  <IconHeartFilled size={18} />
                  <Text style={styles.removeText}>{sw ? 'Ondoa' : 'Remove'}</Text>
                </Pressable>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page, padding: spacing.lg, paddingTop: spacing['2xl'] },
  heading: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: spacing.lg },
  empty: { alignItems: 'center', padding: spacing['2xl'], gap: spacing.md },
  emptyTitle: { fontSize: 16, color: colors.textSecondary, textAlign: 'center', lineHeight: 22 },
  browse: {
    backgroundColor: colors.primary,
    borderRadius: 4,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  browseText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  cover: { width: '100%', aspectRatio: 4 / 3, borderRadius: 4, backgroundColor: neutral[100] },
  coverFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: brand.limeSoft },
  title: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: spacing.md },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 4, textTransform: 'capitalize' },
  remove: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
  },
  removeText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: '#FDEEEE',
    borderRadius: 6,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  errorText: { flex: 1, color: '#C43D3D', fontWeight: '600', lineHeight: 20 },
});
