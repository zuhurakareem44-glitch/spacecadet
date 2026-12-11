'use client';

/**
 * Conversation thread — GET /conversations/:id, 3s polling of new messages
 * (paused when the tab is hidden), optimistic send with clientMessageId
 * de-duplication, read receipts, typing pings (throttled to 1 per 2.5s while
 * composing), report/delete with inline popovers, mute and block. Polling
 * keeps the bundle websocket-free; the audit doc records the rationale and
 * the upgrade path. Sharp geometry throughout: 4px bubbles, square badges.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api, type ThreadDetail, type ThreadMessage } from '../lib/api';
import { getSessionUser } from '../lib/session';
import { toast } from './Toast';
import { ErrorState } from './States';
import { IconAlert, IconCheck, IconCheckCheck, IconChevronLeft, IconClock, IconDots, IconFlag, IconSend } from './icons';
import type { Locale } from '../lib/i18n';

const MAX_CHARS = 5000;

const COPY = {
  en: {
    back: 'All conversations',
    loading: 'Loading conversation…',
    loadError: 'Could not load this conversation.',
    notParticipant: 'You are not a participant in this conversation.',
    emptyTitle: 'No messages yet',
    emptyHint: 'Say hello — messages here are recorded on-platform so both sides stay protected.',
    deleted: 'This message was deleted',
    sent: 'Sent',
    read: 'Read',
    sending: 'Sending…',
    typing: 'typing…',
    you: 'You',
    mute: 'Mute notifications',
    unmute: 'Unmute notifications',
    block: 'Block conversation',
    unblock: 'Unblock conversation',
    confirmBlock: 'Block this conversation? You will no longer be able to send messages here until you unblock.',
    confirmUnblock: 'Unblock this conversation?',
    confirmDelete: 'Delete this message? This cannot be undone.',
    delete: 'Delete',
    report: 'Report message',
    reportReasonLabel: 'Why are you reporting this message?',
    reportPlaceholder: 'Describe the problem…',
    submitReport: 'Submit report',
    cancel: 'Cancel',
    reported: 'Thanks — the team will review this message.',
    alreadyReported: 'This message has already been reported.',
    composerPlaceholder: 'Write a message…',
    send: 'Send message',
    enterHint: 'Enter to send · Shift+Enter for a new line',
    iAmBlocked: 'You can no longer send messages in this conversation.',
    blockedByMe: 'You blocked this conversation — unblock to resume messaging.',
    unblockToResume: 'Unblock to resume',
    blockedBanner: 'This conversation is blocked.',
    failedSend: 'Message could not be sent. Please try again.',
    rateLimited: 'You are sending too quickly. Please wait a moment and try again.',
    connectionBlocked: 'This conversation is blocked and cannot receive messages.',
    mutedOn: 'Conversation muted.',
    mutedOff: 'Conversation unmuted.',
    blockedOn: 'Conversation blocked.',
    blockedOff: 'Conversation unblocked.',
    deletedToast: 'Message deleted.',
    newMessages: (n: number) => `${n} new message${n === 1 ? '' : 's'}`,
    messageActions: 'Message actions',
    conversationActions: 'Conversation actions',
    reportEmptyReason: 'Please add a short reason.',
  },
  sw: {
    back: 'Mazungumzo yote',
    loading: 'Inapakia mazungumzo…',
    loadError: 'Imeshindwa kupakia mazungumzo haya.',
    notParticipant: 'Wewe si mshiriki wa mazungumzo haya.',
    emptyTitle: 'Hakuna ujumbe bado',
    emptyHint: 'Salimia — ujumbe hapa hurekodiwa kwenye jukwaa ili pande zote zilindwe.',
    deleted: 'Ujumbe huu ulifutwa',
    sent: 'Imetumwa',
    read: 'Imesomwa',
    sending: 'Inatuma…',
    typing: 'anaandika…',
    you: 'Wewe',
    mute: 'Nyamazisha arifa',
    unmute: 'Washa arifa tena',
    block: 'Zuia mazungumzo',
    unblock: 'Ondoa zuio',
    confirmBlock: 'Zuia mazungumzo haya? Hautaweza kutuma ujumbe hapa hadi uondoe zuio.',
    confirmUnblock: 'Ondoa zuio kwenye mazungumzo haya?',
    confirmDelete: 'Futa ujumbe huu? Hii haiwezi kutenduliwa.',
    delete: 'Futa',
    report: 'Ripoti ujumbe',
    reportReasonLabel: 'Kwa nini unaripoti ujumbe huu?',
    reportPlaceholder: 'Elezea tatizo…',
    submitReport: 'Tuma ripoti',
    cancel: 'Ghairi',
    reported: 'Asante — timu itakagua ujumbe huu.',
    alreadyReported: 'Ujumbe huu tayari umeripotiwa.',
    composerPlaceholder: 'Andika ujumbe…',
    send: 'Tuma ujumbe',
    enterHint: 'Enter kutuma · Shift+Enter kwa mstari mpya',
    iAmBlocked: 'Huwezi tena kutuma ujumbe katika mazungumzo haya.',
    blockedByMe: 'Umezua mazungumzo haya — ondoa zuio ili kuendelea.',
    unblockToResume: 'Ondoa zuio ili uendelee',
    blockedBanner: 'Mazungumzo haya yamezuiwa.',
    failedSend: 'Ujumbe haukutumwa. Tafadhali jaribu tena.',
    rateLimited: 'Unatuma haraka sana. Tafadhali subiri kidogo kisha ujaribu tena.',
    connectionBlocked: 'Mazungumzo haya yamezuiwa na hayawezi kupokea ujumbe.',
    mutedOn: 'Mazungumzo yamenyamazishwa.',
    mutedOff: 'Mazungumzo yamerejeshwa.',
    blockedOn: 'Mazungumzo yamezuiwa.',
    blockedOff: 'Zuio limeondolewa.',
    deletedToast: 'Ujumbe umefutwa.',
    newMessages: (n: number) => `${n} ujumbe mpya`,
    messageActions: 'Vitendo vya ujumbe',
    conversationActions: 'Vitendo vya mazungumzo',
    reportEmptyReason: 'Tafadhali ongeza sababu fupi.',
  },
} as const;

function newClientId(): string {
  const c = typeof crypto !== 'undefined' ? (crypto as Crypto & { randomUUID?: () => string }).randomUUID : undefined;
  if (typeof c === 'function') {
    try {
      return c.call(crypto);
    } catch {
      /* fall through */
    }
  }
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(iso: string, locale: Locale): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const fmt = (x: Date) => x.toLocaleDateString(locale === 'sw' ? 'sw-TZ' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (dayKey(d.toISOString()) === dayKey(today.toISOString())) {
    return locale === 'sw' ? `Leo · ${fmt(d)}` : `Today · ${fmt(d)}`;
  }
  if (dayKey(d.toISOString()) === dayKey(yesterday.toISOString())) {
    return locale === 'sw' ? `Jana · ${fmt(d)}` : `Yesterday · ${fmt(d)}`;
  }
  return fmt(d);
}

