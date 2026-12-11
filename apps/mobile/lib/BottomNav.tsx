/**
 * Authenticated bottom navigation (mobile). Rendered ONLY when a session
 * exists — logged-out visitors never see it. Hidden on the login screen.
 * Explore · Saved · Activity · Profile with a lime active indicator,
 * safe-area padding, and live active-route detection.
 */
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getToken } from './api';
import { STRINGS, getLocale, type Locale } from './i18n';
import { brand, colors, neutral, spacing } from './theme';
import { IconCalendar, IconCompass, IconHeart, IconUser } from './icons';

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [signedIn, setSignedIn] = useState(false);
  const [locale, setLocale] = useState<Locale>('en');
  const t = STRINGS[locale];

  useEffect(() => {
    let alive = true;
    void getToken().then((token) => {
      if (alive) setSignedIn(Boolean(token));
    });
    void getLocale().then((l) => {
      if (alive) setLocale(l);
    });
    return () => {
      alive = false;
    };
  }, [pathname]);

  const hidden = !signedIn || pathname === '/login' || pathname.startsWith('/login/');
  if (hidden) return null;

  const items = [
    { key: 'explore', href: '/', label: t.explore, icon: IconCompass, active: pathname === '/' },
    { key: 'saved', href: '/account', label: t.savedListings, icon: IconHeart, active: pathname === '/account' },
    { key: 'activity', href: '/account', label: t.activity, icon: IconCalendar, active: pathname === '/account' },
    { key: 'profile', href: '/account', label: t.mySpace, icon: IconUser, active: pathname === '/account' },
  ];

  function go(href: string, key: string) {
    if (key === 'saved') {
      // Saved lives on the account screen today; land there.
      router.push('/account');
      return;
    }
    router.push(href as never);
  }

  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}
      accessibilityRole="tablist"
      accessibilityLabel="Primary"
    >
      <View style={styles.limeRule} pointerEvents="none" />
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Pressable
            key={item.key}
            onPress={() => go(item.href, item.key)}
            style={({ pressed }) => [styles.item, pressed ? styles.itemPressed : null]}
            accessibilityRole="tab"
            accessibilityState={{ selected: item.active }}
            accessibilityLabel={item.label}
          >
            <View style={styles.iconWrap}>
              <Icon size={22} color={item.active ? brand.forest : neutral[500]} />
            </View>
            <Text style={[styles.label, item.active ? styles.labelActive : null]} numberOfLines={1}>
              {item.label}
            </Text>
            {item.active ? <View style={styles.activeDot} /> : <View style={styles.activeSpacer} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  limeRule: {
    position: 'absolute',
    top: -1,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: brand.lime,
    opacity: 0.85,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, paddingVertical: spacing.xs, gap: 2 },
  itemPressed: { opacity: 0.7 },
  iconWrap: { alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, fontWeight: '600', color: neutral[500] },
  labelActive: { color: brand.forest, fontWeight: '700' },
  activeDot: { width: 24, height: 3, borderRadius: 2, backgroundColor: brand.lime, marginTop: 2 },
  activeSpacer: { width: 24, height: 3, marginTop: 2 },
});
