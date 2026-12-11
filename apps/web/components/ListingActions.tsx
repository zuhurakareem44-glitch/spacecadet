'use client';

/**
 * Per-offer actions (designprofile §9.3/§12): the CTA matches the actual
 * transaction model. Managed-booking offers check live availability first
 * (reserved ranges from the API), validate dates client-side for feedback,
 * then place a hold — the SERVER still enforces overlap inside its
 * transaction, so UI checks are UX only. Enquiry/deal offers get an
 * enquiry form. Hidden listings are disabled; the API re-checks visibility.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, type ApiOffer } from '../lib/api';
import { getToken } from '../lib/session';
import { toast } from './Toast';
import type { Locale } from '../lib/i18n';
import { IconAlert, IconCalendar, IconCheck } from './icons';

function newKey(): string {
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Default check-in: next Friday 14:00 local; check-out: +2 days 11:00.
 *  (Previously hardcoded 2026-12-24 dates that silently go stale.) */
function defaultStayWindow(): { startsAt: string; endsAt: string } {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() + ((5 + 7 - now.getDay()) % 7 || 7));
  start.setHours(14, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 2);
  end.setHours(11, 0, 0, 0);
  const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return { startsAt: toLocalInput(start), endsAt: toLocalInput(end) };
}

const COPY = {
  en: {
    signInFirst: 'Please sign in first.',
    holdPlaced: (total: string, cur: string) => `Hold placed — total ${total} ${cur}. Creating payment intent…`,
    intentCreated: (id: string, status: string) => `Payment intent ${id} created (${status}). In production a provider checkout opens here; the sandbox webhook confirms payment and the booking server-side.`,
    enquirySent: 'Enquiry sent. The seller’s team will respond in your Messages.',
    openConversation: 'Open the conversation →',
    checking: 'Checking availability…',
    taken: 'Those dates overlap an existing reservation. Pick different dates.',
    available: 'Dates look free — the server confirms on hold.',
    checkAvailability: 'Check availability',
    holdAndPay: 'Hold & pay',
    from: 'From',
    to: 'To',
    messageToSeller: 'Message to seller',
    sendEnquiry: 'Send enquiry',
    enquiryPlaceholder: 'I’d like to view this…',
  },
  sw: {
    signInFirst: 'Tafadhali ingia kwanza.',
    holdPlaced: (total: string, cur: string) => `Nafasi imewekwa — jumla ${total} ${cur}. Inaunda agizo la malipo…`,
    intentCreated: (id: string, status: string) => `Agizo la malipo ${id} limeundwa (${status}).`,
    enquirySent: 'Swali limetumwa. Timu ya muuzaji itajibu katika Ujumbe wako.',
    openConversation: 'Fungua mazungumzo →',
    checking: 'Inakagua upatikanaji…',
    taken: 'Tarehe hizo zinagongana na nafasi iliyopo. Chagua tarehe nyingine.',
    available: 'Tarehe zinaonekana wazi — seva itathibitisha wakati wa kuhifadhi.',
    checkAvailability: 'Kagua upatikanaji',
    holdAndPay: 'Weka nafasi na lipa',
    from: 'Kuanzia',
    to: 'Mpaka',
    messageToSeller: 'Ujumbe kwa muuzaji',
    sendEnquiry: 'Tuma swali',
    enquiryPlaceholder: 'Ningependa kutembelea…',
  },
};

