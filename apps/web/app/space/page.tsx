'use client';

/**
 * My SpaceCadet — customer workspace: saved listings, bookings with live
 * status, enquiries & deals, recently viewed. Statuses come from the
 * server — never invented. Calm and task-oriented; no charts a customer
 * doesn't need.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, formatPrice, type BookingSummary, type ListingSummary } from '../../lib/api';
import { getSessionUser, getToken } from '../../lib/session';
import { ListingCard } from '../../components/ListingCard';
import { ListingSkeletonGrid } from '../../components/States';
import { toast, Toaster } from '../../components/Toast';
import { SaveButton } from '../../components/SaveButton';
import { IconAlert, IconCalendar, IconInbox, IconSettings, IconTag } from '../../components/icons';

interface EnquiryRow {
  id?: string;
  status?: string;
  message?: string | null;
  createdAt?: string;
}

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('confirm') || s.includes('complete') || s.includes('paid')) return 'sc-badge-success';
  if (s.includes('pending') || s.includes('hold') || s.includes('review')) return 'sc-badge-warning';
  if (s.includes('cancel') || s.includes('reject') || s.includes('fail')) return 'sc-badge-danger';
  return 'sc-badge-status';
}

/** Statuses the customer can still cancel from (mirrors the server state machine). */
const CANCELLABLE_BOOKING_STATUSES = new Set([
  'draft',
  'held',
  'pending_payment',
  'confirmed',
  'disputed',
]);

