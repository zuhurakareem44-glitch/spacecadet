'use client';

/**
 * Authenticated mobile bottom navigation — rendered ONLY for signed-in
 * users (logged-out visitors keep the compact header + drawer). Hidden on
 * focused auth flows. Explore · Saved · Activity · Profile, with a lime
 * active indicator and safe-area padding.
 *
 * Signed-in state comes straight from the shared session store, so
 * signing out (from the header, the settings page, or anywhere else)
 * removes this nav IMMEDIATELY — previously it only re-read the token on
 * pathname change, so signing out while already on `/` left a stale nav
 * until a manual refresh.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconCompass, IconHeart, IconCalendar, IconUser } from './icons';
import { getToken, subscribeSession } from '../lib/session';
import { useSyncExternalStore } from 'react';

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/verify'];

function readSignedIn(): boolean {
  return Boolean(getToken());
}

export function BottomNav({ locale }: { locale: 'en' | 'sw' }) {
  const pathname = usePathname();
  // Server snapshot is signed-out (SSR HTML must not show auth-only chrome);
  // the client snapshot tracks the session store and re-renders the moment
  // the session changes anywhere in the app.
  const signedIn = useSyncExternalStore(subscribeSession, readSignedIn, () => false);

  const sw = locale === 'sw';
  const onAuthSurface = AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  if (!signedIn || onAuthSurface) return null;

  const onSpace = pathname === '/space';
  const onSettings = pathname.startsWith('/settings');
  const items = [
    {
      href: '/',
      label: sw ? 'Gundua' : 'Explore',
      icon: <IconCompass size={22} />,
      active: pathname === '/',
    },
    {
      href: '/space#saved',
      label: sw ? 'Iliyohifadhiwa' : 'Saved',
      icon: <IconHeart size={22} />,
      active: false, // section anchor on /space — highlighted via Activity below
    },
    {
      href: '/space',
      label: sw ? 'Shughuli' : 'Activity',
      icon: <IconCalendar size={22} />,
      active: onSpace,
    },
    {
      href: '/settings',
      label: sw ? 'Wasifu' : 'Profile',
      icon: <IconUser size={22} />,
      active: onSettings,
    },
  ];

  return (
    <nav
      aria-label={sw ? 'Urambazaji mkuu' : 'Primary'}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-sc-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sc-brand-lime/80 to-transparent" aria-hidden="true" />
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {items.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                item.active ? 'text-sc-brand-forest' : 'text-sc-neutral-500 hover:text-sc-neutral-900'
              }`}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span className="leading-tight">{item.label}</span>
              {item.active ? (
                <span className="absolute bottom-1 h-1 w-6 rounded-full bg-sc-brand-lime" aria-hidden="true" />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
