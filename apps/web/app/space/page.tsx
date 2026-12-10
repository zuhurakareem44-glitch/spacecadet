'use client';

/**
 * My SpaceCadet — customer workspace (SPEC §18.3, Directive §4.3):
 * bookings with live status, enquiries & conversations, deals, saved
 * listings, recently viewed. Statuses come from the server — never invented.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, formatPrice, type BookingSummary, type ListingSummary } from '../../lib/api';
import { getSessionUser, getToken } from '../../lib/session';
import { ListingCard } from '../../components/ListingCard';
import { ListingSkeletonGrid } from '../../components/States';
import { Toaster } from '../../components/Toast';

interface EnquiryRow {
  id?: string;
  status?: string;
  message?: string | null;
  createdAt?: string;
}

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

  if (!token || !user) return null;

  return (
    <div className="space-y-10">
      <Toaster />
      <div>
        <h1 className="text-2xl font-bold text-[#0b2a4a]">My SpaceCadet</h1>
        <p className="text-sm text-slate-600">
          Signed in as {user.displayName} ({user.email}) · Customer workspace
        </p>
      </div>

      {error ? <p className="sc-card border-red-200 bg-red-50 p-4 text-red-800" role="alert">{error}</p> : null}

      <section aria-labelledby="saved-heading">
        <h2 id="saved-heading" className="font-semibold text-[#0b2a4a]">Saved listings</h2>
        {loading ? (
          <div className="mt-3"><ListingSkeletonGrid count={3} /></div>
        ) : saved.length === 0 ? (
          <p className="sc-card mt-3 p-5 text-slate-700">Nothing saved yet — tap ♡ Save on any listing to keep it here.</p>
        ) : (
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {saved.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        )}
      </section>

      <section aria-labelledby="bookings-heading">
        <h2 id="bookings-heading" className="font-semibold text-[#0b2a4a]">Your bookings</h2>
        {loading ? null : bookings.length === 0 ? (
          <div className="sc-card mt-3 p-5">
            <p className="text-slate-700">No bookings yet. Holds appear here with live status and price snapshots.</p>
            <Link href="/listings?transactionMode=managed_booking" className="mt-2 inline-block font-semibold text-[#0e7c7b] hover:underline">Browse bookable stays &amp; hires →</Link>
          </div>
        ) : (
          <ul className="mt-3 space-y-3">
            {bookings.map((b) => (
              <li key={b.id} className="sc-card flex flex-wrap items-center gap-3 p-4">
                <div>
                  <p className="font-semibold capitalize">{b.status.replace(/_/g, ' ')}</p>
                  <p className="text-sm text-slate-600">
                    {new Date(b.startsAt).toLocaleDateString()} → {new Date(b.endsAt).toLocaleDateString()}
                  </p>
                </div>
                <p className="ml-auto font-bold text-[#0b2a4a]">
                  {formatPrice(b.totalMinor, b.currency as never, 'total')}
                </p>
                <span className="text-xs text-slate-500">#{b.id.slice(0, 8)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="enquiries-heading">
          <h2 id="enquiries-heading" className="font-semibold text-[#0b2a4a]">Enquiries &amp; conversations</h2>
          {loading ? null : enquiries.length === 0 ? (
            <p className="sc-card mt-3 p-5 text-slate-700">No enquiries yet. Send one from any listing — sellers respond here.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {enquiries.map((e, i) => (
                <li key={e.id ?? i} className="sc-card p-4">
                  <p className="font-medium capitalize">{String(e.status ?? 'new').replace(/_/g, ' ')}</p>
                  <p className="text-sm text-slate-600">{e.message ?? 'No message'}</p>
                  {e.createdAt ? <p className="mt-1 text-xs text-slate-400">{new Date(e.createdAt).toLocaleString()}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="deals-heading">
          <h2 id="deals-heading" className="font-semibold text-[#0b2a4a]">Deals in progress</h2>
          {loading ? null : deals.length === 0 ? (
            <p className="sc-card mt-3 p-5 text-slate-700">
              No deals yet. Accepted offers for land, property and vehicle sales are tracked here —
              a deal records agreed terms; it never claims funds moved or ownership transferred.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {deals.map((d, i) => (
                <li key={String(d['id'] ?? i)} className="sc-card p-4">
                  <p className="font-medium capitalize">{String(d['status'] ?? '').replace(/_/g, ' ')}</p>
                  <p className="text-sm text-slate-600">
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
          <h2 id="recent-heading" className="font-semibold text-[#0b2a4a]">Recently viewed</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recent.slice(0, 6).map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        </section>
      ) : null}
    </div>
  );
}
