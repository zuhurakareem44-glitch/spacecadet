/**
 * Search results: server-rendered, category-aware filters (only relevant
 * ones per category), active-filter chips that can be removed
 * individually, sort + list/map over the same eligible set. Only
 * published inventory appears; empty states suggest next actions. Search
 * context is preserved in the URL (and thus on back-navigation).
 */
import Link from 'next/link';
import { headers } from 'next/headers';
import { api, type SearchParams } from '../../lib/api';
import nextDynamic from 'next/dynamic';
import { ListingCard } from '../../components/ListingCard';
import { EmptyState, ErrorState } from '../../components/States';
import { IconMapPin, IconX } from '../../components/icons';
import { categoryLabels, dict, getLocale } from '../../lib/i18n';
import { formatPrice } from '../../lib/api';
import type { MapMarker } from '../../lib/mapMarkers';

export const dynamic = 'force-dynamic';

/** Leaflet touches `window` on import — load the map client-only. */
const ListingMap = nextDynamic(
  () => import('../../components/ListingMap').then((m) => m.ListingMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] items-center justify-center border border-sc-neutral-200 bg-sc-neutral-50 sm:h-[480px]" role="status" aria-label="Loading map">
        <div className="sc-skeleton h-8 w-40" aria-hidden="true" />
      </div>
    ),
  },
);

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
  const sw = locale === 'sw';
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
      // Same eligible set as list view (MKT-003): forward every active
      // filter so the map never shows unfiltered inventory.
      const map = await api.mapListings({
        q: params.q,
        category: params.category,
        transactionMode: params.transactionMode,
        priceUnit: params.priceUnit,
        minPriceMinor: params.minPriceMinor,
        maxPriceMinor: params.maxPriceMinor,
        localitySlug: params.localitySlug || undefined,
        countryCode: params.countryCode,
        sort: params.sort,
        bedrooms: params.bedrooms,
        bathrooms: params.bathrooms,
        furnished: params.furnished,
        guests: params.guests,
        minAreaSqm: params.minAreaSqm,
        maxAreaSqm: params.maxAreaSqm,
        vehicleMake: params.vehicleMake,
        vehicleYearMin: params.vehicleYearMin,
        transmission: params.transmission,
        condition: params.condition,
      });
      markers = map.markers as MapMarker[];
    }
  } catch {
    failed = true;
  }

  /** URL with the given query params patched (empty value deletes the key). */
  const withParams = (patch: Record<string, string | undefined>) => {
    const usp = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      q: params.q, category: params.category, transactionMode: params.transactionMode,
      priceUnit: params.priceUnit, minPriceMinor: params.minPriceMinor, maxPriceMinor: params.maxPriceMinor,
      localitySlug: params.localitySlug || undefined, countryCode: params.countryCode,
      sort: params.sort, bedrooms: params.bedrooms?.toString(), bathrooms: params.bathrooms?.toString(),
      furnished: params.furnished, guests: params.guests?.toString(),
      minAreaSqm: params.minAreaSqm?.toString(), maxAreaSqm: params.maxAreaSqm?.toString(),
      vehicleMake: params.vehicleMake, vehicleYearMin: params.vehicleYearMin?.toString(),
      transmission: params.transmission, condition: params.condition, view,
    };
    for (const [k, v] of Object.entries({ ...base, ...patch })) {
      if (v !== undefined && v !== '') usp.set(k, v);
    }
    const qs = usp.toString();
    return qs ? `/listings?${qs}` : '/listings';
  };

  const cat = params.category ?? '';

  /* Active-filter chips (label → params to remove). */
  const activeFilters: Array<{ label: string; href: string }> = [];
  const modeLabel = (m?: string) =>
    m === 'managed_booking' ? t.bookOnline
    : m === 'enquiry_only' ? t.enquiryOnly
    : m === 'offer_and_deal' ? t.makeOffer
    : m === 'external_transaction' ? t.offPlatform
    : m ?? '';
  const unitLabel = (u?: string) =>
    u === 'per_night' ? t.perNight
    : u === 'per_day' ? t.perDay
    : u === 'per_month' ? t.perMonth
    : u === 'total' ? t.totalPrice
    : u ?? '';
  if (params.q) activeFilters.push({ label: `“${params.q}”`, href: withParams({ q: undefined }) });
  if (params.localitySlug) activeFilters.push({ label: params.localitySlug.replace(/-/g, ' '), href: withParams({ localitySlug: undefined }) });
  if (params.transactionMode) activeFilters.push({ label: modeLabel(params.transactionMode), href: withParams({ transactionMode: undefined }) });
  if (params.priceUnit) activeFilters.push({ label: unitLabel(params.priceUnit), href: withParams({ priceUnit: undefined }) });
  if (params.bedrooms !== undefined) activeFilters.push({ label: `${sw ? 'Vyumba' : 'Bedrooms'} ≥ ${params.bedrooms}`, href: withParams({ bedrooms: undefined }) });
  if (params.bathrooms !== undefined) activeFilters.push({ label: `${sw ? 'Bafu' : 'Bathrooms'} ≥ ${params.bathrooms}`, href: withParams({ bathrooms: undefined }) });
  if (params.guests !== undefined) activeFilters.push({ label: `${sw ? 'Wageni' : 'Guests'} ≥ ${params.guests}`, href: withParams({ guests: undefined }) });
  if (params.furnished) activeFilters.push({ label: params.furnished === 'furnished' ? (sw ? 'Imewekewa samani' : 'Furnished') : (sw ? 'Haina samani' : 'Unfurnished'), href: withParams({ furnished: undefined }) });
  if (params.minAreaSqm !== undefined) activeFilters.push({ label: `${params.minAreaSqm} sqm +`, href: withParams({ minAreaSqm: undefined }) });
  if (params.maxAreaSqm !== undefined) activeFilters.push({ label: `≤ ${params.maxAreaSqm} sqm`, href: withParams({ maxAreaSqm: undefined }) });
  if (params.vehicleMake) activeFilters.push({ label: params.vehicleMake, href: withParams({ vehicleMake: undefined }) });
  if (params.vehicleYearMin !== undefined) activeFilters.push({ label: `${sw ? 'Mwaka' : 'Year'} ≥ ${params.vehicleYearMin}`, href: withParams({ vehicleYearMin: undefined }) });
  if (params.transmission) activeFilters.push({ label: params.transmission, href: withParams({ transmission: undefined }) });
  if (params.condition) activeFilters.push({ label: params.condition.replace(/_/g, ' '), href: withParams({ condition: undefined }) });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-sc-neutral-900">
            {cat ? (categoryLabels[locale][cat] ?? cat) : sw ? 'Gundua SpaceCadet' : 'Explore SpaceCadet'}
          </h1>
          <p className="mt-1 text-[15px] text-sc-neutral-600" aria-live="polite">
            {failed
              ? sw ? 'Utafutaji haupatikani kwa muda.' : 'Search is temporarily unavailable.'
              : t.publishedResults(total, params.q)}
          </p>
        </div>
        <div className="sc-segment" role="group" aria-label={sw ? 'Mwonekano' : 'View mode'}>
          <Link href={withParams({ view: 'list' })} aria-pressed={view !== 'map'}>{t.listView}</Link>
          <Link href={withParams({ view: 'map' })} aria-pressed={view === 'map'}>{t.mapView}</Link>
        </div>
      </div>

      {/* Category pills */}
      <div className="sc-no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label={t.category}>
        <Link href={withParams({ category: undefined })} aria-pressed={!cat} className={`sc-chip shrink-0 ${!cat ? 'sc-chip-active' : ''}`}>
          {t.allCategories}
        </Link>
        {Object.entries(categoryLabels[locale]).map(([slug, label]) => (
          <Link key={slug} href={withParams({ category: slug })} aria-pressed={cat === slug} className={`sc-chip shrink-0 ${cat === slug ? 'sc-chip-active' : ''}`}>
            {label}
          </Link>
        ))}
      </div>

      {/* Active filter chips */}
      {activeFilters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2" aria-label={sw ? 'Vichungi vilivyotumika' : 'Active filters'}>
          {activeFilters.map((f) => (
            <Link
              key={f.label}
              href={f.href}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sc-brand-lime-300 bg-sc-brand-lime-50 py-1.5 pl-3.5 pr-2.5 text-sm font-medium text-sc-neutral-800 transition-colors focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
              aria-label={`${sw ? 'Ondoa kichungi' : 'Remove filter'}: ${f.label}`}
            >
              {f.label}
              <IconX size={14} className="text-sc-brand-emerald" aria-hidden="true" />
            </Link>
          ))}
          <Link href="/listings" className="text-sm font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
            {t.clearFilters}
          </Link>
        </div>
      ) : null}

      {/* Filter form */}
      <form method="get" action="/listings" className="sc-card grid gap-4 bg-sc-neutral-25 p-5 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <input type="hidden" name="view" value={view} />
        <div>
          <label htmlFor="q" className="sc-label">{t.keyword}</label>
          <input id="q" name="q" defaultValue={params.q ?? ''} className="sc-input" placeholder={sw ? 'mf. apartimenti, kiwanja, RAV4' : 'e.g. apartment, plot, RAV4'} />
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
            <option value="">{sw ? 'Yoyote' : 'Any'}</option>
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

        {/* ---- Category-specific filters: only relevant ones ever shown ---- */}
        {(cat === 'stays' || cat === 'residential-property' || cat === 'commercial-property') && (
          <>
            <div>
              <label htmlFor="bedrooms" className="sc-label">{sw ? 'Vyumba vya kulala (angalau)' : 'Bedrooms (min)'}</label>
              <input id="bedrooms" name="bedrooms" type="number" min={0} defaultValue={params.bedrooms ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="bathrooms" className="sc-label">{sw ? 'Bafu (angalau)' : 'Bathrooms (min)'}</label>
              <input id="bathrooms" name="bathrooms" type="number" min={0} defaultValue={params.bathrooms ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="furnished" className="sc-label">{sw ? 'Samani' : 'Furnished'}</label>
              <select id="furnished" name="furnished" defaultValue={params.furnished ?? ''} className="sc-input">
                <option value="">{sw ? 'Yoyote' : 'Any'}</option>
                <option value="furnished">{sw ? 'Imewekewa samani' : 'Furnished'}</option>
                <option value="unfurnished">{sw ? 'Haina samani' : 'Unfurnished'}</option>
              </select>
            </div>
            {cat === 'stays' && (
              <div>
                <label htmlFor="guests" className="sc-label">{sw ? 'Wageni (angalau)' : 'Guests (min)'}</label>
                <input id="guests" name="guests" type="number" min={1} defaultValue={params.guests ?? ''} className="sc-input" />
              </div>
            )}
          </>
        )}

        {cat === 'land' && (
          <>
            <div>
              <label htmlFor="minAreaSqm" className="sc-label">{sw ? 'Eneo dogo (sqm)' : 'Min area (sqm)'}</label>
              <input id="minAreaSqm" name="minAreaSqm" type="number" min={0} defaultValue={params.minAreaSqm ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="maxAreaSqm" className="sc-label">{sw ? 'Eneo kubwa (sqm)' : 'Max area (sqm)'}</label>
              <input id="maxAreaSqm" name="maxAreaSqm" type="number" min={0} defaultValue={params.maxAreaSqm ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="condition" className="sc-label">{sw ? 'Hali ya hati' : 'Document status'}</label>
              <select id="condition" name="condition" defaultValue={params.condition ?? ''} className="sc-input">
                <option value="">{sw ? 'Yoyote' : 'Any'}</option>
                <option value="unreviewed">{sw ? 'Haijakaguliwa' : 'Not reviewed'}</option>
                <option value="document_reviewed">{sw ? 'Hati zimekaguliwa' : 'Documents reviewed'}</option>
              </select>
              <p className="sc-hint">{sw ? '“Hati zimekaguliwa” humaanisha hati zimekaguliwa — si uthibitisho wa umiliki.' : '“Documents reviewed” means papers were checked. It is not proof of ownership.'}</p>
            </div>
          </>
        )}

        {cat === 'vehicles' && (
          <>
            <div>
              <label htmlFor="vehicleMake" className="sc-label">{sw ? 'Mtengenezaji' : 'Make'}</label>
              <input id="vehicleMake" name="vehicleMake" defaultValue={params.vehicleMake ?? ''} className="sc-input" placeholder="Toyota, Honda…" />
            </div>
            <div>
              <label htmlFor="vehicleYearMin" className="sc-label">{sw ? 'Mwaka (angalau)' : 'Year (min)'}</label>
              <input id="vehicleYearMin" name="vehicleYearMin" type="number" min={1990} defaultValue={params.vehicleYearMin ?? ''} className="sc-input" />
            </div>
            <div>
              <label htmlFor="transmission" className="sc-label">{sw ? 'Gia' : 'Transmission'}</label>
              <select id="transmission" name="transmission" defaultValue={params.transmission ?? ''} className="sc-input">
                <option value="">{sw ? 'Yoyote' : 'Any'}</option>
                <option value="automatic">{sw ? 'Otomatiki' : 'Automatic'}</option>
                <option value="manual">{sw ? 'Manual' : 'Manual'}</option>
              </select>
            </div>
          </>
        )}

        {cat === 'equipment' && (
          <div>
            <label htmlFor="condition" className="sc-label">{sw ? 'Hali' : 'Condition'}</label>
            <select id="condition" name="condition" defaultValue={params.condition ?? ''} className="sc-input">
              <option value="">{sw ? 'Yoyote' : 'Any'}</option>
              <option value="excellent">{sw ? 'Bora sana' : 'Excellent'}</option>
              <option value="good">{sw ? 'Nzuri' : 'Good'}</option>
              <option value="fair">{sw ? 'Ya kawaida' : 'Fair'}</option>
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="sc-btn-primary flex-1 sm:flex-none sm:px-9">{t.search}</button>
          <Link href="/listings" className="sc-btn-ghost">
            {t.clearFilters}
          </Link>
        </div>
      </form>

      {failed ? (
        <ErrorState title={sw ? 'Imeshindwa kupakia matokeo.' : 'We couldn’t load results.'} hint={sw ? 'Tafadhali jaribu tena — upatikanaji unaoonyeshwa hapa ni hesabu ya moja kwa moja iliyochapishwa.' : 'Please try again. Availability shown here is always live published inventory.'} />
      ) : view === 'map' ? (
        <section aria-label={sw ? 'Matokeo ya ramani' : 'Map results'}>
          {markers.length === 0 ? (
            <EmptyState title={sw ? 'Hakuna alama za ramani kwa utafutaji huu.' : 'No map markers for this search.'} hint={sw ? 'Wauzaji wanaweza kuficha maeneo kamili; jaribu mwonekano wa Orodha.' : 'Sellers may hide exact locations; try List view.'} actionLabel={t.listView} actionHref={withParams({ view: 'list' })} />
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
              <ListingMap markers={markers} sw={sw} />
              <ul className="max-h-[480px] space-y-3 overflow-y-auto pr-1" aria-label={sw ? 'Matangazo kwenye ramani' : 'Listings on this map'}>
                {markers.map((m) => {
                  const offer = m.offers[0];
                  return (
                    <li key={m.listingId} className="sc-card sc-card-hover p-4">
                      <Link href={`/listings/${m.listingId}`} className="font-semibold leading-snug text-sc-neutral-900 hover:text-sc-neutral-700 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
                        {m.title}
                      </Link>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-sc-neutral-600">
                        <IconMapPin size={15} className="shrink-0 text-sc-brand-emerald" aria-hidden="true" />
                        {m.latitude === null
                          ? sw
                            ? 'Mahali takriban'
                            : 'Location approximate'
                          : `${m.latitude.toFixed(3)}, ${m.longitude?.toFixed(3)}`}
                        {' · '}
                        {sw ? 'usahihi' : 'precision'}: {m.precision === 'approximate' ? (sw ? 'takriban' : 'approximate') : m.precision}
                      </p>
                      {offer ? (
                        <p className="tnum mt-1 text-sm font-bold text-sc-neutral-900">
                          {formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      ) : items.length === 0 ? (
        <EmptyState title={t.noResults} hint={t.noResultsHint} actionLabel={t.clearFilters} actionHref="/listings" />
      ) : (
        <section className="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label={sw ? 'Matokeo ya utafutaji' : 'Search results'}>
          {items.map((listing) => (
            <ListingCard key={listing.id} listing={listing} locale={locale} />
          ))}
        </section>
      )}
    </div>
  );
}
