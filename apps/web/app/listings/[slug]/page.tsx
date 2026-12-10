/**
 * Public listing detail (SPEC §6.2 MKT-009: indexable, canonical, structured
 * metadata + social previews). Shows live status honestly — hidden/paused
 * listings never present as available.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api, formatPrice, TRANSACTION_MODE_LABELS, type ListingDetail } from '../../../lib/api';
import { ListingActions } from '../../../components/ListingActions';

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
  if (!listing) return { title: 'Listing not found' };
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

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const listing = await loadListing(slug);
  if (!listing) notFound();

  const isPublished = listing.status === 'published';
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
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/" className="hover:underline">Home</Link> ·{' '}
        <Link href="/listings" className="hover:underline">Listings</Link> ·{' '}
        <span className="text-slate-900">{listing.title}</span>
      </nav>

      {!isPublished ? (
        <div className="sc-card border-amber-300 bg-amber-50 p-5" role="status">
          <p className="font-semibold text-amber-900">This listing is not currently available ({listing.status.replace(/_/g, ' ')}).</p>
          <p className="text-sm text-amber-800">It may be paused, under review, sold or rented. Booking and enquiries are disabled while it is hidden.</p>
        </div>
      ) : null}

      <article className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <div className="flex h-56 items-end rounded-2xl bg-gradient-to-br from-[#0b2a4a] via-[#0e7c7b] to-[#e8a33d] p-4">
            <span className="sc-badge bg-white/90 text-[#0b2a4a] capitalize">{listing.categorySlug.replace(/-/g, ' ')}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#0b2a4a]">{listing.title}</h1>
          <p className="whitespace-pre-line text-slate-700">{listing.description}</p>

          <section className="sc-card p-5" aria-labelledby="offers-heading">
            <h2 id="offers-heading" className="font-semibold text-[#0b2a4a]">Offers</h2>
            <ul className="mt-3 space-y-3">
              {listing.offers.map((offer) => (
                <li key={offer.id} className="flex flex-wrap items-center gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <div>
                    <p className="text-lg font-bold">{formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}</p>
                    <p className="text-sm text-slate-600">
                      {TRANSACTION_MODE_LABELS[offer.transactionMode] ?? offer.transactionMode}
                      {offer.feesMinor ? ` · fees ${formatPrice(offer.feesMinor, offer.currency, 'total')}` : ''}
                      {offer.depositMinor ? ` · refundable deposit ${formatPrice(offer.depositMinor, offer.currency, 'total')}` : ''}
                      {offer.negotiationEnabled ? ' · offers welcome' : ''}
                    </p>
                  </div>
                  <span className="ml-auto">
                    <ListingActions offer={offer} listingStatus={listing.status} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              “Book online” offers create a 30-minute hold, then confirm only after a verified payment.
              Enquiry/deal offers never imply SpaceCadet holds your money or guarantees legal transfer.
            </p>
          </section>

          <section className="sc-card p-5" aria-labelledby="trust-heading">
            <h2 id="trust-heading" className="font-semibold text-[#0b2a4a]">Trust, precisely stated</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              <li>Verification badges name exactly what was checked — identity, seller authority, documents, or a visit.</li>
              <li>Land and property evidence is reviewed privately; a submitted polygon is not a certified boundary.</li>
              <li>Report this listing from your account if anything looks wrong — moderation can hide it instantly.</li>
            </ul>
          </section>
        </div>

        <aside className="sc-card h-fit p-5" aria-label="Seller summary">
          <h2 className="font-semibold text-[#0b2a4a]">About this listing</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd className="font-semibold capitalize">{listing.status.replace(/_/g, ' ')}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Country</dt><dd>{listing.countryCode}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Language</dt><dd>{listing.locale}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Published</dt><dd>{listing.publishedAt ? new Date(listing.publishedAt).toLocaleDateString() : '—'}</dd></div>
          </dl>
          <div className="mt-4 space-y-2">
            <button type="button" className="sc-btn-primary w-full" disabled={!isPublished}>
              {isPublished ? 'Contact seller (sign-in required for booking)' : 'Unavailable'}
            </button>
            <p className="text-xs text-slate-500">
              Contact details are shared only under SpaceCadet policy and consent — enquire in-platform first.
            </p>
          </div>
        </aside>
      </article>
    </div>
  );
}
