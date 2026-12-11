/**
 * Public listing detail: clear title/location, strong gallery,
 * save/share/report, spec chips from typed asset details, itemized offers
 * with context-appropriate CTAs (managed booking vs enquiry — never
 * "Book now" for enquiry-led sales), precisely-scoped trust panel, sticky
 * offers panel on desktop, related listings. Non-published listings
 * render an honest restricted tombstone.
 */
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api, formatPrice, type ListingDetail } from '../../../lib/api';
import { Gallery } from '../../../components/Gallery';
import { ListingActions, ViewRecorder } from '../../../components/ListingActions';
import { ListingCard } from '../../../components/ListingCard';
import { ReportDialog } from '../../../components/ReportDialog';
import { SaveButton } from '../../../components/SaveButton';
import { IconAlert, IconBuilding, IconCheck, IconChevronLeft, IconMapPin, IconShield, IconUser } from '../../../components/icons';
import { categoryLabels, dict, getLocale } from '../../../lib/i18n';
import { specChips as catalogSpecChips, specRows } from '../../../lib/listingSpecs';

export const dynamic = 'force-dynamic';

async function loadListing(slug: string): Promise<ListingDetail | null> {
  try {
    return await api.getListing(slug);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const listing = await loadListing(slug);
  if (!listing || (listing as unknown as { restricted?: boolean }).restricted) {
    return { title: 'Listing unavailable' };
  }
  const offer = listing.offers[0];
  const price = offer ? formatPrice(offer.amountMinor, offer.currency, offer.priceUnit) : 'Price on enquiry';
  return {
    title: listing.title,
    description: listing.description,
    alternates: { canonical: `/listings/${listing.slug ?? listing.id}` },
    openGraph: {
      title: `${listing.title} ${price}`,
      description: listing.description,
      type: 'website',
    },
  };
}

const MODE_LABELS: Record<string, { en: string; sw: string }> = {
  managed_booking: { en: 'Book online', sw: 'Weka nafasi mtandaoni' },
  enquiry_only: { en: 'Enquiry only', sw: 'Maswali tu' },
  offer_and_deal: { en: 'Make an offer', sw: 'Toa ofa' },
  external_transaction: { en: 'Off-platform deal', sw: 'Muamala nje ya jukwaa' },
};

const MODE_BADGE: Record<string, string> = {
  managed_booking: 'sc-badge-book',
  enquiry_only: 'sc-badge-enquiry',
  offer_and_deal: 'sc-badge-offer',
  external_transaction: 'sc-badge-enquiry',
};

function specChips(asset: Record<string, unknown> | null, categorySlug: string, locale: 'en' | 'sw'): string[] {
  const details = (asset?.['details'] as Record<string, unknown> | null) ?? null;
  return catalogSpecChips(categorySlug, details, locale);
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const locale = getLocale((await headers()).get('cookie'));
  const t = dict[locale];
  const sw = locale === 'sw';
  const listing = await loadListing(slug);
  if (!listing) notFound();

  const restricted = Boolean((listing as unknown as { restricted?: boolean }).restricted);
  const isPublished = listing.status === 'published' && !restricted;

  let related: ListingDetail[] = [];
  if (isPublished) {
    try {
      related = await api.getRelated(listing.id);
    } catch {
      related = [];
    }
  }

  const chips = specChips(listing.asset, listing.categorySlug, locale);
  const detailRows = specRows(
    listing.categorySlug,
    (listing.asset?.['details'] as Record<string, unknown> | null) ?? null,
  );
  const seller = (listing as ListingDetail).seller ?? null;
  const categoryLabel = categoryLabels[locale][listing.categorySlug] ?? listing.categorySlug.replace(/-/g, ' ');
  const primaryOffer = listing.offers[0];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: listing.title,
    description: listing.description,
    offers: listing.offers.map((o) => ({
      '@type': 'Offer',
      price: o.amountMinor,
      priceCurrency: o.currency,
      availability: isPublished ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    })),
  };

  return (
    <div className="space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {isPublished ? <ViewRecorder listingId={listing.id} /> : null}

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-sc-neutral-500">
        <Link href="/listings" className="inline-flex items-center gap-1 font-medium text-sc-neutral-700 hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
          <IconChevronLeft size={15} aria-hidden="true" />
          {sw ? 'Matokeo ya utafutaji' : 'Search results'}
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/listings?category=${listing.categorySlug}`} className="font-medium text-sc-neutral-700 hover:text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
          {categoryLabel}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="max-w-64 truncate font-semibold text-sc-neutral-900 sm:max-w-md" aria-current="page">{listing.title}</span>
      </nav>

      {restricted || !isPublished ? (
        <div className="border border-sc-warning/40 bg-sc-warning-soft px-6 py-6" role="status">
          <p className="flex items-center gap-2 font-semibold text-sc-warning">
            <IconAlert size={19} aria-hidden="true" />
            {t.unavailable} ({listing.status.replace(/_/g, ' ')}).
          </p>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-sc-neutral-700">
            {sw
              ? 'Inaweza kuwa imesimamishwa, inakaguliwa, imeuzwa au imekodishwa. Uwekeaji nafasi na maswali yamezimwa wakati imefichwa.'
              : 'It may be paused, under review, sold or rented. Booking and enquiries are disabled while it is hidden.'}
          </p>
          <Link href="/listings" className="sc-btn-primary mt-4">{t.viewAll} →</Link>
        </div>
      ) : (
        <>
          {/* Title row: title/location left, save/report right */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-sc-neutral-900 sm:text-4xl">
                {listing.title}
              </h1>
              <p className="mt-2 flex items-center gap-1.5 text-[15px] text-sc-neutral-600">
                <IconMapPin size={17} className="shrink-0 text-sc-brand-emerald" aria-hidden="true" />
                {categoryLabel} · {listing.countryCode}
                {primaryOffer ? (
                  <span className="tnum font-bold text-sc-neutral-900">
                    {' '}· {formatPrice(primaryOffer.amountMinor, primaryOffer.currency, primaryOffer.priceUnit)}
                  </span>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SaveButton listingId={listing.id} variant="pill" labels={{ save: t.save, saved: t.saved, signInFirst: t.signIn }} />
              <ReportDialog listingId={listing.id} locale={locale} />
            </div>
          </div>

          <article className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
            <div className="min-w-0 space-y-6">
              <Gallery listing={listing} />

              {chips.length > 0 ? (
                <ul className="flex flex-wrap gap-2" aria-label={sw ? 'Vipimo muhimu' : 'Key specifications'}>
                  {chips.map((chip) => (
                    <li key={chip} className="sc-badge sc-badge-status !px-3.5 !py-1.5 !text-[13px]">
                      {chip}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="border-t border-sc-neutral-200 pt-6">
                <h2 className="font-display text-xl font-bold text-sc-neutral-900">{sw ? 'Maelezo' : 'Description'}</h2>
                <p className="mt-2 max-w-3xl whitespace-pre-line leading-relaxed text-sc-neutral-700">{listing.description}</p>
              </div>

              {detailRows.length > 0 ? (
                <section aria-labelledby="specs-heading">
                  <h2 id="specs-heading" className="font-display text-xl font-bold text-sc-neutral-900">
                    {sw ? 'Vipimo vilivyotajwa na muuzaji' : 'Specifications from the seller'}
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-sc-neutral-500">
                    {sw
                      ? 'Hapa ndipo muuzaji alisema. SpaceCadet haijathibitisha maelezo haya kwa kujitegemea.'
                      : 'These are the seller’s own statements. SpaceCadet has not independently verified them.'}
                  </p>
                  <dl className="mt-4 divide-y divide-sc-neutral-100 border-y border-sc-neutral-200">
                    {detailRows.map((row) => (
                      <div key={row.label} className="grid grid-cols-[150px_1fr] items-baseline gap-4 py-2.5 sm:grid-cols-[220px_1fr]">
                        <dt className="text-sm text-sc-neutral-500">{row.label}</dt>
                        <dd className="tnum text-sm font-medium text-sc-neutral-900">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}

              {seller ? (
                <section aria-labelledby="seller-heading" className="sc-card flex items-start gap-4 p-5 sm:p-6">
                  <span
                    className="flex h-12 w-12 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest"
                    aria-hidden="true"
                  >
                    {seller.kind === 'organization' ? <IconBuilding size={22} /> : <IconUser size={22} />}
                  </span>
                  <div className="min-w-0">
                    <h2 id="seller-heading" className="text-xs font-semibold uppercase tracking-wide text-sc-neutral-500">
                      {sw ? 'Inauzwa na' : 'Listed by'}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-2 font-display text-lg font-bold text-sc-neutral-900">
                      {seller.displayName}
                      {seller.kind === 'organization' ? (
                        <span className="border border-sc-brand-lime-300 bg-sc-brand-lime-50 px-2.5 py-0.5 text-xs font-semibold text-sc-brand-forest">
                          {sw ? 'Shirika' : 'Organization'}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-sm text-sc-neutral-600">
                      {seller.countryCode}
                      {sw ? ' · Anwani ya mawasiliano hushirikiwa kwa idhini ya muuzaji.' : ' · Contact details are shared only with the seller’s consent.'}
                    </p>
                  </div>
                </section>
              ) : null}

              <section className="sc-card p-5 sm:p-6" aria-labelledby="trust-heading">
                <h2 id="trust-heading" className="flex items-center gap-2 font-display text-lg font-bold text-sc-neutral-900">
                  <span className="flex h-8 w-8 items-center justify-center border border-sc-neutral-200 bg-sc-info-soft text-sc-info" aria-hidden="true">
                    <IconShield size={17} />
                  </span>
                  {t.trustTitle}
                </h2>
                <ul className="mt-3.5 space-y-2.5 text-sm leading-relaxed text-sc-neutral-700">
                  <li className="flex gap-2.5">
                    <IconCheck size={17} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
                    <span>
                      {sw
                        ? 'Beji za uthibitisho hueleza kilichokaguliwa hasa, kama utambulisho, mamlaka ya muuzaji, hati au ziara.'
                        : 'Verification badges name what was actually checked, such as identity, seller authority, documents, or a visit.'}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <IconCheck size={17} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
                    <span>
                      {sw
                        ? 'Uthibitisho wa utambulisho hauthibitishi umiliki wa mali.'
                        : 'Identity verification does not prove ownership of an asset.'}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <IconCheck size={17} className="mt-0.5 shrink-0 text-sc-success" aria-hidden="true" />
                    <span>
                      {sw
                        ? 'Poligoni iliyowasilishwa na muuzaji si mpaka wa kadasta ulioidhinishwa.'
                        : 'A seller-submitted land polygon is not a certified cadastral boundary.'}
                    </span>
                  </li>
                </ul>
              </section>
            </div>

            {/* Sticky booking / enquiry panel */}
            <aside className="sc-card h-fit p-5 sm:p-6 lg:sticky lg:top-32" aria-label={t.offers}>
              <h2 className="sr-only">{t.offers}</h2>
              {listing.offers.length > 0 ? (
                <ul className="space-y-6">
                  {listing.offers.map((offer) => (
                    <li key={offer.id} className="border-b border-sc-neutral-100 pb-6 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                        <p className="tnum text-[22px] font-bold leading-tight text-sc-neutral-900">
                          {formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}
                        </p>
                        <span className={`sc-badge ${MODE_BADGE[offer.transactionMode] ?? 'sc-badge-status'}`}>
                          {MODE_LABELS[offer.transactionMode]
                            ? sw
                              ? MODE_LABELS[offer.transactionMode].sw
                              : MODE_LABELS[offer.transactionMode].en
                            : offer.transactionMode}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-sc-neutral-600">
                        {offer.feesMinor ? `${sw ? 'Ada' : 'Fees'} ${formatPrice(offer.feesMinor, offer.currency, 'total')}` : ''}
                        {offer.depositMinor ? ` · ${sw ? 'Amana inayorejeshwa' : 'Refundable deposit'} ${formatPrice(offer.depositMinor, offer.currency, 'total')}` : ''}
                        {offer.negotiationEnabled ? ` · ${sw ? 'ofa zinakaribishwa' : 'offers welcome'}` : ''}
                      </p>
                      <div className="mt-4">
                        <ListingActions offer={offer} listingStatus={listing.status} locale={locale} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-sc-neutral-600">{sw ? 'Bei kwa maswali.' : 'Price on enquiry.'}</p>
              )}
              <p className="mt-4 border-t border-sc-neutral-100 pt-4 text-xs leading-relaxed text-sc-neutral-500">
                {sw
                  ? 'Ofa za “Weka nafasi mtandaoni” huunda nafasi ya dakika 30, kisha kuthibitishwa tu baada ya malipo yaliyothibitishwa. Ofa za maswali au muamala hazimaanishi SpaceCadet inashikilia pesa zako wala kuhakikisha uhamisho wa kisheria.'
                  : '“Book online” offers place a 30 minute hold, then confirm only after verified payment. Enquiry and deal offers never mean SpaceCadet holds your money or guarantees a legal transfer.'}
              </p>

              <dl className="mt-4 space-y-2 border-t border-sc-neutral-100 pt-4 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-sc-neutral-500">{t.status}</dt>
                  <dd className="font-semibold capitalize text-sc-neutral-800">{listing.status.replace(/_/g, ' ')}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-sc-neutral-500">{t.country}</dt>
                  <dd className="text-sc-neutral-800">{listing.countryCode}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-sc-neutral-500">{t.language}</dt>
                  <dd className="text-sc-neutral-800">{listing.locale}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-sc-neutral-500">{t.publishedOn}</dt>
                  <dd className="text-sc-neutral-800">{listing.publishedAt ? new Date(listing.publishedAt).toLocaleDateString(sw ? 'sw-TZ' : 'en-GB') : '—'}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-sc-neutral-500">
                {sw
                  ? 'Mawasiliano ya muuzaji hushirikiwa tu kwa idhini. Tuma swali hapa kwanza.'
                  : 'Seller contact details are shared only with consent. Send an enquiry here first.'}
              </p>
            </aside>
          </article>

          {related.length > 0 ? (
            <section aria-labelledby="related-heading">
              <h2 id="related-heading" className="border-b border-sc-neutral-200 pb-3 font-display text-2xl font-bold tracking-tight text-sc-neutral-900">
                {t.related}
              </h2>
              <div className="mt-5 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
                {related.map((r) => (
                  <ListingCard key={r.id} listing={r} locale={locale} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
