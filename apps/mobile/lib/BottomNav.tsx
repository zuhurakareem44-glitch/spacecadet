/**
 * Bottom navigation (mobile). Rendered ONLY when a session exists —
 * logged-out visitors never see it. Hidden on login/register/onboarding.
 *
 * FIXED (was: Saved/Activity/Profile all pushed '/account', so every tab
 * "opened the settings page"): each tab now lands on its OWN route —
 *   Explore  → /            (public feed)
 *   Saved    → /saved       (saved listings, with unsave)
 *   Activity → /activity    (bookings w/ cancel + recent views)
 *   Messages → /messages    (NEW — the APK had no messaging at all,
 *                            with a live unread badge)
 *   Profile  → /account     (profile, parties, sign-out)
 * The dead-end `go()` special-case is gone; active state is derived from
 * the real pathname so exactly one tab reads selected.
 */
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getToken, mobileApi, subscribeSession } from './api';
import { STRINGS, getLocale, type Locale } from './i18n';
import { brand, colors, neutral, spacing } from './theme';
import { IconCalendar, IconCompass, IconHeart, IconMessage, IconUser } from './icons';
import type { ComponentType } from 'react';

interface IconComponent {
  (props: { size?: number; color?: string; strokeWidth?: number }): React.ReactElement;
}

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [signedIn, setSignedIn] = useState(false);
  const [locale, setLocale] = useState<Locale>('en');
  const [unread, setUnread] = useState(0);
  const t = STRINGS[locale];

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void getToken().then((token) => {
        if (alive) setSignedIn(Boolean(token));
      });
    };
    refresh();
    void getLocale().then((l) => {
      if (alive) setLocale(l);
    });
    // React in the same tick as login/logout (saveSession/clearSession
    // emit) — route-change-only checks raced the navigation and could
    // leave the tab bar and signed-out footer visible together.
    const unsubscribe = subscribeSession(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [pathname]);

  // Live unread badge: refresh on every route change (cheap, authed only).
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void mobileApi
      .conversationUnreadCount()
      .then((res) => {
        if (alive) setUnread(res.count ?? 0);
      })
      .catch(() => {
        if (alive) setUnread(0);
      });
    return () => {
      alive = false;
    };
  }, [pathname, signedIn]);

  const hidden =
    !signedIn ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/register' ||
    pathname.startsWith('/register/') ||
    pathname === '/onboarding' ||
    pathname.startsWith('/onboarding/');
  if (hidden) return null;

  const items: Array<{
    key: string;
    href: string;
    label: string;
    Icon: IconComponent;
    active: boolean;
    badge?: number;
  }> = [
    { key: 'explore', href: '/', label: t.explore, Icon: IconCompass as IconComponent, active: pathname === '/' },
    { key: 'saved', href: '/saved', label: t.savedTab, Icon: IconHeart as IconComponent, active: pathname === '/saved' || pathname.startsWith('/saved/') },
    { key: 'messages', href: '/messages', label: t.messages, Icon: IconMessage as IconComponent, active: pathname === '/messages' || pathname.startsWith('/messages/'), badge: unread },
    { key: 'activity', href: '/activity', label: t.activity, Icon: IconCalendar as IconComponent, active: pathname === '/activity' || pathname.startsWith('/activity/') },
    { key: 'profile', href: '/account', label: t.profileTab, Icon: IconUser as IconComponent, active: pathname === '/account' || pathname.startsWith('/account/') },
  ];

  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}
      accessibilityRole="tablist"
      accessibilityLabel="Primary"
    >
      <View style={styles.limeRule} pointerEvents="none" />
      {items.map((item) => {
        const Icon = item.Icon;
        const badge = item.badge ?? 0;
        return (
          <Pressable
            key={item.key}
            onPress={() => router.replace(item.href as never)}
            style={({ pressed }) => [styles.item, pressed ? styles.itemPressed : null]}
            accessibilityRole="tab"
            accessibilityState={{ selected: item.active }}
            accessibilityLabel={badge > 0 ? `${item.label}, ${badge} unread` : item.label}
          >
            <View style={styles.iconWrap}>
              <Icon size={22} color={item.active ? brand.forest : neutral[500]} />
              {badge > 0 ? (
                <View style={styles.badge} accessibilityElementsHidden>
                  <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
                </View>
              ) : null}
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
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: brand.forest,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '600', color: neutral[500] },
  labelActive: { color: brand.forest, fontWeight: '700' },
  activeDot: { width: 24, height: 3, borderRadius: 2, backgroundColor: brand.lime, marginTop: 2 },
  activeSpacer: { width: 24, height: 3, marginTop: 2 },
});

// Re-exported typing shim so TS accepts mixed icon signatures above.
export type { ComponentType as _BottomNavComponentType };
