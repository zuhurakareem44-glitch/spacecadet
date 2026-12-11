import Link from 'next/link';
import { formatPrice, type ListingSummary } from '../lib/api';
import type { Locale } from '../lib/i18n';
import { categoryLabels } from '../lib/i18n';
import { IconBed, IconBuilding, IconCar, IconHome, IconImage, IconLand, IconWrench } from './icons';

const MODE_STYLES: Record<string, { label: string; swLabel: string; cls: string }> = {
  managed_booking: { label: 'Book online', swLabel: 'Weka nafasi mtandaoni', cls: 'sc-badge-book' },
  enquiry_only: { label: 'Enquiry', swLabel: 'Maswali tu', cls: 'sc-badge-enquiry' },
  offer_and_deal: { label: 'Make an offer', swLabel: 'Toa ofa', cls: 'sc-badge-offer' },
  external_transaction: { label: 'Off-platform deal', swLabel: 'Muamala nje ya jukwaa', cls: 'sc-badge-enquiry' },
};

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  stays: <IconBed size={26} />,
  'residential-property': <IconHome size={26} />,
  'commercial-property': <IconBuilding size={26} />,
  land: <IconLand size={26} />,
  vehicles: <IconCar size={26} />,
  equipment: <IconWrench size={26} />,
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
  const categoryLabel = categoryLabels[locale][listing.categorySlug] ?? listing.categorySlug;

  return (
    <article className="group relative flex flex-col">
      <div className="relative border border-sc-neutral-200 bg-white shadow-sc-xs" style={{ borderRadius: 2 }}>
        <Link
          href={href}
          className="block aspect-[4/3] overflow-hidden bg-sc-neutral-100 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald focus-visible:outline-offset-2"
          style={{ borderRadius: '2px 2px 0 0' }}
          aria-label={listing.title}
        >
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt={listing.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="sc-diagonal flex h-full w-full items-center justify-center bg-sc-neutral-25 text-sc-brand-emerald" aria-hidden="true">
              <span className="flex flex-col items-center gap-2 opacity-80">
                {CATEGORY_ICONS[listing.categorySlug] ?? <IconImage size={26} />}
                <span className="text-xs font-semibold capitalize text-sc-neutral-500">{categoryLabel}</span>
              </span>
            </span>
          )}
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          {mode ? (
            <span className={`sc-badge shadow-sc-xs ${mode.cls}`}>
              {locale === 'sw' ? mode.swLabel : mode.label}
            </span>
          ) : null}
        </div>

        {saveButton ? <div className="absolute right-3 top-3">{saveButton}</div> : null}
      </div>

      <div className="flex flex-1 flex-col px-1 pt-3">
        <Link
          href={href}
          className="line-clamp-2 text-[16px] font-semibold leading-snug text-sc-neutral-900 focus-visible:outline-2 focus-visible:outline-sc-brand-emerald"
        >
          {listing.title}
        </Link>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-sc-neutral-600">{listing.description}</p>

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0 border-t border-sc-neutral-100 pt-2.5">
            {primaryOffer ? (
              <p className="tnum text-[17px] font-bold leading-tight text-sc-neutral-900">
                {formatPrice(primaryOffer.amountMinor, primaryOffer.currency, primaryOffer.priceUnit)}
              </p>
            ) : (
              <p className="text-sm font-medium text-sc-neutral-500">{locale === 'sw' ? 'Bei kwa maswali' : 'Price on enquiry'}</p>
            )}
            <p className="mt-0.5 truncate text-xs text-sc-neutral-500">
              {categoryLabel} · {listing.countryCode}
            </p>
          </div>
        </div>
      </div>

      {/* Hover is kept to the image itself; the card never paints a frame. */}
    </article>
  );
}
