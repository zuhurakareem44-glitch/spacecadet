'use client';

/**
 * Global header. Desktop: white surface, hairline bottom rule, identity
 * left, underlined category nav centre, restrained utility actions right.
 * Mobile (<lg): a purpose-built compact bar — logo, search access,
 * account/menu control — with a slide-in drawer for categories and
 * account actions (not a compressed desktop header). Every control is
 * min-w-0/shrink-aware; menus clamp to the viewport; locale persists via
 * cookie so SSR matches. Menus close on outside click, Escape, resize,
 * and navigation. The mobile drawer is portaled to <body>: the sticky
 * header creates a stacking context, so in-tree it could never rise
 * above the fixed BottomNav even at a higher z-index.
 */
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { clearSession, getSessionUser, isOpsUser, subscribeSession } from '../lib/session';
import type { Locale } from '../lib/i18n';
import { LogoMark, Wordmark, IconUser, IconPlus, IconMenu, IconSearch, IconX, IconArrowRight } from './icons';

export interface CategoryNavItem {
  slug: string;
  label: string;
}

const FALLBACK_CATEGORIES: CategoryNavItem[] = [
  { slug: 'stays', label: 'Stays' },
  { slug: 'residential-property', label: 'Homes' },
  { slug: 'commercial-property', label: 'Commercial' },
  { slug: 'land', label: 'Land' },
  { slug: 'vehicles', label: 'Vehicles' },
  { slug: 'equipment', label: 'Equipment' },
];

/**
 * Header reads the ?category search param for active states via
 * useSearchParams, which requires a Suspense boundary in the root layout.
 * The fallback renders the same bar without active underlines, so there
 * is no layout shift or hydration mismatch.
 */
export function Header(props: {
  locale: Locale;
  labels: { signIn: string; signOut: string; mySpace: string; operations: string; sell: string };
  categories?: CategoryNavItem[];
}) {
  return (
    <Suspense fallback={<HeaderFallback {...props} />}>
      <HeaderInner {...props} />
    </Suspense>
  );
}

function HeaderFallback({
  locale,
  labels,
  categories = FALLBACK_CATEGORIES,
}: {
  locale: Locale;
  labels: { signIn: string; signOut: string; mySpace: string; operations: string; sell: string };
  categories?: CategoryNavItem[];
}) {
  const sw = locale === 'sw';
  return (
    <header className="sticky top-0 z-[var(--sc-z-header)] border-b border-sc-neutral-200 bg-white">
      <div className="mx-auto hidden max-w-[1440px] items-stretch gap-3 px-6 py-3 lg:flex lg:px-10">
        <span className="inline-flex items-center gap-2">
          <LogoMark size={34} />
          <span className="font-display text-xl font-bold tracking-tight text-sc-neutral-900">
            Space<span className="sc-gradient-text">Cadet</span>
          </span>
        </span>
        <nav aria-label={sw ? 'Kategoria' : 'Categories'} className="mx-auto hidden min-w-0 flex-1 items-center justify-center gap-1 self-stretch px-2 lg:flex">
          {categories.map((c) => (
            <span key={c.slug} className="whitespace-nowrap px-3 py-2 text-sm font-medium text-sc-neutral-600 xl:px-3.5">
              {c.label}
            </span>
          ))}
        </nav>
        <span className="inline-flex !min-h-11 items-center bg-sc-brand-primary px-5 text-sm font-semibold text-white">
          {labels.signIn}
        </span>
      </div>
      <div className="flex items-center gap-2 px-4 py-3 lg:hidden">
        <span className="inline-flex items-center gap-2">
          <LogoMark size={32} />
          <span className="sr-only font-display text-lg font-bold tracking-tight text-sc-neutral-900">
            Space<span className="sc-gradient-text">Cadet</span>
          </span>
        </span>
      </div>
    </header>
  );
}

