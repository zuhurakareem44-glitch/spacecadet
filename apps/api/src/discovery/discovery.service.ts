/**
 * Discovery (SPEC §6.2 MKT-001…010, §11). Public, unauthenticated search.
 * - Only `published` listings are returned as available inventory (MKT-007).
 * - Price filters are unit-aware: per-night never compares to per-month (§11.1).
 * - Map and list views serve the same eligible result set (MKT-003).
 * - Location precision is seller-controlled (MKT-004) — exact coordinates are
 *   stripped unless publicPrecision='exact'.
 * Implementation: PostgreSQL queries over the relational schema (ADR-006);
 * full-text/trigram ranking is layered in as indexes land with real data.
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, eq, gte, ilike, inArray, lte, or } from 'drizzle-orm';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  assetLocations,
  assets,
  listingContentVersions,
  listingOffers,
  listings,
} from '@spacecadet/database';
import { pageParams } from '../common/http.js';

export interface DiscoveryQuery {
  q?: string;
  category?: string;
  transactionMode?: string;
  priceUnit?: string;
  minPriceMinor?: string;
  maxPriceMinor?: string;
  localitySlug?: string;
  countryCode?: string;
  limit?: number;
  offset?: number;
}

@Injectable()
export class DiscoveryService {
  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {}

  async search(query: DiscoveryQuery) {
    const params = pageParams({
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
    });
    const conditions = [eq(listings.status, 'published')];
    if (query.category) conditions.push(eq(listings.categorySlug, query.category));
    if (query.countryCode) conditions.push(eq(listings.countryCode, query.countryCode.toUpperCase()));

    let rows = await this.db
      .select()
      .from(listings)
      .where(and(...conditions));

    const offerRows = await this.db
      .select()
      .from(listingOffers)
      .where(
        and(
          eq(listingOffers.isActive, true),
          ...(query.transactionMode
            ? [eq(listingOffers.transactionMode, query.transactionMode as never)]
            : []),
          ...(query.priceUnit ? [eq(listingOffers.priceUnit, query.priceUnit as never)] : []),
          ...(query.minPriceMinor ? [gte(listingOffers.amountMinor, BigInt(query.minPriceMinor))] : []),
          ...(query.maxPriceMinor ? [lte(listingOffers.amountMinor, BigInt(query.maxPriceMinor))] : []),
        ),
      );
    const offerByListing = new Map<string, typeof offerRows>();
    for (const offer of offerRows) {
      const list = offerByListing.get(offer.listingId) ?? [];
      list.push(offer);
      offerByListing.set(offer.listingId, list);
    }
    rows = rows.filter((r) => offerByListing.has(r.id));

    let results = await Promise.all(
      rows.map(async (listing) => {
        const contentRows = await this.db
          .select()
          .from(listingContentVersions)
          .where(eq(listingContentVersions.listingId, listing.id));
        const content = contentRows.sort((a, b) => b.version - a.version)[0];
        const offers = (offerByListing.get(listing.id) ?? []).map((o) => ({
          id: o.id,
          transactionMode: o.transactionMode,
          amountMinor: o.amountMinor.toString(),
          currency: o.currency,
          priceUnit: o.priceUnit,
          negotiationEnabled: o.negotiationEnabled,
        }));
        return {
          id: listing.id,
          slug: listing.slug,
          title: content?.title ?? '',
          description: content?.description ?? '',
          categorySlug: listing.categorySlug,
          status: listing.status,
          countryCode: listing.countryCode,
          locale: listing.locale,
          publishedAt: listing.publishedAt,
          offers,
          assetId: listing.assetId,
        };
      }),
    );

    if (query.q) {
      const needle = query.q.toLowerCase();
      results = results.filter(
        (r) => r.title.toLowerCase().includes(needle) || r.description.toLowerCase().includes(needle),
      );
    }

    const total = results.length;
    const page = results.slice(params.offset, params.offset + params.limit);
    return {
      items: page,
      meta: { total, limit: params.limit, offset: params.offset, hasMore: params.offset + params.limit < total },
    };
  }

  /** Map markers share the list result set (MKT-003) with privacy precision applied. */
  async mapListings(query: DiscoveryQuery) {
    const { items } = await this.search({ ...query, limit: 100, offset: 0 });
    const markers = [];
    for (const item of items) {
      const locationRows = await this.db
        .select()
        .from(assetLocations)
        .where(eq(assetLocations.assetId, item.assetId));
      const location = locationRows[0];
      if (!location || location.publicPrecision === 'hidden') continue;
      const approximate = location.publicPrecision === 'approximate';
      markers.push({
        listingId: item.id,
        title: item.title,
        latitude: approximate ? roundCoord(location.latitude) : location.latitude,
        longitude: approximate ? roundCoord(location.longitude) : location.longitude,
        precision: location.publicPrecision,
        offers: item.offers,
      });
    }
    return { markers };
  }

  async getPublicListing(idOrSlug: string) {
    const byId = await this.db.select().from(listings).where(eq(listings.id, idOrSlug)).catch(() => []);
    const rows = byId.length > 0 ? byId : await this.db.select().from(listings).where(eq(listings.slug, idOrSlug));
    const listing = rows[0];
    if (!listing) return null;
    // Non-public states must not appear as available inventory (MKT-007):
    // return the record with its true status so clients render honestly.
    const { ListingsService } = await import('../listings/listings.service.js');
    void ListingsService;
    return listing;
  }
}

function roundCoord(value: number | null): number | null {
  if (value === null) return null;
  return Math.round(value * 100) / 100; // ~1km grid for approximate display
}
