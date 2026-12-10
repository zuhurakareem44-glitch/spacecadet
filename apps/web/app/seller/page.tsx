'use client';

/**
 * Seller dashboard (Directive §4.4): my listings by status, stats, bookings,
 * enquiries — strictly own-party scoped by the API. Listing actions
 * (submit/publish/pause) call the real lifecycle endpoints.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, formatPrice, type ListingSummary } from '../../lib/api';
import { getSessionUser, getToken } from '../../lib/session';
import { EmptyState, ListingSkeletonGrid } from '../../components/States';
import { toast, Toaster } from '../../components/Toast';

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

export default function SellerDashboardPage() {
  const router = useRouter();
  const [token] = useState(() => getToken());
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [stats, setStats] = useState<{ totalListings: number; listingsByStatus: Record<string, number>; activeBookings: number; completedBookings: number; openEnquiries: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const user = getSessionUser();

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [mine, s] = await Promise.all([
        api.myListings(token).catch(() => [] as ListingSummary[]),
        api.sellerStats(token).catch(() => null),
      ]);
      setListings(mine);
      setStats(s);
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
        const [mine, s] = await Promise.all([
          api.myListings(token).catch(() => [] as ListingSummary[]),
          api.sellerStats(token).catch(() => null),
        ]);
        if (cancelled) return;
        setListings(mine);
        setStats(s);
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
      toast('error', err instanceof Error ? err.message : 'Action failed');
    }
  }

  if (!token || !user) return null;

  return (
    <div className="space-y-8">
      <Toaster />
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0b2a4a]">Seller dashboard</h1>
          <p className="text-sm text-slate-600">{user.displayName} · your listings only — other sellers’ data is never visible here.</p>
        </div>
        <Link href="/sell/new" className="sc-btn-primary ml-auto">+ New listing</Link>
      </div>

      {error ? (
        <p className="sc-card border-red-200 bg-red-50 p-4 text-red-800" role="alert">{error}</p>
      ) : null}

      {stats ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Your performance">
          {[
            { label: 'Total listings', value: stats.totalListings },
            { label: 'Published', value: stats.listingsByStatus['published'] ?? 0 },
            { label: 'In review', value: (stats.listingsByStatus['submitted'] ?? 0) + (stats.listingsByStatus['under_review'] ?? 0) },
            { label: 'Active bookings', value: stats.activeBookings },
            { label: 'Open enquiries', value: stats.openEnquiries },
          ].map((s) => (
            <div key={s.label} className="sc-card p-4 text-center">
              <p className="text-2xl font-extrabold text-[#0b2a4a]">{s.value}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{s.label}</p>
            </div>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="mine-heading">
        <h2 id="mine-heading" className="font-semibold text-[#0b2a4a]">Your listings</h2>
        {loading ? (
          <div className="mt-4"><ListingSkeletonGrid count={3} /></div>
        ) : listings.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No listings yet"
              hint="Create your first listing — it takes a few minutes and goes through a quick accuracy review before publishing."
              actionLabel="Create a listing"
              actionHref="/sell/new"
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {listings.map((l) => {
              const offer = l.offers[0];
              return (
                <li key={l.id} className="sc-card flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-52 flex-1">
                    <Link href={`/listings/${l.slug ?? l.id}`} className="font-semibold text-[#0b2a4a] hover:text-[#0e7c7b]">
                      {l.title}
                    </Link>
                    <p className="text-sm capitalize text-slate-600">
                      <span className="sc-badge sc-badge-status mr-2">{STATUS_LABELS[l.status] ?? l.status}</span>
                      {l.categorySlug.replace(/-/g, ' ')}
                      {offer ? ` · ${formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {l.status === 'draft' ? (
                      <button type="button" className="sc-btn-ghost !min-h-9 text-sm" onClick={() => void act(l.id, 'submit')}>Submit for review</button>
                    ) : null}
                    {l.status === 'under_review' || l.status === 'submitted' ? (
                      <button type="button" className="sc-btn-primary !min-h-9 text-sm" onClick={() => void act(l.id, 'publish')}>Publish</button>
                    ) : null}
                    {l.status === 'published' ? (
                      <button type="button" className="sc-btn-ghost !min-h-9 text-sm" onClick={() => void act(l.id, 'pause')}>Pause</button>
                    ) : null}
                    <Link href={`/listings/${l.slug ?? l.id}`} className="sc-btn-ghost !min-h-9 text-sm">Preview</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