export function ListingActions({
  offer,
  listingStatus,
  locale = 'en',
}: {
  offer: ApiOffer;
  listingStatus: string;
  locale?: Locale;
}) {
  const router = useRouter();
  const t = COPY[locale];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState(() => defaultStayWindow().startsAt);
  const [endsAt, setEndsAt] = useState(() => defaultStayWindow().endsAt);
  const [enquiryText, setEnquiryText] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [bookedRanges, setBookedRanges] = useState<Array<{ startsAt: string; endsAt: string }>>([]);
  const [availState, setAvailState] = useState<'idle' | 'checking' | 'free' | 'taken'>('idle');

  const token = getToken();
  const available = listingStatus === 'published';

  useEffect(() => {
    if (offer.transactionMode !== 'managed_booking' || !available) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.offerAvailability(offer.id);
        if (!cancelled) setBookedRanges(res.bookedRanges ?? []);
      } catch {
        /* availability is best-effort; server still enforces on hold */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [offer.id, offer.transactionMode, available]);

  async function checkAvailability(): Promise<boolean> {
    const start = new Date(startsAt).getTime();
    const end = new Date(endsAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      setAvailState('taken');
      setError(locale === 'sw' ? 'Chagua tarehe za kumalizia baada ya kuanza.' : 'Choose an end date after the start date.');
      return false;
    }
    setAvailState('checking');
    const overlap = bookedRanges.some(
      (r) => start < new Date(r.endsAt).getTime() && new Date(r.startsAt).getTime() < end,
    );
    setAvailState(overlap ? 'taken' : 'free');
    if (overlap) setError(t.taken);
    return !overlap;
  }

  async function requireSignIn(): Promise<string | null> {
    if (!token) {
      toast('error', t.signInFirst);
      router.push('/login');
      return null;
    }
    return token;
  }

  async function book() {
    const tk = await requireSignIn();
    if (!tk) return;
    if (!(await checkAvailability())) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const hold = await api.placeHold(
        tk,
        offer.id,
        {
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
        },
        newKey(),
      );
      setMessage(t.holdPlaced(hold.totalMinor, hold.currency));
      const intent = await api.createPaymentIntent(tk, hold.id, newKey());
      setMessage(t.intentCreated(intent.id, intent.status));
    } catch (err) {
      // Server is authoritative on conflicts — surface its message honestly.
      setError(err instanceof Error ? err.message : 'Could not place hold');
    } finally {
      setBusy(false);
    }
  }

  async function enquire() {
    const tk = await requireSignIn();
    if (!tk) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const created = await api.createEnquiry(tk, offer.id, enquiryText || undefined);
      setConversationId(created.conversationId ?? null);
      setMessage(t.enquirySent);
      toast('success', t.enquirySent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send enquiry');
    } finally {
      setBusy(false);
    }
  }

  const feedback = (
    <>
      {message ? (
        <p className="flex max-w-md items-start gap-2 bg-sc-success-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-success" role="status">
          <IconCheck size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </p>
      ) : null}
      {error ? (
        <p className="flex max-w-md items-start gap-2 bg-sc-danger-soft px-3.5 py-2.5 text-sm leading-relaxed text-sc-danger" role="alert">
          <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </>
  );

  if (!available) {
    return (
      <button type="button" disabled className="sc-btn-primary w-full sm:w-auto">
        {locale === 'sw' ? 'Haipatikani' : 'Unavailable'}
      </button>
    );
  }

  if (offer.transactionMode === 'managed_booking') {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`from-${offer.id}`} className="sc-label !text-[13px]">
              <span className="inline-flex items-center gap-1.5">
                <IconCalendar size={14} aria-hidden="true" /> {t.from}
              </span>
            </label>
            <input
              id={`from-${offer.id}`}
              type="datetime-local"
              className="sc-input"
              value={startsAt}
              onChange={(e) => { setStartsAt(e.target.value); setAvailState('idle'); }}
            />
          </div>
          <div>
            <label htmlFor={`to-${offer.id}`} className="sc-label !text-[13px]">{t.to}</label>
            <input
              id={`to-${offer.id}`}
              type="datetime-local"
              className="sc-input"
              value={endsAt}
              onChange={(e) => { setEndsAt(e.target.value); setAvailState('idle'); }}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            className="sc-btn-ghost flex-1 sm:flex-none"
            onClick={() => void checkAvailability()}
            disabled={availState === 'checking'}
          >
            {availState === 'checking' ? t.checking : t.checkAvailability}
          </button>
          <button type="button" className="sc-btn-primary flex-1 sm:flex-none" onClick={book} disabled={busy}>
            {busy ? '…' : t.holdAndPay}
          </button>
        </div>
        {availState === 'free' ? (
          <p className="flex max-w-md items-start gap-2 bg-sc-success-soft px-3.5 py-2.5 text-sm text-sc-success" role="status">
            <IconCheck size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t.available}</span>
          </p>
        ) : null}
        {availState === 'taken' && !error ? (
          <p className="flex max-w-md items-start gap-2 bg-sc-warning-soft px-3.5 py-2.5 text-sm text-sc-warning" role="alert">
            <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t.taken}</span>
          </p>
        ) : null}
        {bookedRanges.length > 0 ? (
          <p className="max-w-md text-xs leading-relaxed text-sc-neutral-500">
            {locale === 'sw' ? 'Tarehe zilizookwa:' : 'Reserved dates:'}{' '}
            {bookedRanges
              .slice(0, 3)
              .map((r) => `${new Date(r.startsAt).toLocaleDateString()}–${new Date(r.endsAt).toLocaleDateString()}`)
              .join(' · ')}
            {bookedRanges.length > 3 ? '…' : ''}
          </p>
        ) : null}
        {feedback}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`enquiry-${offer.id}`} className="sc-label !text-[13px]">{t.messageToSeller}</label>
        <textarea
          id={`enquiry-${offer.id}`}
          className="sc-input min-h-[52px]"
          rows={2}
          value={enquiryText}
          onChange={(e) => setEnquiryText(e.target.value)}
          placeholder={t.enquiryPlaceholder}
        />
      </div>
      <button type="button" className="sc-btn-primary w-full sm:w-auto sm:px-8" onClick={enquire} disabled={busy}>
        {busy ? '…' : t.sendEnquiry}
      </button>
      {conversationId ? (
        <p>
          <Link
            href={`/messages/${conversationId}`}
            className="text-sm font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
          >
            {t.openConversation}
          </Link>
        </p>
      ) : null}
      {feedback}
    </div>
  );
}

/** Fire-and-forget view recording for signed-in visitors (recently viewed). */
export function ViewRecorder({ listingId }: { listingId: string }) {
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    void api.recordView(token, listingId).catch(() => undefined);
  }, [listingId]);
  return null;
}
