'use client';

/**
 * Global search with live suggestions (Directive §3.3). Submits to /listings;
 * suggestions come from /search/suggestions (published titles + localities).
 * Keyboard: Escape closes; choosing a suggestion navigates directly.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../lib/api';

interface Suggestion {
  listings: Array<{ id: string; slug: string | null; title: string }>;
  localities: Array<{ slug: string; name: string }>;
}

export function SearchBar({
  initialQuery = '',
  placeholder,
  autoFocus = false,
}: {
  initialQuery?: string;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [sugg, setSugg] = useState<Suggestion | null>(null);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await api.suggestions(q.trim());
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
  }, [q]);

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
    router.push(`/listings${params.toString() ? `?${params}` : ''}`);
  }

  const hasResults =
    q.trim().length >= 2 && sugg && (sugg.listings.length > 0 || sugg.localities.length > 0);

  return (
    <div ref={boxRef} className="relative flex-1">
      <form onSubmit={submit} role="search" className="flex gap-2">
        <label className="sr-only" htmlFor="global-search">Search SpaceCadet</label>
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
          className="sc-input flex-1"
          autoFocus={autoFocus}
          autoComplete="off"
          aria-controls="search-suggestions"
          aria-autocomplete="list"
        />
        <button type="submit" className="sc-btn-primary">Search</button>
      </form>

      {open && hasResults ? (
        <div
          id="search-suggestions"
          className="sc-card absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-auto p-2 shadow-xl"
          role="listbox"
          aria-label="Search suggestions"
        >
          {sugg.listings.map((l) => (
            <button
              key={l.id}
              type="button"
              role="option"
              aria-selected="false"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#f6f1e7] focus:bg-[#f6f1e7]"
              onClick={() => {
                setOpen(false);
                router.push(`/listings/${l.slug ?? l.id}`);
              }}
            >
              <span className="font-medium text-[#0b2a4a]">{l.title}</span>
            </button>
          ))}
          {sugg.localities.map((loc) => (
            <button
              key={loc.slug}
              type="button"
              role="option"
              aria-selected="false"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#f6f1e7] focus:bg-[#f6f1e7]"
              onClick={() => {
                setOpen(false);
                router.push(`/listings?localitySlug=${encodeURIComponent(loc.slug)}`);
              }}
            >
              📍 {loc.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
