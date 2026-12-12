'use client';

/**
 * Seller dashboard: concise summary metrics and actionable listing rows,
 * strictly own-party scoped by the API. Listing lifecycle actions
 * (submit/publish/pause) call the real endpoints. A seller should find
 * the next required action immediately.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, formatPrice, type BookingSummary, type ListingSummary, type OrgParty } from '../../lib/api';
import { getSessionUser, getToken } from '../../lib/session';
import { EmptyState, ListingSkeletonGrid } from '../../components/States';
import { toast, Toaster } from '../../components/Toast';
import { OrganizationForm } from '../../components/OrganizationForm';
import { IconAlert, IconBuilding, IconPlus, IconUser } from '../../components/icons';

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  published: 'Published',
  paused: 'Paused',
  moderation_hold: 'Hidden by moderation',
  rejected: 'Rejected',
  expired: 'Expired',
};

function statusBadgeClass(status: string): string {
  if (status === 'published') return 'sc-badge-success';
  if (status === 'draft') return 'sc-badge-status';
  if (status === 'submitted' || status === 'under_review') return 'sc-badge-warning';
  if (status === 'moderation_hold' || status === 'rejected') return 'sc-badge-danger';
  return 'sc-badge-status';
}

function bookingBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('confirm') || s.includes('complete')) return 'sc-badge-success';
  if (s.includes('pending') || s.includes('hold') || s.includes('review')) return 'sc-badge-warning';
  if (s.includes('cancel') || s.includes('reject') || s.includes('fail')) return 'sc-badge-danger';
  return 'sc-badge-status';
}

/** Statuses a booking can still be cancelled from (mirrors the server). */
const CANCELLABLE_BOOKING_STATUSES = new Set(['draft', 'held', 'pending_payment', 'confirmed', 'disputed']);

