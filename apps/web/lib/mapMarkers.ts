/**
 * Shared map-marker shape for the search page (server fetch + client map).
 * Kept dependency-free so server components can import the type without
 * pulling in the client Leaflet bundle.
 */
import type { ApiOffer } from './api';

export interface MapMarker {
  listingId: string;
  title: string;
  latitude: number | null;
  longitude: number | null;
  precision: string;
  offers: ApiOffer[];
}
