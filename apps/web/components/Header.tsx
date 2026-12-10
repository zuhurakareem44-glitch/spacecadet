'use client';

/** Site header (Directive §3.1/§10): brand, category nav, language toggle,
 *  sell CTA, auth state. Locale persists via cookie so SSR matches. */
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clearSession, getSessionUser, isOpsUser, type SessionUser } from '../lib/session';
import type { Locale } from '../lib/i18n';

export function Header({ locale, labels }: { locale: Locale; labels: { signIn: string; signOut: string; mySpace: string; operations: string; sell: string } }) {
  const router = useRouter();
  const [user] = useState<SessionUser | null>(() => getSessionUser());

  function setLocale(next: Locale) {
    document.cookie = `sc-locale=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }

  return (
    <header className="bg-[#0b2a4a] text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="text-lg font-extrabold tracking-tight focus-visible:outline-3 focus-visible:outline-white" aria-label="SpaceCadet home">
          Space<span className="text-[#e8a33d]">Cadet</span>
        </Link>

        <nav className="order-3 flex w-full items-center gap-4 overflow-x-auto text-sm md:order-none md:w-auto" aria-label="Primary">
          <Link className="whitespace-nowrap hover:text-[#e8a33d]" href="/listings?category=stays">Stays</Link>
          <Link className="whitespace-nowrap hover:text-[#e8a33d]" href="/listings?category=residential-property">Property</Link>
          <Link className="whitespace-nowrap hover:text-[#e8a33d]" href="/listings?category=land">Land</Link>
          <Link className="whitespace-nowrap hover:text-[#e8a33d]" href="/listings?category=vehicles">Vehicles</Link>
          <Link className="whitespace-nowrap hover:text-[#e8a33d]" href="/listings?category=equipment">Equipment</Link>
        </nav>

        <div className="ml-auto flex items-center gap-3 text-sm">
          <div role="group" aria-label="Language" className="flex overflow-hidden rounded-md border border-white/30 text-xs font-bold">
            <button
              type="button"
              aria-pressed={locale === 'en'}
              onClick={() => setLocale('en')}
              className={`px-2 py-1 ${locale === 'en' ? 'bg-[#e8a33d] text-[#0b2a4a]' : 'hover:bg-white/10'}`}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={locale === 'sw'}
              onClick={() => setLocale('sw')}
              className={`px-2 py-1 ${locale === 'sw' ? 'bg-[#e8a33d] text-[#0b2a4a]' : 'hover:bg-white/10'}`}
            >
              SW
            </button>
          </div>

          <Link href="/sell" className="rounded-md bg-[#e8a33d] px-3 py-1.5 font-semibold text-[#0b2a4a] hover:bg-[#d1942f]">
            {labels.sell}
          </Link>

          {user ? (
            <>
              <Link href="/space" className="hover:text-[#e8a33d]">{labels.mySpace}</Link>
              {isOpsUser(user) ? (
                <Link href="/ops" className="hover:text-[#e8a33d]">{labels.operations}</Link>
              ) : null}
              <button
                type="button"
                className="hover:text-[#e8a33d]"
                onClick={() => {
                  clearSession();
                  router.push('/');
                  router.refresh();
                }}
              >
                {labels.signOut} ({user.displayName.split(' ')[0]})
              </button>
            </>
          ) : (
            <Link href="/login" className="rounded-md bg-[#0e7c7b] px-3 py-1.5 font-semibold hover:bg-[#0a5e5d]">
              {labels.signIn}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