export default function SellerDashboardPage() {
  const router = useRouter();
  const [token] = useState(() => getToken());
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [sellerBookings, setSellerBookings] = useState<BookingSummary[]>([]);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [confirmCancelBookingId, setConfirmCancelBookingId] = useState<string | null>(null);
  const [parties, setParties] = useState<OrgParty[]>([]);
  const [stats, setStats] = useState<{ totalListings: number; listingsByStatus: Record<string, number>; activeBookings: number; completedBookings: number; openEnquiries: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const user = getSessionUser();

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [mine, s, orgs, bookings] = await Promise.all([
        api.myListings(token).catch(() => [] as ListingSummary[]),
        api.sellerStats(token).catch(() => null),
        api.myOrganizations(token).catch(() => [] as OrgParty[]),
        api.sellerBookings(token).catch(() => [] as BookingSummary[]),
      ]);
      setListings(mine);
      setSellerBookings(bookings);
      setStats(s);
      setParties(orgs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your dashboard');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) {
      router.replace('/login');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [mine, s, orgs, bookings] = await Promise.all([
          api.myListings(token).catch(() => [] as ListingSummary[]),
          api.sellerStats(token).catch(() => null),
          api.myOrganizations(token).catch(() => [] as OrgParty[]),
          api.sellerBookings(token).catch(() => [] as BookingSummary[]),
        ]);
        if (cancelled) return;
        setListings(mine);
        setSellerBookings(bookings);
        setStats(s);
        setParties(orgs);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load your dashboard');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  async function act(listingId: string, action: 'submit' | 'publish' | 'pause') {
    if (!token) return;
    try {
      await api.listingAction(token, listingId, action);
      toast('success', `Listing ${action === 'submit' ? 'submitted for review' : action === 'publish' ? 'published' : 'paused'}.`);
      await load();
    } catch (err) {
      toast(
        'error',
        err instanceof Error
          ? err.message.includes('awaiting admin approval')
            ? 'This listing is awaiting admin approval — a SpaceCadet administrator will publish it.'
            : err.message
          : 'Action failed',
      );
    }
  }

  /** Cancel a booking on one of my listings (server derives the seller side). */
  async function cancelSellerBooking(bookingId: string) {
    if (!token) return;
    setCancellingBookingId(bookingId);
    try {
      const res = await api.cancelBooking(token, bookingId);
      setSellerBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: res.status } : b)),
      );
      setConfirmCancelBookingId(null);
      toast('success', 'Booking cancelled as seller. The customer is notified.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not cancel this booking');
    } finally {
      setCancellingBookingId(null);
    }
  }

  if (!token || !user) return null;

  return (
    <div className="space-y-8">
      <Toaster />
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <p className="text-sm font-semibold text-sc-brand-forest">Seller workspace</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Seller dashboard</h1>
          <p className="mt-1 text-[15px] text-sc-neutral-600">{user.displayName}. Only your own listings appear here.</p>
        </div>
        <Link href="/sell/new" className="sc-btn-primary ml-auto">
          <IconPlus size={17} aria-hidden="true" />
          New listing
        </Link>
      </div>

      {error ? (
        <p className="flex items-start gap-2 border border-sc-danger/30 bg-sc-danger-soft px-4 py-3 text-sm leading-relaxed text-sc-danger" role="alert">
          <IconAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      {/* Parties you represent: personal account plus organizations. */}
      <section aria-labelledby="parties-heading" className="sc-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="parties-heading" className="font-display text-lg font-bold text-sc-neutral-900">
            You are listing as
          </h2>
          <OrganizationForm
            onCreated={(party) => {
              setParties((prev) => [...prev.filter((p) => p.id !== party.id), party]);
              toast('success', `“${party.displayName}” added. It is available when you create a listing.`);
            }}
          />
        </div>
        {parties.length > 0 ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {parties.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border border-sc-neutral-200 px-4 py-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest"
                  aria-hidden="true"
                >
                  {p.kind === 'individual' ? <IconUser size={18} /> : <IconBuilding size={18} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-sc-neutral-900">{p.displayName}</span>
                  <span className="block text-xs capitalize text-sc-neutral-500">
                    {p.kind === 'individual' ? 'Personal account' : `Organization · ${p.role}`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-sc-neutral-600">
            No listing parties loaded yet. Create an organization, or sign out and back in to refresh your account.
          </p>
        )}
      </section>

      {stats ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Your performance">
          {[
            { label: 'Total listings', value: stats.totalListings },
            { label: 'Published', value: stats.listingsByStatus['published'] ?? 0 },
            { label: 'In review', value: (stats.listingsByStatus['submitted'] ?? 0) + (stats.listingsByStatus['under_review'] ?? 0) },
            { label: 'Active bookings', value: stats.activeBookings },
            { label: 'Open enquiries', value: stats.openEnquiries },
          ].map((s) => (
            <div key={s.label} className="sc-card border-t-2 !border-t-sc-brand-emerald px-4 py-5 text-center">
              <p className="tnum font-display text-3xl font-extrabold text-sc-neutral-900">{s.value}</p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-sc-neutral-500">{s.label}</p>
            </div>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="mine-heading">
        <h2 id="mine-heading" className="font-display text-xl font-bold text-sc-neutral-900">Your listings</h2>
        {loading ? (
          <div className="mt-4"><ListingSkeletonGrid count={3} /></div>
        ) : listings.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No listings yet"
              hint="Create your first listing. It takes a few minutes and passes a quick accuracy review before publishing."
              actionLabel="Create a listing"
              actionHref="/sell/new"
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {listings.map((l) => {
              const offer = l.offers[0];
              return (
                <li key={l.id} className="sc-card flex flex-wrap items-center gap-3 p-4 sm:p-5">
                  <div className="min-w-52 flex-1">
                    <Link href={`/listings/${l.slug ?? l.id}`} className="font-semibold text-sc-neutral-900 hover:text-sc-neutral-700 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
                      {l.title}
                    </Link>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-sc-neutral-600">
                      <span className={`sc-badge ${statusBadgeClass(l.status)}`}>
                        {STATUS_LABELS[l.status] ?? l.status}
                      </span>
                      <span className="capitalize">{l.categorySlug.replace(/-/g, ' ')}</span>
                      {offer ? (
                        <span className="tnum font-semibold text-sc-neutral-800">
                          {formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {l.status === 'draft' ? (
                      <button type="button" className="sc-btn-ghost !min-h-11 !px-4 text-sm" onClick={() => void act(l.id, 'submit')}>Submit for review</button>
                    ) : null}
                    {l.status === 'under_review' || l.status === 'submitted' ? (
                      <span className="sc-badge sc-badge-warning" role="status">Awaiting admin approval</span>
                    ) : null}
                    {l.status === 'published' ? (
                      <button type="button" className="sc-btn-ghost !min-h-11 !px-4 text-sm" onClick={() => void act(l.id, 'pause')}>Pause</button>
                    ) : null}
                    <Link href={`/listings/${l.slug ?? l.id}`} className="sc-btn-ghost !min-h-11 !px-4 text-sm">Preview</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="seller-bookings-heading">
        <h2 id="seller-bookings-heading" className="font-display text-xl font-bold text-sc-neutral-900">
          Bookings on your listings
        </h2>
        {loading ? null : sellerBookings.length === 0 ? (
          <p className="sc-card mt-3 px-5 py-6 text-[15px] leading-relaxed text-sc-neutral-700">
            No bookings on your listings yet. Holds and confirmed bookings appear here with live status.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {sellerBookings.map((b) => (
              <li key={b.id} className="sc-card flex flex-wrap items-center gap-3 p-4 sm:p-5">
                <div>
                  <span className={`sc-badge ${bookingBadgeClass(b.status)} capitalize`}>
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
                  confirmCancelBookingId === b.id ? (
                    <span className="flex w-full flex-wrap items-center gap-2 sm:w-auto" role="alertdialog" aria-label="Confirm cancelling this booking">
                      <span className="text-sm text-sc-neutral-700">Cancel this booking?</span>
                      <button
                        type="button"
                        className="sc-btn-danger !min-h-11 !px-4 text-sm"
                        onClick={() => void cancelSellerBooking(b.id)}
                        disabled={cancellingBookingId === b.id}
                        aria-busy={cancellingBookingId === b.id}
                      >
                        {cancellingBookingId === b.id ? 'Cancelling…' : 'Yes, cancel booking'}
                      </button>
                      <button
                        type="button"
                        className="sc-btn-ghost !min-h-11 !px-4 text-sm"
                        onClick={() => setConfirmCancelBookingId(null)}
                        disabled={cancellingBookingId === b.id}
                      >
                        Keep booking
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="sc-btn-ghost !min-h-11 !px-4 text-sm !text-sc-danger hover:!bg-sc-danger-soft"
                      onClick={() => setConfirmCancelBookingId(b.id)}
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
    </div>
  );
}
