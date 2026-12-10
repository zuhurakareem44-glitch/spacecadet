/**
 * Search results (SPEC §6.2/§11, Directive §3.3): server-rendered,
 * category-aware filters (only relevant ones per category), sorting,
 * unit-aware prices, list/map over the same eligible set. Only published
 * inventory appears; empty states suggest next actions.
 */
import Link from 'next/link';
import { headers } from 'next/headers';
import { api, type SearchParams } from '../../lib/api';
import { ListingCard } from '../../components/ListingCard';
import { EmptyState, ErrorState } from '../../components/States';
import { categoryLabels, dict, getLocale } from '../../lib/i18n';

export const dynamic = 'force-dynamic';

type RawParams = { [key: string]: string | string[] | undefined };

function buildParams(params: RawParams): SearchParams & { view: string; localitySlug: string } {
  const get = (k: string) => {
    const v = params[k];
    return typeof v === 'string' && v !== '' ? v : undefined;
  };
  const num = (k: string) => {
    const v = get(k);
    const n = v === undefined ? undefined : Number(v);
    return n !== undefined && Number.isFinite(n) ? n : undefined;
  };
  return {
    q: get('q'),
    category: get('category'),
    transactionMode: get('transactionMode'),
    priceUnit: get('priceUnit'),
    minPriceMinor: get('minPriceMinor'),
    maxPriceMinor: get('maxPriceMinor'),
    localitySlug: get('localitySlug') ?? '',
    countryCode: get('countryCode'),
    sort: (get('sort') as SearchParams['sort']) ?? undefined,
    bedrooms: num('bedrooms'),
    bathrooms: num('bathrooms'),
    furnished: get('furnished'),
    guests: num('guests'),
    minAreaSqm: num('minAreaSqm'),
    maxAreaSqm: num('maxAreaSqm'),
    vehicleMake: get('vehicleMake'),
    vehicleYearMin: num('vehicleYearMin'),
    transmission: get('transmission'),
    condition: get('condition'),
    limit: 24,
    view: get('view') ?? 'list',
  };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = await buildParams(await searchParams);
  const locale = getLocale((await headers()).get('cookie'));
  const t = dict[locale];
  const view = params.view;

  let items: Awaited<ReturnType<typeof api.searchListings>>['items'] = [];
  let total = 0;
  let markers: Awaited<ReturnType<typeof api.mapListings>>['markers'] = [];
  let failed = false;
  try {
    const result = await api.searchListings(params);
    items = result.items;
    total = result.meta.total;
    if (view === 'map') {
      const map = await api.mapListings();
      markers = map.markers;
    }
  } catch {
    failed = true;
  }

  const toggleParams = (patch: Record<string, string>) => {
    const usp = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      q: params.q, category: params.category, transactionMode: params.transactionMode,
      priceUnit: params.priceUnit, sort: params.sort, view,
    };
    for (const [k, v] of Object.entries({ ...base, ...patch })) {
      if (v) usp.set(k, v);
    }
    return `/listings?${usp.toString()}`;
  };

  const cat = params.category ?? '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b2a4a]">
          {cat ? (categoryLabels[locale][cat] ?? cat) : locale === 'sw' ? 'Gundua SpaceCadet' : 'Explore SpaceCadet'}
        </h1>
        <p className="text-sm text-slate-600">
          {failed
            ? locale === 'sw' ? 'Utafutaji haupatikani kwa muda.' : 'Search is temporarily unavailable.'
            : t.publishedResults(total, params.q)}
        </p>
      </div>

      <form method="get" action="/listings" className="sc-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <div>
          <label htmlFor="q" className="sc-label">{t.keyword}</label>
          <input id="q" name="q" defaultValue={params.q ?? ''} className="sc-input" placeholder="e.g. apartment, plot, RAV4" />
        </div>
        <div>
          <label htmlFor="category" className="sc-label">{t.category}</label>
          <select id="category" name="category" defaultValue={cat} className="sc-input">
            <option value="">{t.allCategories}</option>
            {Object.entries(categoryLabels[locale]).map(([slug, label]) => (
              <option key={slug} value={slug}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="transactionMode" className="sc-label">{t.howYouTransact}</label>
          <select id="transactionMode" name="transactionMode" defaultValue={params.transactionMode ?? ''} className="sc-input">
            <option value="">{locale === 'sw' ? 'Yoyote' : 'Any'}</option>
            <option value="managed_booking">{t.bookOnline}</option>
            <option value="enquiry_only">{t.enquiryOnly}</option>
            <option value="offer_and_deal">{t.makeOffer}</option>
            <option value="external_transaction">{t.offPlatform}</option>
          </select>
        </div>
        <div>
          <label htmlFor="priceUnit" className="sc-label">{t.priceUnit}</label>
          <select id="priceUnit" name="priceUnit" defaultValue={params.priceUnit ?? ''} className="sc-input">
            <option value="">{t.anyUnit}</option>
            <option value="per_night">{t.perNight}</option>
            <option value="per_day">{t.perDay}</option>
            <option value="per_month">{t.perMonth}</option>
            <option value="total">{t.totalPrice}</option>
          </select>
        </div>

        <div>
          <label htmlFor="sort" className="sc-label">{t.sortBy}</label>
          <select id="sort" name="sort" defaultValue={params.sort ?? ''} className="sc-input">
            <option value="">{t.sortRelevance}</option>
            <option value="newest">{t.sortNewest}</option>
            <option value="price_asc">{t.sortPriceAsc}</option>
            <option value="price_desc">{t.sortPriceDesc}</option>
          </select>
        </div>

        {/* ---- Category-specific filters (Directive §3.3: never irrelevant) ---- */}
        {(cat === 'stays' || cat === 'residential-property' || cat === 'commercial-property') && (
          <>
            <div>
              <label htmlFor="bedrooms" className="sc-label">{locale === 'sw' ? 'Vyumba vya kulala (angalau)' : 'Bedrooms (min)'}</label>
              <input id="bedrooms" name="bedrooms" type="number" min={0} defaultValue={params.bedrooms ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="bathrooms" className="sc-label">{locale === 'sw' ? 'Bafu (angalau)' : 'Bathrooms (min)'}</label>
              <input id="bathrooms" name="bathrooms" type="number" min={0} defaultValue={params.bathrooms ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="furnished" className="sc-label">{locale === 'sw' ? 'Samani' : 'Furnished'}</label>
              <select id="furnished" name="furnished" defaultValue={params.furnished ?? ''} className="sc-input">
                <option value="">{locale === 'sw' ? 'Yoyote' : 'Any'}</option>
                <option value="furnished">{locale === 'sw' ? 'Imewekewa samani' : 'Furnished'}</option>
                <option value="unfurnished">{locale === 'sw' ? 'Haina samani' : 'Unfurnished'}</option>
              </select>
            </div>
            {cat === 'stays' && (
              <div>
                <label htmlFor="guests" className="sc-label">{locale === 'sw' ? 'Wageni (angalau)' : 'Guests (min)'}</label>
                <input id="guests" name="guests" type="number" min={1} defaultValue={params.guests ?? ''} className="sc-input" />
              </div>
            )}
          </>
        )}

        {cat === 'land' && (
          <>
            <div>
              <label htmlFor="minAreaSqm" className="sc-label">{locale === 'sw' ? 'Eneo dogo (sqm)' : 'Min area (sqm)'}</label>
              <input id="minAreaSqm" name="minAreaSqm" type="number" min={0} defaultValue={params.minAreaSqm ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="maxAreaSqm" className="sc-label">{locale === 'sw' ? 'Eneo kubwa (sqm)' : 'Max area (sqm)'}</label>
              <input id="maxAreaSqm" name="maxAreaSqm" type="number" min={0} defaultValue={params.maxAreaSqm ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="condition" className="sc-label">{locale === 'sw' ? 'Hali ya hati' : 'Document status'}</label>
              <select id="condition" name="condition" defaultValue={params.condition ?? ''} className="sc-input">
                <option value="">{locale === 'sw' ? 'Yoyote' : 'Any'}</option>
                <option value="unreviewed">{locale === 'sw' ? 'Haijakaguliwa' : 'Not reviewed'}</option>
                <option value="document_reviewed">{locale === 'sw' ? 'Hati zimekaguliwa' : 'Documents reviewed'}</option>
              </select>
              <p className="sc-hint">{locale === 'sw' ? '“Hati zimekaguliwa” humaanisha hati zimekaguliwa — si uthibitisho wa umiliki.' : '“Documents reviewed” means papers were checked — not proof of ownership.'}</p>
            </div>
          </>
        )}

        {cat === 'vehicles' && (
          <>
            <div>
              <label htmlFor="vehicleMake" className="sc-label">{locale === 'sw' ? 'Mtengenezaji' : 'Make'}</label>
              <input id="vehicleMake" name="vehicleMake" defaultValue={params.vehicleMake ?? ''} className="sc-input" placeholder="Toyota, Honda…" />
            </div>
            <div>
              <label htmlFor="vehicleYearMin" className="sc-label">{locale === 'sw' ? 'Mwaka (angalau)' : 'Year (min)'}</label>
              <input id="vehicleYearMin" name="vehicleYearMin" type="number" min={1990} defaultValue={params.vehicleYearMin ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="transmission" className="sc-label">{locale === 'sw' ? 'Gia' : 'Transmission'}</label>
              <select id="transmission" name="transmission" defaultValue={params.transmission ?? ''} className="sc-input">
                <option value="">{locale === 'sw' ? 'Yoyote' : 'Any'}</option>
                <option value="automatic">{locale === 'sw' ? 'Otomatiki' : 'Automatic'}</option>
                <option value="manual">{locale === 'sw' ? 'Manual' : 'Manual'}</option>
              </select>
            </div>
          </>
        )}

        {cat === 'equipment' && (
          <div>
            <label htmlFor="condition" className="sc-label">{locale === 'sw' ? 'Hali' : 'Condition'}</label>
            <select id="condition" name="condition" defaultValue={params.condition ?? ''} className="sc-input">
              <option value="">{locale === 'sw' ? 'Yoyote' : 'Any'}</option>
              <option value="excellent">{locale === 'sw' ? 'Bora sana' : 'Excellent'}</option>
              <option value="good">{locale === 'sw' ? 'Nzuri' : 'Good'}</option>
              <option value="fair">{locale === 'sw' ? 'Ya kawaida' : 'Fair'}</option>
            </select>
          </div>
        )}

        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="sc-btn-primary flex-1 sm:flex-none sm:px-8">{t.search}</button>
          <Link href="/listings" className="sc-btn-ghost">
            {t.clearFilters}
          </Link>
          <span className="ml-auto flex overflow-hidden rounded-md border border-slate-300 text-sm" role="group" aria-label="View mode">
            <Link href={toggleParams({ view: 'list' })} aria-pressed={view !== 'map'} className={`px-3 py-2 ${view !== 'map' ? 'bg-[#0b2a4a] text-white' : 'bg-white'}`}>{t.listView}</Link>
            <Link href={toggleParams({ view: 'map' })} aria-pressed={view === 'map'} className={`px-3 py-2 ${view === 'map' ? 'bg-[#0b2a4a] text-white' : 'bg-white'}`}>{t.mapView}</Link>
          </span>
        </div>
      </form>

      {failed ? (
        <ErrorState title={locale === 'sw' ? 'Imeshindwa kupakia matokeo.' : 'We couldn’t load results.'} hint={locale === 'sw' ? 'Tafadhali jaribu tena — upatikanaji unaoonyeshwa hapa ni hesabu ya moja kwa moja iliyochapishwa.' : 'Please try again — availability shown here is always live published inventory.'} />
      ) : view === 'map' ? (
        <section aria-label="Map results">
          {markers.length === 0 ? (
            <EmptyState title={locale === 'sw' ? 'Hakuna alama za ramani kwa utafutaji huu.' : 'No map markers for this search.'} hint={locale === 'sw' ? 'Wauzaji wanaweza kuficha maeneo kamili; jaribu mwonekano wa Orodha.' : 'Sellers may hide exact locations; try List view.'} actionLabel={t.listView} actionHref={toggleParams({ view: 'list' })} />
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
        </section>
      ) : items.length === 0 ? (
        <EmptyState title={t.noResults} hint={t.noResultsHint} actionLabel={t.clearFilters} actionHref="/listings" />
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Search results">
          {items.map((listing) => (
            <ListingCard key={listing.id} listing={listing} locale={locale} />
          ))}
        </section>
      )}
    </div>
  );
}
