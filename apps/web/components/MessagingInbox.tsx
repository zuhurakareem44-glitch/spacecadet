'use client';

/**
 * Messaging inbox — conversation list from GET /conversations, message
 * search from GET /search/conversations (debounced), 15s silent poll.
 * Rows link to /messages/[id]. Sharp geometry: square category tiles,
 * square unread badges, no pills (designprofile sharp-edge identity).
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, type ConversationSummary, type ConversationSearchResult } from '../lib/api';
import { getSessionUser } from '../lib/session';
import { EmptyState } from './States';
import { IconSearch, IconInbox } from './icons';
import type { Locale } from '../lib/i18n';

const COPY = {
  en: {
    searchPlaceholder: 'Search messages…',
    searching: 'Searching messages…',
    noResults: 'No messages match that search.',
    loading: 'Loading conversations…',
    emptyTitle: 'No conversations yet',
    emptyHint: 'Start an enquiry on any listing and the conversation will appear here.',
    browse: 'Browse listings',
    typing: 'typing…',
    muted: 'Muted',
    you: 'You: ',
    deleted: 'This message was deleted',
    justNow: 'now',
    minutes: (n: number) => `${n}m`,
    hours: (n: number) => `${n}h`,
    days: (n: number) => `${n}d`,
    newMessages: (n: number) => `${n} unread`,
    noSnippet: 'Open conversation',
  },
  sw: {
    searchPlaceholder: 'Tafuta ujumbe…',
    searching: 'Inatafuta ujumbe…',
    noResults: 'Hakuna ujumbe unaolingana na utafutaji huo.',
    loading: 'Inapakia mazungumzo…',
    emptyTitle: 'Hakuna mazungumzo bado',
    emptyHint: 'Anza swali kwenye tangazo lolote na mazungumzo yataonekana hapa.',
    browse: 'Vinjari matangazo',
    typing: 'anaandika…',
    muted: 'Imenyamazishwa',
    you: 'Wewe: ',
    deleted: 'Ujumbe huu ulifutwa',
    justNow: 'sasa',
    minutes: (n: number) => `${n}dka`,
    hours: (n: number) => `${n}saa`,
    days: (n: number) => `${n}siku`,
    newMessages: (n: number) => `${n} haijasomwa`,
    noSnippet: 'Fungua mazungumzo',
  },
} as const;

function relativeTime(iso: string, t: (typeof COPY)[Locale]): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return t.justNow;
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return t.minutes(mins);
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t.hours(hrs);
  const days = Math.floor(hrs / 24);
  if (days < 7) return t.days(days);
  return new Date(iso).toLocaleDateString();
}

function categoryInitial(slug: string | null, title: string | null): string {
  const source = slug ?? title ?? '';
  const cleaned = source.replace(/-/g, ' ').trim();
  return (cleaned.charAt(0) || '?').toUpperCase();
}

/** Bold the matched term (case-insensitive) inside a search snippet. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: Array<{ value: string; hit: boolean }> = [];
  let cursor = 0;
  for (;;) {
    const idx = lower.indexOf(needle, cursor);
    if (idx === -1) {
      parts.push({ value: text.slice(cursor), hit: false });
      break;
    }
    if (idx > cursor) parts.push({ value: text.slice(cursor, idx), hit: false });
    parts.push({ value: text.slice(idx, idx + needle.length), hit: true });
    cursor = idx + needle.length;
  }
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="bg-sc-brand-lime-100 px-0.5 text-sc-neutral-900">
            {p.value}
          </mark>
        ) : (
          <span key={i}>{p.value}</span>
        ),
      )}
    </>
  );
}

export function MessagingInbox({ token, locale }: { token: string; locale: Locale }) {
  const t = COPY[locale];
  const sw = locale === 'sw';
  const myUserId = getSessionUser()?.id ?? null;
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ConversationSearchResult[] | null>(null);
  const [searchedFor, setSearchedFor] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await api.conversations(token);
        if (!cancelled) setConversations(rows);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : sw ? 'Imeshindwa kupakia mazungumzo.' : 'Could not load conversations.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, sw]);

  // Silent refresh every 15s while visible — keeps previews/unread fresh
  // without a websocket dependency (see audit doc polling rationale).
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return;
      void (async () => {
        try {
          const rows = await api.conversations(token);
          setConversations(rows);
        } catch {
          /* silent — keep showing last good list */
        }
      })();
    }, 15_000);
    return () => clearInterval(timer);
  }, [token]);

  // Debounced message-content search. "Searching" is DERIVED (query ≥2 chars
  // and the settled results are not for the current query) rather than a
  // state flag set synchronously in the effect. Clearing results when the
  // query shrinks below 2 chars happens in the input's onChange handler.
  const searchingMode = query.trim().length >= 2;
  const searching = searchingMode && searchedFor !== query.trim();

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    if (q.length < 2) return;
    const seq = ++searchSeq.current;
    searchTimer.current = setTimeout(() => {
      void (async () => {
        try {
          const results = await api.conversationSearch(token, q);
          if (searchSeq.current !== seq) return;
          setSearchResults(results);
        } catch {
          if (searchSeq.current === seq) setSearchResults([]);
        } finally {
          if (searchSeq.current === seq) setSearchedFor(q);
        }
      })();
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, token]);

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="msg-search" className="sr-only">
          {t.searchPlaceholder}
        </label>
        <div className="relative">
          <IconSearch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sc-neutral-400" aria-hidden="true" />
          <input
            id="msg-search"
            type="search"
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              if (next.trim().length < 2) {
                setSearchResults(null);
                setSearchedFor('');
              }
            }}
            placeholder={t.searchPlaceholder}
            className="sc-input !pl-10"
            autoComplete="off"
          />
        </div>
        {searching ? <p className="mt-1.5 text-sm text-sc-neutral-500" role="status">{t.searching}</p> : null}
      </div>

      {error ? (
        <p className="border border-sc-danger/30 bg-sc-danger-soft px-4 py-3 text-sm text-sc-danger" role="alert">
          {error}
        </p>
      ) : null}

      {searchingMode ? (
        searchResults === null ? null : searchResults.length === 0 ? (
          <p className="sc-card px-5 py-6 text-[15px] text-sc-neutral-700" role="status">{t.noResults}</p>
        ) : (
          <ul className="divide-y divide-sc-neutral-100 border border-sc-neutral-200 bg-white">
            {searchResults.map((r) => (
              <li key={r.message.id}>
                <Link
                  href={`/messages/${r.conversationId}`}
                  className="block px-4 py-3.5 transition-colors hover:bg-sc-neutral-25 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-semibold text-sc-neutral-900">
                      {r.listingTitle ?? (sw ? 'Mazungumzo' : 'Conversation')}
                    </span>
                    <span className="shrink-0 text-xs text-sc-neutral-400">{relativeTime(r.message.createdAt, t)}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm text-sc-neutral-600">
                    <Highlight text={r.message.body} query={query} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : conversations === null ? (
        <div className="space-y-3" aria-busy="true" aria-label={t.loading}>
          <div className="sc-skeleton h-20 w-full" />
          <div className="sc-skeleton h-20 w-full" />
          <div className="sc-skeleton h-20 w-2/3" />
        </div>
      ) : conversations.length === 0 ? (
        <EmptyState title={t.emptyTitle} hint={t.emptyHint} actionLabel={t.browse} actionHref="/listings" />
      ) : (
        <ul className="divide-y divide-sc-neutral-100 border border-sc-neutral-200 bg-white" aria-label={sw ? 'Mazungumzo yako' : 'Your conversations'}>
          {conversations.map((c) => {
            const last = c.lastMessage;
            const mineLast = Boolean(last && myUserId && last.senderUserId === myUserId);
            const preview = last
              ? last.deleted
                ? t.deleted
                : `${mineLast ? t.you : ''}${last.body}`
              : t.noSnippet;
            const when = last ? last.createdAt : c.updatedAt;
            return (
              <li key={c.id}>
                <Link
                  href={`/messages/${c.id}`}
                  className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-sc-neutral-25 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                  aria-label={`${c.counterparty.displayName}${c.unreadCount > 0 ? ` — ${t.newMessages(c.unreadCount)}` : ''}`}
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center border border-sc-brand-lime-100 bg-sc-brand-lime-50 font-display text-base font-bold text-sc-brand-forest"
                    aria-hidden="true"
                  >
                    {categoryInitial(c.categorySlug, c.listingTitle)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`truncate text-[15px] text-sc-neutral-900 ${c.unreadCount > 0 ? 'font-bold' : 'font-semibold'}`}>
                        {c.counterparty.displayName}
                      </span>
                      <span className="shrink-0 text-xs text-sc-neutral-400">{relativeTime(when, t)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-sc-neutral-500">
                      {c.listingTitle ?? (sw ? 'Mazungumzo' : 'Conversation')}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      {c.otherTyping ? (
                        <span className="truncate text-sm font-medium text-sc-brand-emerald">{t.typing}</span>
                      ) : (
                        <span className={`min-w-0 flex-1 truncate text-sm ${c.unreadCount > 0 ? 'font-medium text-sc-neutral-900' : 'text-sc-neutral-600'}`}>
                          {preview}
                        </span>
                      )}
                      {c.muted ? (
                        <span className="shrink-0 border border-sc-neutral-200 px-1.5 py-0.5 text-[11px] font-semibold text-sc-neutral-500">
                          {t.muted}
                        </span>
                      ) : null}
                      {c.unreadCount > 0 ? (
                        <span
                          className="tnum flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[2px] bg-sc-brand-forest px-1.5 text-[11px] font-bold text-white"
                          aria-hidden="true"
                        >
                          {c.unreadCount > 99 ? '99+' : c.unreadCount}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-center gap-2 text-xs text-sc-neutral-500">
        <IconInbox size={14} aria-hidden="true" />
        {sw
          ? 'Ujumbe hubaki kwenye jukwaa — ulinzi wa miamala na kuripoti humsaidia timu kusaidia.'
          : 'Messages stay on-platform — recorded threads protect the transaction and let support help if anything goes wrong.'}
      </p>
    </div>
  );
}
