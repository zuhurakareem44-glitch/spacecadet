/**
 * Public listing detail (SPEC §6.2 MKT-009, Directive §3.4): conversion page
 * with gallery, spec chips from typed asset details, itemized offers,
 * availability-aware booking, precise trust panel, save/report, related
 * listings. Non-published listings render an honest restricted tombstone.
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
import { dict, getLocale } from '../../../lib/i18n';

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
      title: `${listing.title} — ${price}`,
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

function specChips(asset: Record<string, unknown> | null, locale: 'en' | 'sw'): string[] {
  const details = (asset?.['details'] as Record<string, unknown> | null) ?? null;
  if (!details) return [];
  const chips: string[] = [];
  const num = (k: string) => {
    const v = details[k];
    return typeof v === 'number' ? v : null;
  };
  const str = (k: string) => {
    const v = details[k];
    return typeof v === 'string' && v !== '' ? v : null;
  };
  const sw = locale === 'sw';
  if (num('bedrooms') !== null) chips.push(`${num('bedrooms')} ${sw ? 'vyumba vya kulala' : 'bedrooms'}`);
  if (num('bathrooms') !== null) chips.push(`${num('bathrooms')} ${sw ? 'bafu' : 'bathrooms'}`);
  if (num('guestCapacity') !== null) chips.push(`${num('guestCapacity')} ${sw ? 'wageni' : 'guests'}`);
  if (num('areaSqmNormalized') !== null) chips.push(`${num('areaSqmNormalized')} sqm`);
  if (str('furnished')) chips.push(sw ? (str('furnished') === 'furnished' ? 'Imewekewa samani' : 'Haina samani') : (str('furnished') ?? ''));
  if (str('make')) chips.push([str('make'), str('model')].filter(Boolean).join(' '));
  if (num('year')) chips.push(String(num('year')));
  if (str('transmission')) chips.push(str('transmission')!);
  if (num('mileageKm') !== null) chips.push(`${num('mileageKm')?.toLocaleString()} km`);
  if (str('condition')) chips.push(`${sw ? 'Hali' : 'Condition'}: ${str('condition')}`);
  const amenities = details['amenities'];
  if (Array.isArray(amenities)) {
    for (const a of amenities.slice(0, 4)) if (typeof a === 'string') chips.push(a.replace(/_/g, ' '));
  }
  return chips.slice(0, 8);
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const locale = getLocale((await headers()).get('cookie'));
  const t = dict[locale];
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

  const chips = specChips(listing.asset, locale);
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
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {isPublished ? <ViewRecorder listingId={listing.id} /> : null}
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/" className="hover:underline">Home</Link> ·{' '}
        <Link href="/listings" className="hover:underline">{t.viewAll}</Link> ·{' '}
        <span className="text-slate-900">{listing.title}</span>
      </nav>

      {restricted || !isPublished ? (
        <div className="sc-card border-amber-300 bg-amber-50 p-6" role="status">
          <p className="font-semibold text-amber-900">
            {t.unavailable} ({listing.status.replace(/_/g, ' ')}).
          </p>
          <p className="mt-1 text-sm text-amber-800">
            {locale === 'sw'
              ? 'Inaweza kuwa imesimamishwa, inakaguliwa, imeuzwa au imekodishwa. Uwekeaji nafasi na maswali yamezimwa wakati imefichwa.'
              : 'It may be paused, under review, sold or rented. Booking and enquiries are disabled while it is hidden.'}
          </p>
          <Link href="/listings" className="sc-btn-primary mt-4">{t.viewAll} →</Link>
        </div>
      ) : (
        <>
          <article className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              <Gallery listing={listing} />
              <h1 className="text-2xl font-bold text-[#0b2a4a]">{listing.title}</h1>

              {chips.length > 0 ? (
                <ul className="flex flex-wrap gap-2" aria-label="Key specifications">
                  {chips.map((chip) => (
                    <li key={chip} className="sc-badge sc-badge-status !px-3 !py-1.5 !text-sm">
                      {chip}
                    </li>
                  ))}
                </ul>
              ) : null}

              <p className="whitespace-pre-line text-slate-700">{listing.description}</p>

              <section className="sc-card p-5" aria-labelledby="offers-heading">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="offers-heading" className="font-semibold text-[#0b2a4a]">{t.offers}</h2>
                  <div className="flex items-center gap-2">
                    <SaveButton
                      listingId={listing.id}
                      labels={{ save: t.save, saved: t.saved, signInFirst: t.signIn }}
                    />
                    <ReportDialog listingId={listing.id} locale={locale} />
                  </div>
                </div>
                <ul className="mt-3 space-y-4">
                  {listing.offers.map((offer) => (
                    <li key={offer.id} className="border-b border-slate-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline gap-3">
                        <p className="text-xl font-bold text-[#0b2a4a]">
                          {formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}
                        </p>
                        <span className="sc-badge sc-badge-status">
                          {MODE_LABELS[offer.transactionMode]
                            ? locale === 'sw'
                              ? MODE_LABELS[offer.transactionMode].sw
                              : MODE_LABELS[offer.transactionMode].en
                            : offer.transactionMode}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {offer.feesMinor ? `${locale === 'sw' ? 'Ada' : 'Fees'} ${formatPrice(offer.feesMinor, offer.currency, 'total')}` : ''}
                        {offer.depositMinor ? ` · ${locale === 'sw' ? 'Amana inayorejeshwa' : 'Refundable deposit'} ${formatPrice(offer.depositMinor, offer.currency, 'total')}` : ''}
                        {offer.negotiationEnabled ? ` · ${locale === 'sw' ? 'ofa zinakaribishwa' : 'offers welcome'}` : ''}
                      </p>
                      <div className="mt-3">
                        <ListingActions offer={offer} listingStatus={listing.status} locale={locale} />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  {locale === 'sw'
                    ? 'Ofa za “Weka nafasi mtandaoni” huunda nafasi ya muda wa dakika 30, kisha kuthibitishwa tu baada ya malipo yaliyothibitishwa. Ofa za maswali/muamila kamwe hazidai SpaceCadet hubeba pesa zako au kuhakikisha uhamisho wa kisheria.'
                    : '“Book online” offers create a 30-minute hold, then confirm only after a verified payment. Enquiry/deal offers never imply SpaceCadet holds your money or guarantees legal transfer.'}
                </p>
              </section>

              <section className="sc-card p-5" aria-labelledby="trust-heading">
                <h2 id="trust-heading" className="font-semibold text-[#0b2a4a]">{t.trustTitle}</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  <li>
                    {locale === 'sw'
                      ? 'Beji za uthibitisho hueleza kilichokaguliwa hasa — utambulisho, mamlaka ya muuzaji, hati au ziara.'
                      : 'Verification badges name exactly what was checked — identity, seller authority, documents, or a visit.'}
                  </li>
                  <li>
                    {locale === 'sw'
                      ? 'Uthibitisho wa utambulisho hauthibitishi umiliki wa mali.'
                      : 'Identity verification does not prove ownership of an asset.'}
                  </li>
                  <li>
                    {locale === 'sw'
                      ? 'Poligoni iliyowasilishwa na muuzaji si mpaka wa kadasta ulioidhinishwa.'
                      : 'A seller-submitted land polygon is not a certified cadastral boundary.'}
                  </li>
                </ul>
              </section>
            </div>

            <aside className="sc-card h-fit p-5" aria-label="Seller summary">
              <h2 className="font-semibold text-[#0b2a4a]">{t.aboutListing}</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">{t.status}</dt><dd className="font-semibold capitalize">{listing.status.replace(/_/g, ' ')}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">{t.country}</dt><dd>{listing.countryCode}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">{t.language}</dt><dd>{listing.locale}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">{t.publishedOn}</dt><dd>{listing.publishedAt ? new Date(listing.publishedAt).toLocaleDateString(locale === 'sw' ? 'sw-TZ' : 'en-GB') : '—'}</dd></div>
              </dl>
              <div className="mt-4 space-y-2">
                <p className="text-xs leading-relaxed text-slate-500">
                  {locale === 'sw'
                    ? 'Mawasiliano ya muuzaji hushirikiwa chini ya sera ya SpaceCadet na idhini — uliza kwanza kupitia jukwaa.'
                    : 'Seller contact details are shared only under SpaceCadet policy and consent — enquire in-platform first.'}
                </p>
              </div>
            </aside>
          </article>

          {related.length > 0 ? (
            <section aria-labelledby="related-heading">
              <h2 id="related-heading" className="text-xl font-bold text-[#0b2a4a]">{t.related}</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
