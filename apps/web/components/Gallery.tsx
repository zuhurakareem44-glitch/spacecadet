'use client';

/** Listing image gallery (Directive §3.4): main image + thumbnails,
 *  keyboard-navigable, lazy-loaded. Falls back to a brand panel when a
 *  listing has no approved media yet (never fake photos). */
import { useState } from 'react';
import type { ListingDetail } from '../lib/api';

export function Gallery({ listing }: { listing: ListingDetail }) {
  const images = listing.media.filter((m) => m.moderationState === 'approved');
  const [active, setActive] = useState(0);
  const current = images[active];

  return (
    <div>
      <div className="relative flex h-64 items-end overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b2a4a] via-[#0e7c7b] to-[#e8a33d] p-4 sm:h-80">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={current.id}
            src={current.objectKey}
            alt={listing.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <span className="sc-badge bg-white/90 text-[#0b2a4a] capitalize">
            {listing.categorySlug.replace(/-/g, ' ')}
          </span>
        )}
        {images.length > 1 ? (
          <span className="sc-badge absolute bottom-3 right-3 bg-black/55 text-white">
            {active + 1} / {images.length}
          </span>
        ) : null}
      </div>
      {images.length > 1 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Listing photos">
          {images.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Photo ${i + 1}`}
              onClick={() => setActive(i)}
              className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${
                i === active ? 'border-[#0e7c7b]' : 'border-transparent opacity-70 hover:opacity-100'
              } focus-visible:outline-3 focus-visible:outline-[#0b2a4a]`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.objectKey} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
