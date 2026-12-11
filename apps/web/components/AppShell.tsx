'use client';

/**
 * App shell chrome decision. Focused-flow routes (login and future
 * register / recovery / verification surfaces) render WITHOUT the
 * marketplace header, footer, or bottom navigation — a dedicated minimal
 * auth layout instead. Every other route gets the full market shell.
 */
import { Suspense, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { Header, type CategoryNavItem } from './Header';
import { Footer } from './Footer';
import { BottomNav } from './BottomNav';
import { ScrollTop } from './ScrollTop';
import type { Locale } from '../lib/i18n';
import { getToken, subscribeSession } from '../lib/session';

/** Signed-in read for the BottomNav clearance spacer (client snapshot). */
function readSignedIn(): boolean {
  return Boolean(getToken());
}

const FOCUSED_PREFIXES = ['/login', '/register', '/signup', '/forgot-password', '/reset-password', '/verify', '/verify-email', '/auth'];

export function isFocusedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return FOCUSED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

export function AppShell({
  locale,
  categories,
  labels,
  children,
}: {
  locale: Locale;
  categories: CategoryNavItem[];
  labels: { signIn: string; signOut: string; mySpace: string; operations: string; sell: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const focused = isFocusedPath(pathname);
  // BottomNav is fixed and signed-in only — the clearance spacer below it
  // must match that condition exactly, or signed-out mobile users get a
  // strip of dead space under the footer. SSR snapshot is signed-out.
  const signedIn = useSyncExternalStore(subscribeSession, readSignedIn, () => false);

  if (focused) {
    return (
      <>
        <Suspense fallback={null}>
          <ScrollTop />
        </Suspense>
        <main id="main" className="sc-page-in mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10" tabIndex={-1}>
          {children}
        </main>
      </>
    );
  }

  return (
    <>
      <Suspense fallback={null}>
        <ScrollTop />
      </Suspense>
      <Header locale={locale} categories={categories} labels={labels} />
      <main id="main" className="sc-page-in mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10" tabIndex={-1}>
        {children}
      </main>
      <Footer locale={locale} />
      {/* Reserve the BottomNav's height ONLY while signed in (it doesn't
          render for signed-out visitors) — 64px bar + safe-area inset. */}
      {signedIn ? (
        <div aria-hidden="true" className="h-[calc(64px+env(safe-area-inset-bottom))] md:hidden" />
      ) : null}
      <BottomNav locale={locale} />
    </>
  );
}
