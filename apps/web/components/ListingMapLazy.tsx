'use client';

/**
 * Client-only wrapper for the Leaflet map. `next/dynamic` with `ssr:false`
 * is only legal inside client components, and Leaflet touches `window` on
 * import — so the (server) search page imports this wrapper instead.
 */
import dynamic from 'next/dynamic';

export const ListingMapLazy = dynamic(
  () => import('./ListingMap').then((m) => m.ListingMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-[420px] items-center justify-center border border-sc-neutral-200 bg-sc-neutral-50 sm:h-[480px]"
        role="status"
        aria-label="Loading map"
      >
        <div className="sc-skeleton h-8 w-40" aria-hidden="true" />
      </div>
    ),
  },
);
