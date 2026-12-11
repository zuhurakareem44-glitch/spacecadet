'use client';

/**
 * Authenticated mobile bottom navigation — rendered ONLY for signed-in
 * users (logged-out visitors keep the compact header + drawer). Hidden on
 * focused auth flows. Explore · Saved · Messages · Activity · Profile,
 * with a lime active indicator, a live unread-messages badge, and
 * safe-area padding.
 *
 * Stacking: this nav sits at --sc-z-nav (40). The header right-menu
 * drawer portals to <body> at --sc-z-drawer (70), so menus always paint
 * ABOVE this bar on mobile — previously the drawer lived inside the
 * sticky header's stacking context and could slide under it.
 *
 * Signed-in state comes straight from the shared session store, so
 * signing out (from the header, the settings page, or anywhere else)
 * removes this nav IMMEDIATELY — previously it only re-read the token on
 * pathname change, so signing out while already on `/` left a stale nav
 * until a manual refresh.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconCalendar, IconCompass, IconHeart, IconInbox, IconUser } from './icons';
import { api } from '../lib/api';
import { getToken, subscribeSession } from '../lib/session';
import { useEffect, useState, useSyncExternalStore } from 'react';

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/verify', '/verify-email'];

function readSignedIn(): boolean {
  return Boolean(getToken());
}

export function BottomNav({ locale }: { locale: 'en' | 'sw' }) {
  const pathname = usePathname();
  // Server snapshot is signed-out (SSR HTML must not show auth-only chrome);
  // the client snapshot tracks the session store and re-renders the moment
  // the session changes anywhere in the app.
  const signedIn = useSyncExternalStore(subscribeSession, readSignedIn, () => false);
  const [unread, setUnread] = useState(0);

  // Live unread badge: refresh on mount, every 30s while visible, and on
  // every navigation (leaving a thread marks messages read server-side).
  useEffect(() => {
    if (!signedIn) return; // nav renders null signed-out; badge derives below
    let cancelled = false;
    const refresh = async () => {
      const token = getToken();
      if (!token) return;
      try {
        const res = await api.conversationUnreadCount(token);
        if (!cancelled) setUnread(res.count);
      } catch {
        /* badge is best-effort; keep last known value */
      }
    };
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [signedIn, pathname]);

  const sw = locale === 'sw';
  const onAuthSurface = AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  if (!signedIn || onAuthSurface) return null;

  const onSpace = pathname === '/space';
  const onSettings = pathname.startsWith('/settings');
  const onMessages = pathname.startsWith('/messages');
  const items = [
    {
      href: '/',
      label: sw ? 'Gundua' : 'Explore',
      icon: <IconCompass size={22} />,
      active: pathname === '/',
      badge: 0,
    },
    {
      href: '/space#saved',
      label: sw ? 'Iliyohifadhiwa' : 'Saved',
      icon: <IconHeart size={22} />,
      active: false, // section anchor on /space — highlighted via Activity below
      badge: 0,
    },
    {
      href: '/messages',
      label: sw ? 'Ujumbe' : 'Messages',
      icon: <IconInbox size={22} />,
      active: onMessages,
      badge: signedIn ? unread : 0,
    },
    {
      href: '/space',
      label: sw ? 'Shughuli' : 'Activity',
      icon: <IconCalendar size={22} />,
      active: onSpace,
      badge: 0,
    },
    {
      href: '/settings',
      label: sw ? 'Wasifu' : 'Profile',
      icon: <IconUser size={22} />,
      active: onSettings,
      badge: 0,
    },
  ];

  return (
    <nav
      aria-label={sw ? 'Urambazaji mkuu' : 'Primary'}
      className="fixed inset-x-0 bottom-0 z-[var(--sc-z-nav)] border-t border-sc-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sc-brand-lime/80 to-transparent" aria-hidden="true" />
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              aria-label={item.badge > 0 ? `${item.label} (${item.badge})` : undefined}
              className={`relative flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                item.active ? 'text-sc-brand-forest' : 'text-sc-neutral-500 hover:text-sc-neutral-900'
              }`}
            >
              <span className="relative" aria-hidden="true">
                {item.icon}
                {item.badge > 0 ? (
                  <span className="tnum absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-[2px] bg-sc-brand-forest px-1 text-[10px] font-bold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="leading-tight">{item.label}</span>
              {item.active ? (
                <span className="absolute bottom-1 h-1 w-6 rounded-[2px] bg-sc-brand-lime" aria-hidden="true" />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
