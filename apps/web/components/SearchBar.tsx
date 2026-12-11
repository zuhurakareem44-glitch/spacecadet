'use client';

/**
 * Search panel: a sharp segmented field (What / Where) with a forest
 * action button. Suggestions come from /search/suggestions (published
 * titles + localities). Submits to /listings with q / localitySlug.
 * Keyboard: Escape closes; choosing a suggestion navigates directly.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../lib/api';
import { IconSearch, IconMapPin } from './icons';

interface Suggestion {
  listings: Array<{ id: string; slug: string | null; title: string }>;
  localities: Array<{ slug: string; name: string }>;
}

export function SearchBar({
  initialQuery = '',
  placeholder,
  autoFocus = false,
  locale = 'en',
}: {
  initialQuery?: string;
  placeholder: string;
  autoFocus?: boolean;
  locale?: 'en' | 'sw';
}) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [where, setWhere] = useState('');
  const [sugg, setSugg] = useState<Suggestion | null>(null);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const needle = q.trim() || where.trim();
    if (needle.length < 2) {
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await api.suggestions(needle);
        if (!cancelled) {
          setSugg(res);
          setOpen(true);
        }
      } catch {
        /* suggestions are best-effort; search still works */
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q, where]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setOpen(false);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (where.trim()) params.set('localitySlug', where.trim());
    router.push(`/listings${params.toString() ? `?${params}` : ''}`);
  }

  const needle = (q.trim() || where.trim());
  const hasResults =
    needle.length >= 2 && sugg && (sugg.listings.length > 0 || sugg.localities.length > 0);

  const sw = locale === 'sw';

  return (
    <div ref={boxRef} className="relative w-full">
      <form
        onSubmit={submit}
        role="search"
        className="flex items-stretch gap-0 border border-sc-neutral-300 bg-white p-1.5 shadow-sc-md transition-colors focus-within:border-sc-brand-emerald"
      >
          <div className="min-w-0 flex-[1.4] px-4 py-1.5 transition-colors focus-within:bg-sc-neutral-50">
          <label htmlFor="global-search" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-sc-neutral-500">
            {sw ? 'Nini' : 'What'}
          </label>
          <input
            id="global-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => sugg && setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent text-[15px] text-sc-neutral-900 outline-none placeholder:text-sc-neutral-500"
            autoFocus={autoFocus}
            autoComplete="off"
            aria-controls="search-suggestions"
            aria-autocomplete="list"
          />
        </div>

        <div className="hidden w-px shrink-0 bg-sc-neutral-200 sm:block" aria-hidden="true" />

          <div className="hidden min-w-0 flex-1 px-4 py-1.5 transition-colors focus-within:bg-sc-neutral-50 sm:block">
          <label htmlFor="global-where" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-sc-neutral-500">
            {sw ? 'Wapi' : 'Where'}
          </label>
          <input
            id="global-where"
            type="text"
            value={where}
            onChange={(e) => setWhere(e.target.value)}
            onFocus={() => sugg && setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
            }}
            placeholder={sw ? 'Mkoa, mji…' : 'Region, city…'}
            className="w-full bg-transparent text-[15px] text-sc-neutral-900 outline-none placeholder:text-sc-neutral-500"
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          aria-label={sw ? 'Tafuta' : 'Search'}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 self-center bg-sc-brand-primary px-4 text-sm font-semibold text-white shadow-sc-xs transition-colors hover:bg-sc-brand-primary-hover focus-visible:outline-2 focus-visible:outline-sc-brand-emerald focus-visible:outline-offset-2 sm:px-5"
        >
          <IconSearch size={18} />
          <span className="hidden md:inline">{sw ? 'Tafuta' : 'Search'}</span>
        </button>
      </form>

      {open && hasResults ? (
        <div
          id="search-suggestions"
          className="sc-card sc-menu-in absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-auto p-2 shadow-sc-overlay"
          role="listbox"
          aria-label="Search suggestions"
        >
          {sugg.listings.map((l) => (
            <button
              key={l.id}
              type="button"
              role="option"
              aria-selected="false"
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm focus:bg-sc-neutral-50 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              onClick={() => {
                setOpen(false);
                router.push(`/listings/${l.slug ?? l.id}`);
              }}
            >
              <IconSearch size={16} className="shrink-0 text-sc-neutral-500" />
              <span className="font-medium text-sc-neutral-900">{l.title}</span>
            </button>
          ))}
          {sugg.localities.map((loc) => (
            <button
              key={loc.slug}
              type="button"
              role="option"
              aria-selected="false"
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm focus:bg-sc-neutral-50 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              onClick={() => {
                setOpen(false);
                router.push(`/listings?localitySlug=${encodeURIComponent(loc.slug)}`);
              }}
            >
              <IconMapPin size={16} className="shrink-0 text-sc-brand-emerald" />
              <span className="text-sc-neutral-700">{loc.name}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
