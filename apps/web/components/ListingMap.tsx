'use client';

/**
 * Real interactive map for search results (MKT-003): Leaflet + OpenStreetMap
 * tiles. Markers carry the listing title, price and a deep link; the map
 * fits itself to the visible markers and fails soft — if tiles can't load,
 * the marker list beside it still works.
 *
 * Leaflet is imported dynamically inside the effect so SSR never touches
 * `window`, and the default icon images (which break under bundlers) are
 * replaced with an inline SVG pin in brand colours.
 */
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { createRoot } from 'react-dom/client';
import type { MapMarker } from '../lib/mapMarkers';
import { formatPrice } from '../lib/api';
import { IconMapPin } from './icons';

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
// Mwanza, Tanzania — the launch city — used when a search has no markers.
const FALLBACK_CENTER: [number, number] = [-2.52, 32.92];

function pinIcon(L: typeof import('leaflet')) {
  const svg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="38" viewBox="0 0 28 38">` +
      `<path d="M14 37C14 37 2 23.5 2 14.5C2 7.5 7.4 2 14 2C20.6 2 26 7.5 26 14.5C26 23.5 14 37 14 37Z" fill="#075C3B" stroke="#FFFFFF" stroke-width="2"/>` +
      `<circle cx="14" cy="14" r="5.5" fill="#C5F36B"/></svg>`,
  );
  return L.icon({
    iconUrl: `data:image/svg+xml;charset=utf-8,${svg}`,
    iconSize: [28, 38],
    iconAnchor: [14, 37],
    popupAnchor: [0, -34],
  });
}

/**
 * Map popup content rendered through React (links stay real anchors and
 * prices keep their currency/unit formatting rules).
 */
function MarkerPopup({ marker, sw }: { marker: MapMarker; sw: boolean }) {
  const offer = marker.offers[0];
  return (
    <div style={{ minWidth: 180, fontFamily: 'inherit' }}>
      <Link
        href={`/listings/${marker.listingId}`}
        style={{ fontWeight: 700, color: '#075C3B', textDecoration: 'none', fontSize: 14, lineHeight: 1.35, display: 'block' }}
      >
        {marker.title}
      </Link>
      {offer ? (
        <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, color: '#111512' }}>
          {formatPrice(offer.amountMinor, offer.currency, offer.priceUnit)}
        </div>
      ) : (
        <div style={{ marginTop: 4, fontSize: 13, color: '#626B64' }}>{sw ? 'Bei kwa maswali' : 'Price on enquiry'}</div>
      )}
      <div style={{ marginTop: 2, fontSize: 12, color: '#626B64' }}>
        {sw ? 'usahihi' : 'precision'}: {marker.precision === 'approximate' ? (sw ? 'takriban' : 'approximate') : marker.precision}
      </div>
    </div>
  );
}

export function ListingMap({ markers, sw }: { markers: MapMarker[]; sw: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let map: import('leaflet').Map | null = null;
    const popupRoots: Array<ReturnType<typeof createRoot>> = [];

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      map = L.map(containerRef.current, { scrollWheelZoom: true, worldCopyJump: true });
      L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 19,
      }).addTo(map);

      const icon = pinIcon(L);
      const bounds = L.latLngBounds([]);
      let added = 0;

      for (const marker of markers) {
        if (marker.latitude === null || marker.longitude === null) continue;
        const latlng = L.latLng(marker.latitude, marker.longitude);
        bounds.extend(latlng);
        const pin = L.marker(latlng, { icon }).addTo(map);
        const holder = document.createElement('div');
        const root = createRoot(holder);
        root.render(<MarkerPopup marker={marker} sw={sw} />);
        popupRoots.push(root);
        pin.bindPopup(holder, { maxWidth: 240 });
        added += 1;
      }

      if (added > 0) {
        map.fitBounds(bounds.pad(0.18), { maxZoom: 15 });
      } else {
        map.setView(FALLBACK_CENTER, 12);
      }
      // Tiles may finish loading after first paint; Leaflet needs one
      // invalidateSize once the container has its real dimensions.
      requestAnimationFrame(() => map?.invalidateSize());
    })().catch(() => {
      /* map tiles/library unavailable — the marker list remains usable */
    });

    return () => {
      cancelled = true;
      for (const root of popupRoots) root.unmount();
      map?.remove();
      map = null;
    };
  }, [markers, sw]);

  return (
    <div className="relative overflow-hidden border border-sc-neutral-200 bg-sc-neutral-50 shadow-sc-xs" style={{ borderRadius: 2 }}>
      <div
        ref={containerRef}
        className="h-[420px] w-full sm:h-[480px]"
        role="application"
        aria-label={sw ? 'Ramani ya matangazo' : 'Listings map'}
      />
      <div className="pointer-events-none absolute left-3 top-3 z-[500] flex items-center gap-1.5 border border-sc-neutral-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-sc-brand-forest shadow-sc-xs backdrop-blur">
        <IconMapPin size={14} aria-hidden="true" />
        {markers.filter((m) => m.latitude !== null && m.longitude !== null).length}{' '}
        {sw ? 'alama zenye nafasi' : 'placed markers'}
      </div>
    </div>
  );
}
