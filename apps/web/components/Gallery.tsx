'use client';

/**
 * Listing image gallery: sharp hairline frame, main image + thumbnails,
 * keyboard-navigable (arrow keys on the region), prev/next controls, photo
 * counter. Designed fallback when a listing has no approved media yet
 * (never fake photos). Images are genuine listing media only.
 */
import { useCallback, useState } from 'react';
import type { ListingDetail } from '../lib/api';
import { IconChevronLeft, IconChevronRight, IconImage } from './icons';

export function Gallery({ listing }: { listing: ListingDetail }) {
  // Prefer the API-resolved absolute `url`; fall back to the stored key only
  // for older payloads (relative paths resolve against this web origin,
  // which serves /catalogue/* — the API origin 404s them).
  const images = listing.media
    .filter((m) => m.moderationState === 'approved')
    .map((m) => ({ ...m, src: m.url ?? m.objectKey }));
  const [active, setActive] = useState(0);
  const current = images[active];

  const step = useCallback(
    (dir: 1 | -1) => {
      if (images.length < 2) return;
      setActive((a) => (a + dir + images.length) % images.length);
    },
    [images.length],
  );

  return (
    <div
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') step(1);
        if (e.key === 'ArrowLeft') step(-1);
      }}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-sc-sm border border-sc-neutral-200 bg-sc-neutral-100 sm:aspect-[16/10]">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={current.id}
            src={current.src}
            alt={listing.title}
            className="sc-img-in absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="sc-diagonal flex h-full w-full flex-col items-center justify-center gap-3 bg-sc-neutral-25 text-sc-neutral-500">
            <IconImage size={40} aria-hidden="true" />
            <span className="text-sm font-semibold capitalize text-sc-neutral-600">
              {listing.categorySlug.replace(/-/g, ' ')}
            </span>
            <span className="text-xs">No approved photos yet</span>
          </div>
        )}

        {images.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous photo"
              className="sc-icon-btn absolute left-3 top-1/2 -translate-y-1/2"
            >
              <IconChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next photo"
              className="sc-icon-btn absolute right-3 top-1/2 -translate-y-1/2"
            >
              <IconChevronRight size={20} />
            </button>
            <span className="sc-badge absolute bottom-3 right-3 bg-sc-neutral-900/70 text-white" aria-live="polite">
              {active + 1} / {images.length}
            </span>
          </>
        ) : null}
      </div>

      {images.length > 1 ? (
        <div className="sc-no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pb-1" role="tablist" aria-label="Listing photos">
          {images.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Photo ${i + 1}`}
              onClick={() => setActive(i)}
              className={`relative h-16 w-20 shrink-0 overflow-hidden border-2 transition-opacity focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                i === active
                  ? 'border-sc-brand-emerald opacity-100'
                  : 'border-transparent opacity-70'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.src} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
