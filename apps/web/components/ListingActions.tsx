'use client';

/**
 * Per-offer actions (SPEC §4.2/§4.3, Directive §4.5): managed-booking offers
 * check live availability first (reserved ranges from the API), validate the
 * chosen dates client-side for feedback, then place a hold — the SERVER
 * still enforces overlap inside its transaction, so UI checks are UX only.
 * Enquiry/deal offers get an enquiry form. Hidden listings are disabled;
 * the API re-checks visibility regardless (§3.2).
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, type ApiOffer } from '../lib/api';
import { getToken } from '../lib/session';
import { toast } from './Toast';
import type { Locale } from '../lib/i18n';

function newKey(): string {
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const COPY = {
  en: {
    signInFirst: 'Please sign in first (demo: zuhura@spacecadet.example / demo-password-123).',
    holdPlaced: (total: string, cur: string) => `Hold placed — total ${total} ${cur}. Creating payment intent…`,
    intentCreated: (id: string, status: string) => `Payment intent ${id} created (${status}). In production a provider checkout opens here; the sandbox webhook confirms payment and the booking server-side.`,
    enquirySent: 'Enquiry sent. The seller’s team will respond in My SpaceCadet.',
    checking: 'Checking availability…',
    taken: 'Those dates overlap an existing reservation. Pick different dates.',
    available: 'Dates look free — the server confirms on hold.',
  },
  sw: {
    signInFirst: 'Tafadhali ingia kwanza.',
    holdPlaced: (total: string, cur: string) => `Nafasi imewekwa — jumla ${total} ${cur}. Inaunda agizo la malipo…`,
    intentCreated: (id: string, status: string) => `Agizo la malipo ${id} limeundwa (${status}).`,
    enquirySent: 'Swali limetumwa. Timu ya muuzaji itajibu katika SpaceCadet Yangu.',
    checking: 'Inakagua upatikanaji…',
    taken: 'Tarehe hizo zinagongana na nafasi iliyopo. Chagua tarehe nyingine.',
    available: 'Tarehe zinaonekana wazi — seva itathibitisha wakati wa kuhifadhi.',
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
  const [startsAt, setStartsAt] = useState('2026-12-24T14:00');
  const [endsAt, setEndsAt] = useState('2026-12-26T11:00');
  const [enquiryText, setEnquiryText] = useState('');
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
      await api.createEnquiry(tk, offer.id, enquiryText || undefined);
      setMessage(t.enquirySent);
      toast('success', t.enquirySent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send enquiry');
    } finally {
      setBusy(false);
    }
  }

  if (!available) {
    return <button type="button" disabled className="sc-btn-primary">{locale === 'sw' ? 'Haipatikani' : 'Unavailable'}</button>;
  }

  if (offer.transactionMode === 'managed_booking') {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold">
            {locale === 'sw' ? 'Kuanzia' : 'From'}
            <input
              type="datetime-local"
              className="sc-input mt-1"
              value={startsAt}
              onChange={(e) => { setStartsAt(e.target.value); setAvailState('idle'); }}
              aria-label="Booking start"
            />
          </label>
          <label className="text-xs font-semibold">
            {locale === 'sw' ? 'Mpaka' : 'To'}
            <input
              type="datetime-local"
              className="sc-input mt-1"
              value={endsAt}
              onChange={(e) => { setEndsAt(e.target.value); setAvailState('idle'); }}
              aria-label="Booking end"
            />
          </label>
          <button
            type="button"
            className="sc-btn-ghost"
            onClick={() => void checkAvailability()}
            disabled={availState === 'checking'}
          >
            {availState === 'checking' ? t.checking : locale === 'sw' ? 'Kagua upatikanaji' : 'Check availability'}
          </button>
          <button type="button" className="sc-btn-primary" onClick={book} disabled={busy}>
            {busy ? '…' : locale === 'sw' ? 'Weka nafasi na lipa' : 'Hold & pay'}
          </button>
        </div>
        {availState === 'free' ? <p className="max-w-md text-sm text-emerald-800" role="status">{t.available}</p> : null}
        {availState === 'taken' && !error ? <p className="max-w-md text-sm text-amber-800" role="alert">{t.taken}</p> : null}
        {bookedRanges.length > 0 ? (
          <p className="max-w-md text-xs text-slate-500">
            {locale === 'sw' ? 'Tarehe zilizookwa:' : 'Reserved dates:'}{' '}
            {bookedRanges
              .slice(0, 3)
              .map((r) => `${new Date(r.startsAt).toLocaleDateString()}–${new Date(r.endsAt).toLocaleDateString()}`)
              .join(' · ')}
            {bookedRanges.length > 3 ? '…' : ''}
          </p>
        ) : null}
        {message ? <p className="max-w-md text-sm text-emerald-800" role="status">{message}</p> : null}
        {error ? <p className="max-w-md text-sm text-red-700" role="alert">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold">
          {locale === 'sw' ? 'Ujumbe kwa muuzaji' : 'Message to seller'}
          <input
            type="text"
            className="sc-input mt-1 min-w-56"
            value={enquiryText}
            onChange={(e) => setEnquiryText(e.target.value)}
            placeholder={locale === 'sw' ? 'Ningependa kutembelea…' : 'I’d like to view this…'}
            aria-label="Enquiry message"
          />
        </label>
        <button type="button" className="sc-btn-primary" onClick={enquire} disabled={busy}>
          {busy ? '…' : locale === 'sw' ? 'Tuma swali' : 'Send enquiry'}
        </button>
      </div>
      {message ? <p className="max-w-md text-sm text-emerald-800" role="status">{message}</p> : null}
      {error ? <p className="max-w-md text-sm text-red-700" role="alert">{error}</p> : null}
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
