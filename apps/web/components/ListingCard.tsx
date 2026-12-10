import Link from 'next/link';
import { formatPrice, type ListingSummary } from '../lib/api';
import type { Locale } from '../lib/i18n';
import { categoryLabels } from '../lib/i18n';

const MODE_STYLES: Record<string, { label: string; swLabel: string; cls: string }> = {
  managed_booking: { label: 'Book online', swLabel: 'Weka nafasi mtandaoni', cls: 'sc-badge-book' },
  enquiry_only: { label: 'Enquiry only', swLabel: 'Maswali tu', cls: 'sc-badge-enquiry' },
  offer_and_deal: { label: 'Make an offer', swLabel: 'Toa ofa', cls: 'sc-badge-offer' },
  external_transaction: { label: 'Off-platform deal', swLabel: 'Muamala nje ya jukwaa', cls: 'sc-badge-enquiry' },
};

export function ListingCard({
  listing,
  locale = 'en',
  saveButton,
}: {
  listing: ListingSummary;
  locale?: Locale;
  saveButton?: React.ReactNode;
}) {
  const href = `/listings/${listing.slug ?? listing.id}`;
  const primaryOffer = listing.offers[0];
  const mode = primaryOffer ? MODE_STYLES[primaryOffer.transactionMode] : undefined;
  const cover = (listing as unknown as { coverObjectKey?: string | null }).coverObjectKey;

  return (
    <article className="sc-card sc-card-hover group overflow-hidden">
      <Link href={href} className="block focus-visible:outline-3 focus-visible:outline-[#0e7c7b]" aria-label={listing.title}>
        <div className="relative flex h-40 items-end overflow-hidden bg-gradient-to-br from-[#0b2a4a] via-[#0e7c7b] to-[#e8a33d] p-3">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          ) : (
            <span className="absolute right-3 top-3 text-2xl opacity-70" aria-hidden="true">
              {listing.categorySlug === 'land' ? '🌍' : listing.categorySlug === 'vehicles' ? '🚗' : listing.categorySlug === 'stays' ? '🏠' : '◆'}
            </span>
          )}
          <span className={`sc-badge relative ${mode?.cls ?? 'sc-badge-status'}`}>
            {mode ? (locale === 'sw' ? mode.swLabel : mode.label) : '—'}
          </span>
        </div>
      </Link>
      <div className="p-4">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug">
          <Link href={href} className="group-hover:text-[#0e7c7b] focus-visible:outline-2 focus-visible:outline-[#0e7c7b]">{listing.title}</Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{listing.description}</p>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            {primaryOffer ? (
              <p className="text-lg font-bold text-[#0b2a4a]">
                {formatPrice(primaryOffer.amountMinor, primaryOffer.currency, primaryOffer.priceUnit)}
              </p>
            ) : (
              <p className="text-sm text-slate-500">Price on enquiry</p>
            )}
            <p className="text-xs uppercase tracking-wide text-slate-500">
              {categoryLabels[locale][listing.categorySlug] ?? listing.categorySlug} · {listing.countryCode}
            </p>
          </div>
          {saveButton}
        </div>
      </div>
    </article>
  );
}