function HeaderInner({
  locale,
  labels,
  categories = FALLBACK_CATEGORIES,
}: {
  locale: Locale;
  labels: { signIn: string; signOut: string; mySpace: string; operations: string; sell: string };
  categories?: CategoryNavItem[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Session user via the shared session store: SSR snapshot is null
  // (signed-out) so server and first client render agree; after hydration
  // the client snapshot reads sessionStorage, and EVERY sign-in/sign-out
  // broadcasts immediately — no stale header after signing out.
  const effectiveUser = useSyncExternalStore(subscribeSession, getSessionUser, () => null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  function setLocale(next: Locale) {
    document.cookie = `sc-locale=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }

  function signOut() {
    clearSession(); // broadcasts to Header + BottomNav instantly
    setMenuOpen(false);
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
    router.push('/');
    router.refresh();
  }

  const isActive = (slug: string) => {
    if (pathname !== '/listings' && !pathname.startsWith('/listings/')) return false;
    return searchParams.get('category') === slug;
  };

  /* Close menus on outside interaction, Escape, or resize. */
  useEffect(() => {
    if (!menuOpen && !drawerOpen) return;
    function onDoc(e: MouseEvent) {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (drawerOpen && drawerRef.current && !drawerRef.current.contains(e.target as Node)) setDrawerOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    function onResize() {
      setMenuOpen(false);
      setDrawerOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen, drawerOpen]);

  /* Lock body scroll while the drawer is open; focus the close button. */
  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen]);

  /* Close everything whenever the route changes (render-time adjustment,
     which React recommends over an effect for derived resets). */
  const [lastPathname, setLastPathname] = useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setMenuOpen(false);
    setDrawerOpen(false);
  }

  const sw = locale === 'sw';
  const sellerDashboard = sw ? 'Dashibodi ya muuzaji' : 'Seller dashboard';

  const accountLinks = effectiveUser
    ? [
        { href: '/space', label: labels.mySpace },
        { href: '/settings', label: sw ? 'Mipangilio' : 'Settings' },
        { href: '/seller', label: sellerDashboard },
        ...(isOpsUser(effectiveUser) ? [{ href: '/ops', label: labels.operations }] : []),
      ]
    : [];

  return (
    <header className="sticky top-0 z-[var(--sc-z-header)] border-b border-sc-neutral-200 bg-white">
      {/* ── Desktop bar ─────────────────────────────────────────────── */}
      {/* items-stretch + self-stretch nav: each link fills the bar height,
          so the active underline can pin to bottom-0 on the header's
          bottom border line instead of a fragile -13px magic number. */}
      <div className="mx-auto hidden max-w-[1440px] items-stretch gap-3 px-6 py-3 lg:flex lg:px-10">
        <Link
          href="/"
          className="min-w-0 shrink self-center focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
          aria-label="SpaceCadet home"
        >
          <Wordmark />
        </Link>

        <nav
          aria-label={sw ? 'Kategoria' : 'Categories'}
          className="mx-auto hidden min-w-0 flex-1 items-stretch justify-center gap-1 self-stretch px-2 lg:flex"
        >
          {categories.map((c) => {
            const active = isActive(c.slug);
            return (
              <Link
                key={c.slug}
                href={`/listings?category=${c.slug}`}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald xl:px-3.5 ${
                  active
                    ? 'text-sc-neutral-900 after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-sc-brand-emerald'
                    : 'text-sc-neutral-600 hover:text-sc-neutral-900'
                }`}
              >
                {c.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">
          <div role="group" aria-label={sw ? 'Lugha' : 'Language'} className="sc-segment !p-1">
            <button type="button" aria-pressed={locale === 'en'} onClick={() => setLocale('en')} className="min-h-8 min-w-9 px-2 text-xs font-bold">
              EN
            </button>
            <button type="button" aria-pressed={locale === 'sw'} onClick={() => setLocale('sw')} className="min-h-8 min-w-9 px-2 text-xs font-bold">
              SW
            </button>
          </div>

          <Link
            href="/sell"
            className="hidden items-center gap-1.5 border border-sc-neutral-300 bg-white px-3.5 py-2 text-sm font-semibold text-sc-neutral-800 transition-colors hover:border-sc-neutral-400 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald xl:inline-flex"
          >
            <IconPlus size={16} aria-hidden="true" />
            <span className="hidden xl:inline">{labels.sell}</span>
            <span className="xl:hidden">{sw ? 'Uza' : 'Sell'}</span>
          </Link>

          {effectiveUser ? (
            <div className="relative min-w-0" ref={menuRef}>
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls="account-menu"
                className="inline-flex max-w-[11rem] items-center gap-2 border border-sc-neutral-300 bg-white py-1.5 pl-1.5 pr-3 text-sm font-semibold text-sc-neutral-800 transition-colors hover:border-sc-neutral-400 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center bg-sc-brand-lime-50 text-sc-brand-forest"
                  aria-hidden="true"
                >
                  <IconUser size={17} />
                </span>
                <span className="truncate">{effectiveUser.displayName.split(' ')[0]}</span>
              </button>
              {menuOpen ? (
                <div
                  id="account-menu"
                  role="menu"
                  aria-label={sw ? 'Akaunti yako' : 'Your account'}
                  className="sc-card sc-menu-in absolute right-0 top-full z-[var(--sc-z-menu)] mt-2 w-56 max-w-[calc(100vw-1.5rem)] p-2 shadow-sc-overlay"
                >
                  <p className="px-3 py-2 text-xs leading-snug text-sc-neutral-500">
                    {effectiveUser.displayName}
                    <br />
                    <span className="break-all">{effectiveUser.email}</span>
                  </p>
                  {accountLinks.map((l) => (
                    <Link
                      key={l.href}
                      href={l.href}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                    >
                      {l.label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={signOut}
                    className="block w-full px-3 py-2.5 text-left text-sm font-medium text-sc-danger hover:bg-sc-danger-soft focus-visible:outline-2 focus-visible:outline-sc-danger"
                  >
                    {labels.signOut}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <Link href="/login" className="sc-btn-primary !min-h-10 shrink-0 px-4 text-sm lg:!min-h-11 lg:px-5">
              {labels.signIn}
            </Link>
          )}
        </div>
      </div>

      {/* ── Mobile bar (<lg): logo only · search · menu ─────────────── */}
      <div className="flex items-center gap-2 px-4 py-3 lg:hidden">
        <Link
          href="/"
          className="min-w-0 shrink rounded-sc-sm focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
          aria-label="SpaceCadet home"
        >
          <span className="inline-flex items-center gap-2">
            <LogoMark size={34} />
            <span className="sr-only font-display text-lg font-bold tracking-tight text-sc-neutral-900">
              Space<span className="sc-gradient-text">Cadet</span>
            </span>
          </span>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Link
            href="/listings"
            aria-label={labels.signIn ? (sw ? 'Tafuta' : 'Search') : 'Search'}
            className="inline-flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-white text-sc-neutral-800 transition-colors hover:border-sc-neutral-300 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
          >
            <IconSearch size={20} aria-hidden="true" />
          </Link>
          {effectiveUser ? (
            <button
              type="button"
              ref={drawerButtonRef}
              onClick={() => setDrawerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
              aria-label={sw ? 'Fungua menyu' : 'Open menu'}
              className="inline-flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-white text-sc-neutral-800 transition-colors hover:border-sc-neutral-300 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
            >
              <IconMenu size={20} aria-hidden="true" />
            </button>
          ) : (
            <>
              <Link href="/login" className="sc-btn-primary !min-h-11 shrink-0 px-4 text-sm">
                {labels.signIn}
              </Link>
              <button
                type="button"
                ref={drawerButtonRef}
                onClick={() => setDrawerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                aria-label={sw ? 'Fungua menyu' : 'Open menu'}
                className="inline-flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-white text-sc-neutral-800 transition-colors hover:border-sc-neutral-300 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              >
                <IconMenu size={20} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Mobile category strip ───────────────────────────────────── */}
      <nav
        aria-label={sw ? 'Kategoria' : 'Categories'}
        className="sc-no-scrollbar flex gap-1 overflow-x-auto border-t border-sc-neutral-100 px-3 py-2 lg:hidden"
      >
        {categories.map((c) => {
          const active = isActive(c.slug);
          return (
            <Link
              key={c.slug}
              href={`/listings?category=${c.slug}`}
              aria-current={active ? 'page' : undefined}
              className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                active
                  ? 'border-sc-neutral-900 bg-sc-neutral-900 text-white'
                  : 'border-sc-neutral-200 bg-white text-sc-neutral-700 hover:border-sc-neutral-300'
              }`}
            >
              {c.label}
            </Link>
          );
        })}
      </nav>

      {/* ── Mobile drawer ───────────────────────────────────────────── */}
      {/* Portaled to <body>: this sticky header creates a stacking context,
          so an in-tree drawer would stay trapped beneath the fixed
          BottomNav whatever its z-index. At body level the drawer token
          (--sc-z-drawer) wins. drawerRef follows the DOM node through the
          portal, so the outside-click check in the effect above still works. */}
      {drawerOpen && typeof document !== 'undefined'
        ? createPortal(
        <div className="fixed inset-0 z-[var(--sc-z-drawer)] lg:hidden" role="dialog" aria-modal="true" aria-label={sw ? 'Menyu' : 'Menu'}>
          <div
            className="sc-fade-in absolute inset-0 bg-sc-neutral-900/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={drawerRef}
            className="sc-drawer-in absolute right-0 top-0 flex h-full w-[min(20rem,88vw)] flex-col border-l border-sc-neutral-200 bg-white shadow-sc-overlay"
          >
            <div className="flex items-center justify-between border-b border-sc-neutral-200 px-5 py-4">
              <span className="inline-flex items-center gap-2">
                <LogoMark size={28} />
                <span className="font-display text-base font-bold tracking-tight text-sc-neutral-900">
                  Space<span className="sc-gradient-text">Cadet</span>
                </span>
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={sw ? 'Funga menyu' : 'Close menu'}
                  className="inline-flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-white text-sc-neutral-800 transition-colors hover:border-sc-neutral-300 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              >
                <IconX size={20} aria-hidden="true" />
              </button>
            </div>

            <nav aria-label={sw ? 'Urambazaji' : 'Navigation'} className="flex-1 overflow-y-auto px-3 py-3">
              <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sc-neutral-500">
                {sw ? 'Gundua' : 'Discover'}
              </p>
              <ul>
                {categories.map((c) => {
                  const active = isActive(c.slug);
                  return (
                    <li key={c.slug}>
                      <Link
                        href={`/listings?category=${c.slug}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setDrawerOpen(false)}
                        className={`flex items-center justify-between px-2 py-3 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                          active ? 'text-sc-brand-forest' : 'text-sc-neutral-800'
                        }`}
                      >
                        {c.label}
                        <IconArrowRight size={16} className="text-sc-neutral-400" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <p className="mt-5 px-2 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sc-neutral-500">
                {sw ? 'Akaunti' : 'Account'}
              </p>
              {effectiveUser ? (
                <>
                  <p className="px-2 py-1 text-sm text-sc-neutral-600">
                    {effectiveUser.displayName}
                    <br />
                    <span className="break-all text-xs text-sc-neutral-500">{effectiveUser.email}</span>
                  </p>
                  <ul>
                    {accountLinks.map((l) => (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          onClick={() => setDrawerOpen(false)}
                          className="flex items-center justify-between px-2 py-3 text-[15px] font-semibold text-sc-neutral-800 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                        >
                          {l.label}
                          <IconArrowRight size={16} className="text-sc-neutral-400" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={signOut}
                    className="mt-2 w-full px-2 py-3 text-left text-[15px] font-semibold text-sc-danger focus-visible:outline-2 focus-visible:outline-sc-danger"
                  >
                    {labels.signOut}
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setDrawerOpen(false)}
                  className="sc-btn-primary mt-2 w-full"
                >
                  {labels.signIn}
                </Link>
              )}
            </nav>

            <div className="border-t border-sc-neutral-200 px-5 py-4">
              <div role="group" aria-label={sw ? 'Lugha' : 'Language'} className="sc-segment !p-1">
                <button type="button" aria-pressed={locale === 'en'} onClick={() => setLocale('en')} className="min-h-9 min-w-11 px-2.5 text-sm font-bold">
                  EN
                </button>
                <button type="button" aria-pressed={locale === 'sw'} onClick={() => setLocale('sw')} className="min-h-9 min-w-11 px-2.5 text-sm font-bold">
                  SW
                </button>
              </div>
              <Link
                href="/sell"
                onClick={() => setDrawerOpen(false)}
                className="mt-3 flex items-center gap-2 text-sm font-semibold text-sc-brand-forest focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              >
                <IconPlus size={16} aria-hidden="true" />
                {labels.sell}
              </Link>
            </div>
          </div>
        </div>,
        document.body,
      )
        : null}
    </header>
  );
}
