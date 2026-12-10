import Link from 'next/link';
import { formatPrice, TRANSACTION_MODE_LABELS, type ListingSummary } from '../lib/api';

export function ListingCard({ listing }: { listing: ListingSummary }) {
  const href = `/listings/${listing.slug ?? listing.id}`;
  const primaryOffer = listing.offers[0];
  return (
    <article className="sc-card group overflow-hidden">
      <div className="flex h-36 items-end bg-gradient-to-br from-[#0b2a4a] via-[#0e7c7b] to-[#e8a33d] p-3">
        <span className="sc-badge bg-white/90 text-[#0b2a4a]">
          {primaryOffer ? TRANSACTION_MODE_LABELS[primaryOffer.transactionMode] ?? primaryOffer.transactionMode : '—'}
        </span>
      </div>
      <div className="p-4">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug">
          <Link href={href} className="group-hover:text-[#0e7c7b]">{listing.title}</Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{listing.description}</p>
        <div className="mt-3">
          {primaryOffer ? (
            <p className="text-lg font-bold text-[#0b2a4a]">
              {formatPrice(primaryOffer.amountMinor, primaryOffer.currency, primaryOffer.priceUnit)}
            </p>
          ) : (
            <p className="text-sm text-slate-500">Price on enquiry</p>
          )}
          <p className="text-xs uppercase tracking-wide text-slate-500">
            {(listing.categorySlug ?? '').replace(/-/g, ' ')} · {listing.countryCode}
          </p>
        </div>
      </div>
    </article>
  );
}
