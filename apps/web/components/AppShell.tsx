'use client';

/**
 * App shell chrome decision. Focused-flow routes (login and future
 * register / recovery / verification surfaces) render WITHOUT the
 * marketplace header, footer, or bottom navigation — a dedicated minimal
 * auth layout instead. Every other route gets the full market shell.
 */
import { Suspense } from 'react';
import { usePathname } from 'next/navigation';
import { Header, type CategoryNavItem } from './Header';
import { Footer } from './Footer';
import { BottomNav } from './BottomNav';
import { ScrollTop } from './ScrollTop';
import type { Locale } from '../lib/i18n';

const FOCUSED_PREFIXES = ['/login', '/register', '/signup', '/forgot-password', '/reset-password', '/verify', '/auth'];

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
      <BottomNav locale={locale} />
    </>
  );
}
