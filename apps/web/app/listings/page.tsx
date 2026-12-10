/**
 * Search results (SPEC §6.2/§11): server-rendered, unit-aware price filters,
 * same result set behind list and map. Only published inventory is shown.
 */
import Link from 'next/link';
import { api, CATEGORY_LABELS, TRANSACTION_MODE_LABELS } from '../../lib/api';
import { ListingCard } from '../../components/ListingCard';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const get = (k: string) => {
    const v = params[k];
    return typeof v === 'string' ? v : undefined;
  };
  const q = get('q') ?? '';
  const category = get('category') ?? '';
  const transactionMode = get('transactionMode') ?? '';
  const priceUnit = get('priceUnit') ?? '';
  const view = get('view') ?? 'list';

  let items: Awaited<ReturnType<typeof api.searchListings>>['items'] = [];
  let total = 0;
  let markers: Awaited<ReturnType<typeof api.mapListings>>['markers'] = [];
  let failed = false;
  try {
    const result = await api.searchListings({
      q: q || undefined,
      category: category || undefined,
      transactionMode: transactionMode || undefined,
      priceUnit: priceUnit || undefined,
      limit: 24,
    });
    items = result.items;
    total = result.meta.total;
    if (view === 'map') {
      const map = await api.mapListings();
      markers = map.markers;
    }
  } catch {
    failed = true;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b2a4a]">
          {category ? (CATEGORY_LABELS[category] ?? category) : 'Explore SpaceCadet'}
        </h1>
        <p className="text-sm text-slate-600">
          {failed ? 'Search is temporarily unavailable.' : `${total} published result${total === 1 ? '' : 's'}${q ? ` for “${q}”` : ''} in Tanzania`}
        </p>
      </div>

      <form method="get" action="/listings" className="sc-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5" role="search">
        <div>
          <label htmlFor="q" className="text-sm font-semibold">Keyword</label>
          <input id="q" name="q" defaultValue={q} className="sc-input mt-1" placeholder="e.g. apartment, plot, RAV4" />
        </div>
        <div>
          <label htmlFor="category" className="text-sm font-semibold">Category</label>
          <select id="category" name="category" defaultValue={category} className="sc-input mt-1">
            <option value="">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([slug, label]) => (
              <option key={slug} value={slug}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="transactionMode" className="text-sm font-semibold">How you transact</label>
          <select id="transactionMode" name="transactionMode" defaultValue={transactionMode} className="sc-input mt-1">
            <option value="">Any</option>
            {Object.entries(TRANSACTION_MODE_LABELS).map(([mode, label]) => (
              <option key={mode} value={mode}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="priceUnit" className="text-sm font-semibold">Price unit</label>
          <select id="priceUnit" name="priceUnit" defaultValue={priceUnit} className="sc-input mt-1">
            <option value="">Any unit</option>
            <option value="per_night">Per night</option>
            <option value="per_day">Per day</option>
            <option value="per_month">Per month</option>
            <option value="total">Total price</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="sc-btn-primary flex-1">Search</button>
          <span className="flex overflow-hidden rounded-md border border-slate-300 text-sm" role="group" aria-label="View mode">
            <Link href={`/listings?${new URLSearchParams({ q, category, transactionMode, priceUnit, view: 'list' })}`} className={`px-3 py-2 ${view !== 'map' ? 'bg-[#0b2a4a] text-white' : 'bg-white'}`}>List</Link>
            <Link href={`/listings?${new URLSearchParams({ q, category, transactionMode, priceUnit, view: 'map' })}`} className={`px-3 py-2 ${view !== 'list' ? 'bg-[#0b2a4a] text-white' : 'bg-white'}`}>Map</Link>
          </span>
        </div>
      </form>

      {failed ? (
        <div className="sc-card border-red-200 bg-red-50 p-5" role="alert">
          <p className="font-semibold text-red-800">We couldn’t load results.</p>
          <p className="text-sm text-red-700">Please try again — availability shown here is always live published inventory.</p>
        </div>
      ) : view === 'map' ? (
        <section aria-label="Map results">
          {markers.length === 0 ? (
            <p className="sc-card p-5 text-slate-600">No map markers for this search. Sellers may hide exact locations; try List view.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {markers.map((m) => (
                <li key={m.listingId} className="sc-card p-4">
                  <Link href={`/listings/${m.listingId}`} className="font-semibold text-[#0b2a4a] hover:text-[#0e7c7b]">{m.title}</Link>
                  <p className="text-sm text-slate-600">
                    {m.latitude === null ? 'Location approximate' : `${m.latitude.toFixed(3)}, ${m.longitude?.toFixed(3)}`} · precision: {m.precision}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm text-slate-500">Map and list share the same eligible result set. Approximate markers protect seller privacy.</p>
        </section>
      ) : items.length === 0 ? (
        <div className="sc-card p-6 text-center">
          <p className="font-semibold">No results match those filters</p>
          <p className="mt-1 text-sm text-slate-600">Try broadening the category or removing the price-unit filter — nightly and monthly prices are never mixed.</p>
          <Link href="/listings" className="mt-3 inline-block font-semibold text-[#0e7c7b] hover:underline">Clear filters</Link>
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Search results">
          {items.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </section>
      )}
    </div>
  );
}
