/**
 * Public homepage (SPEC §18.2): category discovery + locality search.
 * Server-rendered from the public API; search form submits to /listings.
 */
import Link from 'next/link';
import { api, CATEGORY_LABELS } from '../lib/api';
import { ListingCard } from '../components/ListingCard';

export const dynamic = 'force-dynamic';

const CATEGORIES = [
  { slug: 'stays', blurb: 'Rooms, guesthouses and serviced apartments you can book online.' },
  { slug: 'residential-property', blurb: 'Homes to rent or buy, across Mwanza neighbourhoods.' },
  { slug: 'land', blurb: 'Residential and agricultural plots — viewings and offers tracked in-app.' },
  { slug: 'vehicles', blurb: 'Cars and vans for hire or sale, from trusted local suppliers.' },
  { slug: 'equipment', blurb: 'Construction and agricultural equipment rentals.' },
];

export default async function HomePage() {
  let listings: Awaited<ReturnType<typeof api.searchListings>>['items'] = [];
  let apiOnline = true;
  try {
    const result = await api.searchListings({ limit: 6 });
    listings = result.items;
  } catch {
    apiOnline = false;
  }

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[#0b2a4a] px-6 py-10 text-white">
        <h1 className="text-3xl font-extrabold md:text-4xl">Find it. Rent it. Buy it. Sell it.</h1>
        <p className="mt-2 max-w-2xl text-slate-200">
          SpaceCadet connects people in Mwanza with stays, homes, land, vehicles and equipment —
          with booked-online rentals where suppliers are approved, and tracked enquiries and
          offers for everything else.
        </p>
        <form action="/listings" method="get" className="mt-6 flex flex-col gap-3 sm:flex-row" role="search">
          <label className="sr-only" htmlFor="home-q">Search SpaceCadet</label>
          <input
            id="home-q"
            name="q"
            type="search"
            placeholder="Search stays, land, cars… (try “RAV4”)"
            className="sc-input flex-1 text-slate-900"
          />
          <select name="category" className="sc-input sm:w-52 text-slate-900" aria-label="Category">
            <option value="">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([slug, label]) => (
              <option key={slug} value={slug}>{label}</option>
            ))}
          </select>
          <button type="submit" className="sc-btn-primary">Search</button>
        </form>
        <p className="mt-3 text-sm text-slate-300">
          Public browsing needs no account. Prices show their unit (per night, per month, total) and currency.
        </p>
      </section>

      <section aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="text-xl font-bold text-[#0b2a4a]">Browse categories</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((cat) => (
            <Link key={cat.slug} href={`/listings?category=${cat.slug}`} className="sc-card p-5 hover:border-[#0e7c7b]">
              <h3 className="font-semibold text-[#0b2a4a]">{CATEGORY_LABELS[cat.slug] ?? cat.slug}</h3>
              <p className="mt-1 text-sm text-slate-600">{cat.blurb}</p>
            </Link>
          ))}
          <div className="sc-card bg-[#f6f1e7] p-5">
            <h3 className="font-semibold text-[#0b2a4a]">Selling or renting out?</h3>
            <p className="mt-1 text-sm text-slate-600">
              Create a listing once — it appears here and in the Android app. Managed booking is
              enabled for approved accommodation and vehicle suppliers.
            </p>
            <Link href="/login" className="mt-3 inline-block font-semibold text-[#0e7c7b] hover:underline">
              Sign in to list →
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="featured-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="featured-heading" className="text-xl font-bold text-[#0b2a4a]">Fresh listings in Mwanza</h2>
          <Link href="/listings" className="text-sm font-semibold text-[#0e7c7b] hover:underline">View all →</Link>
        </div>
        {!apiOnline ? (
          <div className="sc-card mt-4 border-red-200 bg-red-50 p-5" role="alert">
            <p className="font-semibold text-red-800">Marketplace data is unavailable right now.</p>
            <p className="text-sm text-red-700">The API could not be reached. Please retry shortly — we never show stale data as if it were live.</p>
          </div>
        ) : listings.length === 0 ? (
          <div className="sc-card mt-4 p-5">
            <p className="font-semibold">No published listings yet</p>
            <p className="text-sm text-slate-600">Seed the demo marketplace from the API (<code>POST /api/v1/demo/seed</code>) to see listings here.</p>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-3" aria-label="How SpaceCadet works">
        <div className="sc-card p-5">
          <h3 className="font-semibold text-[#0b2a4a]">1. Bookable stays & hires</h3>
          <p className="mt-1 text-sm text-slate-600">Approved stays and vehicle hires can be held and paid for online. Holds expire fairly — no double bookings.</p>
        </div>
        <div className="sc-card p-5">
          <h3 className="font-semibold text-[#0b2a4a]">2. Enquiries & viewings</h3>
          <p className="mt-1 text-sm text-slate-600">Land, property and sales run through enquiries, viewings and recorded offers — no surprise off-platform pressure.</p>
        </div>
        <div className="sc-card p-5">
          <h3 className="font-semibold text-[#0b2a4a]">3. Honest trust signals</h3>
          <p className="mt-1 text-sm text-slate-600">Badges say exactly what was checked (identity, authority, documents) — never a vague “legally verified”.</p>
        </div>
      </section>
    </div>
  );
}