function timeLabel(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleTimeString(locale === 'sw' ? 'sw-TZ' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

type OptimisticMessage = ThreadMessage & { pending?: boolean };

export function MessageThread({
  conversationId,
  token,
  locale,
}: {
  conversationId: string;
  token: string;
  locale: Locale;
}) {
  const t = COPY[locale];
  const sw = locale === 'sw';
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [messages, setMessages] = useState<OptimisticMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [muted, setMuted] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [iAmBlocked, setIAmBlocked] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const actionsButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastTypingPing = useRef(0);
  const messagesRef = useRef<OptimisticMessage[]>([]);
  // Keep the poll's view of messages current via effect — refs must not be
  // written during render.
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const seenIds = useRef<Set<string>>(new Set());

  const nearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  }, []);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // ── Initial load ────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await api.getConversation(token, conversationId);
        if (cancelled) return;
        setDetail(d);
        setMessages(d.messages);
        setMuted(d.muted);
        setBlockedByMe(d.blockedByMe);
        setIAmBlocked(d.iAmBlocked);
        setOtherTyping(d.otherTyping);
        seenIds.current = new Set(d.messages.map((m) => m.id));
        // Opening the thread reads everything currently visible.
        const lastId = d.messages[d.messages.length - 1]?.id;
        if (lastId) {
          try {
            await api.markConversationRead(token, conversationId, lastId);
          } catch {
            /* read-marking is best-effort here; poll will retry */
          }
        }
        requestAnimationFrame(() => scrollToBottom(false));
      } catch (err) {
        if (cancelled) return;
        const status = (err as { status?: number })?.status;
        setError(status === 403 ? t.notParticipant : err instanceof Error ? err.message : t.loadError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, conversationId]);

  // ── Poll: new messages + typing state every 3s (paused when hidden) ────
  useEffect(() => {
    if (!detail) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void (async () => {
        const current = messagesRef.current;
        const lastReal = [...current].reverse().find((m) => !m.pending);
        const since = lastReal?.createdAt ?? detail.createdAt;
        try {
          const incoming = await api.pollMessages(token, conversationId, since);
          if (incoming.length === 0) {
            // Still refresh typing/block state cheaply via a detail fetch
            // is overkill; typing arrives with the next message batch or
            // from the polling response when there are new messages.
            return;
          }
          const fresh = incoming.filter((m) => !seenIds.current.has(m.id));
          // Merge by id: adopt server versions (readAt/deleted may change).
          setMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            for (const m of incoming) byId.set(m.id, m);
            return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          });
          for (const m of incoming) seenIds.current.add(m.id);
          if (fresh.length > 0) {
            const theirs = fresh.filter((m) => !m.mine);
            if (theirs.length > 0) {
              setAnnouncement(t.newMessages(fresh.length));
              try {
                await api.markConversationRead(token, conversationId, theirs[theirs.length - 1].id);
              } catch {
                /* best-effort */
              }
              if (nearBottom()) requestAnimationFrame(() => scrollToBottom(true));
            }
            setOtherTyping(false);
          }
        } catch {
          /* transient poll failures are silent; next tick retries */
        }
      })();
    }, 3_000);
    return () => clearInterval(timer);
  }, [detail, token, conversationId, t, nearBottom, scrollToBottom]);

  // ── Typing ping (throttled 1 per 2.5s while composing non-empty) ───────
  useEffect(() => {
    if (!draft.trim()) return;
    if (iAmBlocked || blockedByMe) return;
    const now = Date.now();
    if (now - lastTypingPing.current < 2_500) return;
    lastTypingPing.current = now;
    void api.pingTyping(token, conversationId).catch(() => undefined);
  }, [draft, token, conversationId, iAmBlocked, blockedByMe]);

  // Auto-grow textarea to max 4 rows.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const lineHeight = 24;
    const max = lineHeight * 4 + 24;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [draft]);

  const counterpartyName = useMemo(() => {
    if (!detail) return '';
    const myId = getSessionUser()?.id ?? null;
    const others = detail.participants.filter((p) => !(myId && p.userId === myId));
    const mine = detail.participants.find((p) => myId && p.userId === myId);
    const chosen = others[0] ?? mine ?? detail.participants[0];
    return chosen?.displayName ?? '';
  }, [detail]);

  const grouped = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: OptimisticMessage[] }> = [];
    for (const m of messages) {
      const key = dayKey(m.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.items.push(m);
      else groups.push({ key, label: dayLabel(m.createdAt, locale), items: [m] });
    }
    return groups;
  }, [messages, locale]);

  const canSend = !iAmBlocked && !blockedByMe && !sending;

  async function send() {
    const body = draft.trim();
    if (!body || !canSend) return;
    const clientMessageId = newClientId();
    const temp: OptimisticMessage = {
      id: `temp-${clientMessageId}`,
      conversationId,
      senderUserId: '',
      senderDisplayName: t.you,
      body,
      deleted: false,
      clientMessageId,
      readAt: null,
      mine: true,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, temp]);
    setDraft('');
    setSending(true);
    // Own optimistic send always scrolls to the new bubble.
    requestAnimationFrame(() => scrollToBottom(true));
    try {
      const saved = await api.sendMessage(token, conversationId, body, clientMessageId);
      seenIds.current.add(saved.id);
      setMessages((prev) => {
        const replaced = prev.map((m) =>
          m.clientMessageId === clientMessageId || m.id === temp.id ? saved : m,
        );
        // De-dupe in case the poll already delivered the saved copy.
        const byId = new Map<string, OptimisticMessage>();
        for (const m of replaced) byId.set(m.id, m);
        return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== temp.id));
      setDraft(body);
      const code = (err as { code?: string })?.code;
      if (code === 'RATE_LIMITED') toast('error', t.rateLimited);
      else if (code === 'CONVERSATION_BLOCKED') toast('error', t.connectionBlocked);
      else toast('error', (err as Error)?.message ?? t.failedSend);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  async function toggleMute() {
    const next = !muted;
    setMuted(next);
    setActionsOpen(false);
    try {
      await api.muteConversation(token, conversationId, next);
      toast('success', next ? t.mutedOn : t.mutedOff);
    } catch (err) {
      setMuted(!next);
      toast('error', err instanceof Error ? err.message : t.failedSend);
    }
  }

  async function toggleBlock() {
    const wantBlock = !blockedByMe;
    const confirmed = window.confirm(wantBlock ? t.confirmBlock : t.confirmUnblock);
    if (!confirmed) {
      setActionsOpen(false);
      return;
    }
    setActionsOpen(false);
    try {
      const res = wantBlock
        ? await api.blockConversation(token, conversationId)
        : await api.unblockConversation(token, conversationId);
      const blocked = res.blocked;
      setBlockedByMe(blocked);
      if (!blocked) setIAmBlocked(false);
      toast('success', blocked ? t.blockedOn : t.blockedOff);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : t.failedSend);
    }
  }

  async function deleteMsg(id: string) {
    setActionsFor(null);
    if (!window.confirm(t.confirmDelete)) return;
    try {
      await api.deleteMessage(token, id);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, deleted: true, body: '' } : m)));
      toast('success', t.deletedToast);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : t.failedSend);
    }
  }

  async function submitReport(id: string) {
    const reason = reportReason.trim();
    if (!reason) {
      toast('error', t.reportEmptyReason);
      return;
    }
    try {
      await api.reportMessage(token, id, reason);
      setReportedIds((prev) => new Set(prev).add(id));
      setReportFor(null);
      setReportReason('');
      toast('success', t.reported);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'ALREADY_REPORTED') {
        setReportedIds((prev) => new Set(prev).add(id));
        setReportFor(null);
        toast('info', t.alreadyReported);
      } else {
        toast('error', err instanceof Error ? err.message : t.failedSend);
      }
    }
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t.loading}>
        <p className="text-[15px] text-sc-neutral-600" role="status">{t.loading}</p>
        <div className="sc-skeleton h-16 w-2/3" />
        <div className="ml-auto sc-skeleton h-16 w-1/2" />
        <div className="sc-skeleton h-16 w-3/4" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <BackLink label={t.back} />
        <ErrorState title={t.loadError} hint={error ?? undefined} />
      </div>
    );
  }

  const listing = detail.listing;
  const composerDisabled = iAmBlocked || blockedByMe;

  return (
    <div className="flex flex-col">
      <p className="sr-only" aria-live="polite" role="status">
        {announcement}
      </p>

      {/* Header */}
      <div className="flex items-start gap-3 border-b border-sc-neutral-200 pb-3">
        <BackLink label={t.back} compact />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold text-sc-neutral-900">{counterpartyName}</p>
          {listing ? (
            <Link
              href={`/listings/${listing.slug ?? listing.id}`}
              className="block truncate text-sm font-medium text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
            >
              {listing.title}
            </Link>
          ) : null}
          {otherTyping ? (
            <p className="mt-0.5 text-[13px] font-medium text-sc-brand-emerald" role="status">{t.typing}</p>
          ) : muted ? (
            <p className="mt-0.5 text-[13px] text-sc-neutral-500">{sw ? 'Arifa zimenyamazishwa' : 'Notifications muted'}</p>
          ) : null}
        </div>
        <div className="relative shrink-0">
          <button
            ref={actionsButtonRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={actionsOpen}
            aria-label={t.conversationActions}
            onClick={() => setActionsOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center border border-sc-neutral-200 bg-white text-sc-neutral-700 transition-colors hover:border-sc-neutral-300 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
          >
            <IconDots size={20} aria-hidden="true" />
          </button>
          {actionsOpen ? (
            <div
              role="menu"
              aria-label={t.conversationActions}
              className="absolute right-0 top-full z-[var(--sc-z-menu)] mt-2 w-60 border border-sc-neutral-200 bg-white p-1.5 shadow-sc-overlay"
              onMouseLeave={() => setActionsOpen(false)}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => void toggleMute()}
                className="block w-full px-3 py-2.5 text-left text-sm font-medium text-sc-neutral-800 transition-colors hover:bg-sc-neutral-25 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              >
                {muted ? t.unmute : t.mute}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void toggleBlock()}
                className={`block w-full px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                  blockedByMe ? 'text-sc-neutral-800 hover:bg-sc-neutral-25' : 'text-sc-danger hover:bg-sc-danger-soft'
                }`}
              >
                {blockedByMe ? t.unblock : t.block}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActionsOpen(false);
                  actionsButtonRef.current?.focus();
                }}
                className="block w-full px-3 py-2.5 text-left text-sm text-sc-neutral-500 transition-colors hover:bg-sc-neutral-25 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              >
                {t.cancel}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Blocked banners */}
      {iAmBlocked ? (
        <p className="mt-3 flex items-start gap-2 border border-sc-warning/40 bg-sc-warning-soft px-4 py-3 text-sm leading-relaxed text-sc-warning" role="status">
          <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t.iAmBlocked}</span>
        </p>
      ) : null}
      {blockedByMe ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 border border-sc-neutral-200 bg-sc-neutral-25 px-4 py-3" role="status">
          <p className="flex-1 text-sm leading-relaxed text-sc-neutral-700">{t.blockedByMe}</p>
          <button
            type="button"
            onClick={() => void toggleBlock()}
            className="sc-btn-ghost !min-h-11 !px-4 text-sm"
          >
            {t.unblockToResume}
          </button>
        </div>
      ) : null}

      {/* Messages */}
      <div
        ref={scrollRef}
        className="mt-2 max-h-[60vh] space-y-4 overflow-y-auto px-1 py-3 sm:max-h-[520px]"
        aria-label={sw ? 'Ujumbe' : 'Messages'}
      >
        {messages.length === 0 ? (
          <div className="px-4 py-10 text-center" role="status">
            <p className="font-semibold text-sc-neutral-900">{t.emptyTitle}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-sc-neutral-600">{t.emptyHint}</p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.key} className="space-y-2.5">
              <div className="sticky top-0 z-[var(--sc-z-sticky)] flex justify-center py-1" aria-hidden="true">
                <span className="border border-sc-neutral-200 bg-sc-neutral-25 px-3 py-1 text-xs font-semibold text-sc-neutral-600">
                  {group.label}
                </span>
              </div>
              <p className="sr-only">{group.label}</p>
              {group.items.map((m) => {
                const reported = reportedIds.has(m.id);
                const menuOpen = actionsFor === m.id;
                const reportOpen = reportFor === m.id;
                return (
                  <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                    <div className="group relative max-w-[82%] sm:max-w-[70%]">
                      <div
                        className={
                          m.deleted
                            ? 'border border-sc-neutral-200 bg-sc-neutral-25 px-3.5 py-2.5'
                            : m.mine
                              ? 'rounded-[4px] bg-sc-brand-forest px-3.5 py-2.5 text-white'
                              : 'rounded-[4px] border border-sc-neutral-200 bg-white px-3.5 py-2.5 text-sc-neutral-900'
                        }
                      >
                        {!m.mine && !m.deleted ? (
                          <p className="mb-1 text-xs font-semibold text-sc-brand-forest">{m.senderDisplayName}</p>
                        ) : null}
                        {m.deleted ? (
                          <p className="text-sm italic leading-relaxed text-sc-neutral-500">{t.deleted}</p>
                        ) : (
                          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.body}</p>
                        )}
                        <p
                          className={`mt-1.5 flex items-center gap-1 text-[11px] ${
                            m.mine && !m.deleted ? 'justify-end text-white/75' : 'text-sc-neutral-400'
                          }`}
                        >
                          <span className="tnum">{timeLabel(m.createdAt, locale)}</span>
                          {m.mine && !m.deleted ? (
                            m.pending ? (
                              <span className="inline-flex items-center gap-1">
                                <IconClock size={13} aria-hidden="true" />
                                <span className="sr-only">{t.sending}</span>
                              </span>
                            ) : m.readAt ? (
                              <span className="inline-flex items-center gap-1 text-sc-brand-lime" aria-label={t.read} title={t.read}>
                                <IconCheckCheck size={15} aria-hidden="true" />
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-white/60" aria-label={t.sent} title={t.sent}>
                                <IconCheck size={14} aria-hidden="true" />
                              </span>
                            )
                          ) : null}
                        </p>
                      </div>

                      {/* Per-message actions */}
                      {!m.pending ? (
                        <div className={`mt-1 flex ${m.mine ? 'justify-end' : 'justify-start'} gap-1`}>
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                            aria-label={`${t.messageActions} — ${timeLabel(m.createdAt, locale)}`}
                            onClick={() => setActionsFor(menuOpen ? null : m.id)}
                            className="flex h-8 w-8 items-center justify-center border border-sc-neutral-200 bg-white text-sc-neutral-500 transition-colors hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                          >
                            <IconDots size={15} aria-hidden="true" />
                          </button>
                          {menuOpen ? (
                            <div
                              role="menu"
                              aria-label={t.messageActions}
                              className={`absolute top-full z-[var(--sc-z-menu)] mt-1 w-52 border border-sc-neutral-200 bg-white p-1.5 shadow-sc-overlay ${
                                m.mine ? 'right-0' : 'left-0'
                              }`}
                            >
                              {m.mine && !m.deleted ? (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void deleteMsg(m.id)}
                                  className="block w-full px-3 py-2.5 text-left text-sm font-medium text-sc-danger transition-colors hover:bg-sc-danger-soft focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                                >
                                  {t.delete}
                                </button>
                              ) : null}
                              {!m.mine && !m.deleted ? (
                                reported ? (
                                  <p className="px-3 py-2.5 text-sm text-sc-neutral-500" role="status">{t.alreadyReported}</p>
                                ) : (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setReportFor(m.id);
                                      setReportReason('');
                                      setActionsFor(null);
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-sc-neutral-800 transition-colors hover:bg-sc-neutral-25 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                                  >
                                    <IconFlag size={15} aria-hidden="true" />
                                    {t.report}
                                  </button>
                                )
                              ) : null}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => setActionsFor(null)}
                                className="block w-full px-3 py-2.5 text-left text-sm text-sc-neutral-500 transition-colors hover:bg-sc-neutral-25 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Inline report popover */}
                      {reportOpen ? (
                        <div
                          className={`absolute top-full z-[var(--sc-z-menu)] mt-1 w-72 max-w-[calc(100vw-2rem)] border border-sc-neutral-200 bg-white p-3 shadow-sc-overlay ${
                            m.mine ? 'right-0' : 'left-0'
                          }`}
                          role="form"
                          aria-label={t.report}
                        >
                          <label htmlFor={`report-${m.id}`} className="text-sm font-semibold text-sc-neutral-900">
                            {t.reportReasonLabel}
                          </label>
                          <textarea
                            id={`report-${m.id}`}
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            placeholder={t.reportPlaceholder}
                            rows={3}
                            maxLength={1000}
                            className="sc-input mt-2"
                            autoFocus
                          />
                          <div className="mt-2.5 flex gap-2">
                            <button
                              type="button"
                              onClick={() => void submitReport(m.id)}
                              className="sc-btn-primary !min-h-11 !px-4 text-sm"
                            >
                              {t.submitReport}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReportFor(null);
                                setReportReason('');
                              }}
                              className="sc-btn-ghost !min-h-11 !px-4 text-sm"
                            >
                              {t.cancel}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        {otherTyping ? (
          <p className="text-[13px] font-medium text-sc-brand-emerald" role="status">
            {counterpartyName ? `${counterpartyName}: ` : ''}
            {t.typing}
          </p>
        ) : null}
      </div>

      {/* Composer */}
      <div className="border-t border-sc-neutral-200 pt-3">
        {composerDisabled ? (
          <p className="flex items-start gap-2 text-sm leading-relaxed text-sc-neutral-500" role="status">
            <IconAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{iAmBlocked ? t.iAmBlocked : t.blockedByMe}</span>
          </p>
        ) : (
          <>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="msg-body" className="sr-only">{t.composerPlaceholder}</label>
                <textarea
                  id="msg-body"
                  ref={textareaRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHARS))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder={t.composerPlaceholder}
                  rows={1}
                  maxLength={MAX_CHARS}
                  className="sc-input max-h-[120px] resize-none py-2.5"
                  aria-describedby="msg-hint msg-count"
                />
              </div>
              <button
                type="button"
                onClick={() => void send()}
                disabled={canSend === false || draft.trim().length === 0}
                aria-label={t.send}
                className="sc-btn-primary flex h-11 w-11 shrink-0 items-center justify-center !px-0 disabled:opacity-50"
              >
                <IconSend size={19} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <p id="msg-hint" className="text-xs text-sc-neutral-400">{t.enterHint}</p>
              <p id="msg-count" className="tnum text-xs text-sc-neutral-400" aria-live="off">
                {draft.length}/{MAX_CHARS}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function BackLink({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <Link
      href="/messages"
      className={`inline-flex shrink-0 items-center gap-1 font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
        compact ? 'mt-1 text-sm' : 'text-sm'
      }`}
    >
      <IconChevronLeft size={16} aria-hidden="true" />
      {label}
    </Link>
  );
}
