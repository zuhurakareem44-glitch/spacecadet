'use client';

/**
 * Per-offer actions (SPEC §4.2/§4.3): managed-booking offers get a hold +
 * sandbox payment flow; enquiry/deal offers get an enquiry form. Hidden
 * listings render disabled — the API re-checks visibility regardless (§3.2).
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, type ApiOffer } from '../lib/api';
import { getToken } from '../lib/session';

function newKey(): string {
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ListingActions({
  offer,
  listingStatus,
}: {
  offer: ApiOffer;
  listingStatus: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState('2026-12-24T14:00:00');
  const [endsAt, setEndsAt] = useState('2026-12-26T11:00:00');
  const [enquiryText, setEnquiryText] = useState('');

  const token = getToken();
  const available = listingStatus === 'published';

  async function requireSignIn(): Promise<string | null> {
    if (!token) {
      setError('Please sign in first (demo: seller@spacecadet.example / zuhura@spacecadet.example).');
      router.push('/login');
      return null;
    }
    return token;
  }

  async function book() {
    const t = await requireSignIn();
    if (!t) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const hold = await api.placeHold(
        t,
        offer.id,
        {
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
        },
        newKey(),
      );
      setMessage(`Hold placed (${hold.status}) — total ${hold.totalMinor} ${hold.currency}. Creating payment intent…`);
      const intent = await api.createPaymentIntent(t, hold.id, newKey());
      setMessage(
        `Payment intent ${intent.id} created (${intent.status}). In production a provider checkout would open here; the sandbox webhook confirms payment and the booking server-side.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place hold');
    } finally {
      setBusy(false);
    }
  }

  async function enquire() {
    const t = await requireSignIn();
    if (!t) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.createEnquiry(t, offer.id, enquiryText || undefined);
      setMessage(`Enquiry sent (${(res as { status?: string }).status ?? 'created'}). The seller’s team will respond in My SpaceCadet.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send enquiry');
    } finally {
      setBusy(false);
    }
  }

  if (!available) {
    return <button type="button" disabled className="sc-btn-primary">Unavailable</button>;
  }

  if (offer.transactionMode === 'managed_booking') {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold">
            From
            <input type="datetime-local" className="sc-input mt-1" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} aria-label="Booking start" />
          </label>
          <label className="text-xs font-semibold">
            To
            <input type="datetime-local" className="sc-input mt-1" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} aria-label="Booking end" />
          </label>
          <button type="button" className="sc-btn-primary" onClick={book} disabled={busy}>
            {busy ? 'Placing hold…' : 'Hold & pay'}
          </button>
        </div>
        {message ? <p className="max-w-md text-sm text-emerald-800" role="status">{message}</p> : null}
        {error ? <p className="max-w-md text-sm text-red-700" role="alert">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold">
          Message to seller
          <input
            type="text"
            className="sc-input mt-1 min-w-56"
            value={enquiryText}
            onChange={(e) => setEnquiryText(e.target.value)}
            placeholder="I'd like to view this…"
            aria-label="Enquiry message"
          />
        </label>
        <button type="button" className="sc-btn-primary" onClick={enquire} disabled={busy}>
          {busy ? 'Sending…' : offer.negotiationEnabled ? 'Enquire / make offer' : 'Send enquiry'}
        </button>
      </div>
      {message ? <p className="max-w-md text-sm text-emerald-800" role="status">{message}</p> : null}
      {error ? <p className="max-w-md text-sm text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}