export default function SpacePage() {
  const router = useRouter();
  const [token] = useState(() => getToken());
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRow[]>([]);
  const [deals, setDeals] = useState<Array<Record<string, unknown>>>([]);
  const [saved, setSaved] = useState<ListingSummary[]>([]);
  const [recent, setRecent] = useState<ListingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const user = getSessionUser();

  useEffect(() => {
    if (!token) {
      router.replace('/login');
      return;
    }
    (async () => {
      try {
        const [b, e, d, s, r] = await Promise.all([
          api.myBookings(token).catch(() => [] as BookingSummary[]),
          api.myEnquiries(token).catch(() => [] as EnquiryRow[]),
          api.myDeals(token).catch(() => [] as Array<Record<string, unknown>>),
          api.mySaved(token).catch(() => [] as ListingSummary[]),
          api.myRecent(token).catch(() => [] as ListingSummary[]),
        ]);
        setBookings(b);
        setEnquiries(e);
        setDeals(d);
        setSaved(s);
        setRecent(r);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load your workspace');
      } finally {
        setLoading(false);
      }
    })();
  }, [token, router]);

  async function cancelBooking(bookingId: string) {
    if (!token) return;
    setCancellingId(bookingId);
    try {
      const res = await api.cancelBooking(token, bookingId);
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: res.status } : b)),
      );
      setConfirmCancelId(null);
      toast('success', 'Booking cancelled. The held dates are released.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not cancel this booking');
    } finally {
      setCancellingId(null);
    }
  }

  if (!token || !user) return null;

  const firstName = user.displayName.split(' ')[0];

  return (
    <div className="space-y-10">
      <Toaster />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-sc-neutral-900">
            Karibu, {firstName}
          </h1>
          <p className="mt-1.5 text-[15px] text-sc-neutral-600">
            {user.displayName} ({user.email}) · Your bookings, enquiries and saved listings in one place.
          </p>
        </div>
        <Link href="/settings" className="sc-btn-ghost !min-h-11 !px-4 text-sm">
          <IconSettings size={16} aria-hidden="true" />
          Settings
        </Link>
      </div>

      {error ? (
        <p className="flex items-start gap-2 border border-sc-danger/30 bg-sc-danger-soft px-4 py-3 text-sm leading-relaxed text-sc-danger" role="alert">
          <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      <section aria-labelledby="saved-heading" id="saved">
        <h2 id="saved-heading" className="font-display text-xl font-bold text-sc-neutral-900">Saved listings</h2>
        {loading ? (
          <div className="mt-4"><ListingSkeletonGrid count={3} /></div>
        ) : saved.length === 0 ? (
          <div className="sc-card mt-3 px-6 py-8 text-center">
            <p className="text-[15px] text-sc-neutral-700">Nothing saved yet. Tap the heart on any listing to keep it here.</p>
            <Link href="/listings" className="sc-btn-primary mt-4">Browse listings</Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {saved.map((l) => (
              <ListingCard
                key={l.id}
                listing={l}
                saveButton={
                  <SaveButton
                    listingId={l.id}
                    initialSaved
                    labels={{ save: 'Save', saved: 'Saved', signInFirst: 'Please sign in first' }}
                    onToggle={(isSaved) => {
                      if (!isSaved) setSaved((prev) => prev.filter((s) => s.id !== l.id));
                    }}
                  />
                }
              />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="bookings-heading">
        <h2 id="bookings-heading" className="flex items-center gap-2.5 font-display text-xl font-bold text-sc-neutral-900">
          <span className="flex h-8 w-8 items-center justify-center border border-sc-neutral-200 bg-sc-success-soft text-sc-success" aria-hidden="true">
            <IconCalendar size={16} />
          </span>
          Your bookings
        </h2>
        {loading ? null : bookings.length === 0 ? (
          <div className="sc-card mt-3 px-6 py-8">
            <p className="text-[15px] text-sc-neutral-700">No bookings yet. Holds appear here with live status and price snapshots.</p>
            <Link href="/listings?transactionMode=managed_booking" className="mt-2 inline-block font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
              Browse bookable stays &amp; hires →
            </Link>
          </div>
        ) : (
          <ul className="mt-3 space-y-3">
            {bookings.map((b) => (
              <li key={b.id} className="sc-card sc-card-hover flex flex-wrap items-center gap-3 p-4 sm:p-5">
                <div>
                  <span className={`sc-badge ${statusBadgeClass(b.status)} capitalize`}>
                    {b.status.replace(/_/g, ' ')}
                  </span>
                  <p className="tnum mt-1.5 text-sm text-sc-neutral-600">
                    {new Date(b.startsAt).toLocaleDateString()} → {new Date(b.endsAt).toLocaleDateString()}
                  </p>
                </div>
                <p className="tnum ml-auto text-lg font-bold text-sc-neutral-900">
                  {formatPrice(b.totalMinor, b.currency as never, 'total')}
                </p>
                <span className="w-full text-xs text-sc-neutral-400 sm:w-auto">#{b.id.slice(0, 8)}</span>
                {CANCELLABLE_BOOKING_STATUSES.has(b.status) ? (
                  confirmCancelId === b.id ? (
                    <span className="flex w-full flex-wrap items-center gap-2 sm:w-auto" role="alertdialog" aria-label="Confirm cancelling this booking">
                      <span className="text-sm text-sc-neutral-700">Cancel this booking?</span>
                      <button
                        type="button"
                        className="sc-btn-danger !min-h-11 !px-4 text-sm"
                        onClick={() => void cancelBooking(b.id)}
                        disabled={cancellingId === b.id}
                        aria-busy={cancellingId === b.id}
                      >
                        {cancellingId === b.id ? 'Cancelling…' : 'Yes, cancel booking'}
                      </button>
                      <button
                        type="button"
                        className="sc-btn-ghost !min-h-11 !px-4 text-sm"
                        onClick={() => setConfirmCancelId(null)}
                        disabled={cancellingId === b.id}
                      >
                        Keep booking
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="sc-btn-ghost !min-h-11 !px-4 text-sm !text-sc-danger hover:!bg-sc-danger-soft"
                      onClick={() => setConfirmCancelId(b.id)}
                      aria-label={`Cancel booking ${b.id.slice(0, 8)}`}
                    >
                      Cancel booking
                    </button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="enquiries-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="enquiries-heading" className="font-display text-xl font-bold text-sc-neutral-900">Messages &amp; enquiries</h2>
            <Link href="/messages" className="sc-btn-ghost !min-h-11 !px-4 text-sm">
              <IconInbox size={16} aria-hidden="true" />
              Open inbox
            </Link>
          </div>
          {loading ? null : enquiries.length === 0 ? (
            <p className="sc-card mt-3 px-5 py-6 text-[15px] leading-relaxed text-sc-neutral-700">
              No enquiries yet. Send one from any listing — the conversation opens in your inbox and sellers reply there.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {enquiries.map((e, i) => (
                <li key={e.id ?? i} className="sc-card p-5">
                  <span className={`sc-badge ${statusBadgeClass(String(e.status ?? 'new'))} capitalize`}>
                    {String(e.status ?? 'new').replace(/_/g, ' ')}
                  </span>
                  <p className="mt-2 text-[15px] text-sc-neutral-700">{e.message ?? 'No message'}</p>
                  {e.createdAt ? <p className="mt-1.5 text-xs text-sc-neutral-400">{new Date(e.createdAt).toLocaleString()}</p> : null}
                  <Link
                    href="/messages"
                    className="mt-2.5 inline-block text-sm font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
                  >
                    Reply in Messages →
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="deals-heading">
          <h2 id="deals-heading" className="flex items-center gap-2.5 font-display text-xl font-bold text-sc-neutral-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest" aria-hidden="true">
              <IconTag size={16} />
            </span>
            Deals in progress
          </h2>
          {loading ? null : deals.length === 0 ? (
            <p className="sc-card mt-3 px-5 py-6 text-[15px] leading-relaxed text-sc-neutral-700">
              No deals yet. Accepted offers for land, property and vehicle sales are tracked here —
              a deal records agreed terms; it never claims funds moved or ownership transferred.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {deals.map((d, i) => (
                <li key={String(d['id'] ?? i)} className="sc-card p-5">
                  <span className={`sc-badge ${statusBadgeClass(String(d['status'] ?? ''))} capitalize`}>
                    {String(d['status'] ?? '').replace(/_/g, ' ')}
                  </span>
                  <p className="tnum mt-2 text-[15px] text-sc-neutral-700">
                    {d['acceptedAmountMinor'] ? `${String(d['acceptedAmountMinor'])} ${String(d['acceptedCurrency'] ?? '')}` : 'Terms snapshot pending'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {!loading && recent.length > 0 ? (
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="font-display text-xl font-bold text-sc-neutral-900">Recently viewed</h2>
          <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {recent.slice(0, 6).map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        </section>
      ) : null}
    </div>
  );
}
