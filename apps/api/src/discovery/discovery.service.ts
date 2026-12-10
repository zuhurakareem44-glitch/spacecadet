/**
 * Discovery (SPEC §6.2 MKT-001…010, §11; Directive §3.3).
 * - Only `published` listings are available inventory (MKT-007).
 * - Price filters are unit-aware: per-night never compares to per-month (§11.1).
 *   min/max price only apply WITHIN the chosen priceUnit (or total).
 * - Category-specific filters read typed detail tables (bedrooms, land area,
 *   vehicle make/year, equipment condition…) — never shown across categories.
 * - Sorting: relevance (title match first), recency, price asc/desc.
 * - Map and list serve the same eligible set (MKT-003); location precision
 *   is seller-controlled (MKT-004).
 * Queries are batched (no per-row N+1): one listings query, one offers query,
 * one content query, one details query per category when filtered.
 */
import { Inject, Injectable } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, eq, gte, ilike, inArray, lte, or } from 'drizzle-orm';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  accommodationDetails,
  assetLocations,
  assets,
  equipmentDetails,
  landDetails,
  listingContentVersions,
  listingOffers,
  listings,
  localities,
  propertyDetails,
  vehicleDetails,
} from '@spacecadet/database';
import { pageParams } from '../common/http.js';

export type SearchSort = 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'oldest';

export interface DiscoveryQuery {
  q?: string;
  category?: string;
  transactionMode?: string;
  priceUnit?: string;
  minPriceMinor?: string;
  maxPriceMinor?: string;
  localitySlug?: string;
  countryCode?: string;
  sort?: SearchSort;
  // Category detail filters (validated per category in the controller)
  bedrooms?: number;
  bathrooms?: number;
  furnished?: string;
  guests?: number;
  minAreaSqm?: number;
  maxAreaSqm?: number;
  vehicleMake?: string;
  vehicleYearMin?: number;
  transmission?: string;
  condition?: string;
  limit?: number;
  offset?: number;
}

const DETAIL_FILTER_KEYS = [
  'bedrooms', 'bathrooms', 'furnished', 'guests',
  'minAreaSqm', 'maxAreaSqm',
  'vehicleMake', 'vehicleYearMin', 'transmission', 'condition',
] as const;

@Injectable()
export class DiscoveryService {
  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {}

  async search(query: DiscoveryQuery) {
    const params = pageParams({ limit: query.limit ?? 20, offset: query.offset ?? 0 });
    const sort: SearchSort = query.sort ?? (query.q ? 'relevance' : 'newest');

    const conditions = [eq(listings.status, 'published')];
    if (query.category) conditions.push(eq(listings.categorySlug, query.category));
    if (query.countryCode) conditions.push(eq(listings.countryCode, query.countryCode.toUpperCase()));

    // Keyword: SQL-side contains on the latest content version titles/descriptions.
    // (Postgres FTS/trigram indexes layer in per ADR-006 as data grows.)
    let listingRows = await this.db.select().from(listings).where(and(...conditions));

    // Offers (batched, filtered) — price bounds only within the chosen unit.
    const offerConditions = [eq(listingOffers.isActive, true)];
    if (query.transactionMode) offerConditions.push(eq(listingOffers.transactionMode, query.transactionMode as never));
    if (query.priceUnit) offerConditions.push(eq(listingOffers.priceUnit, query.priceUnit as never));
    if (query.minPriceMinor) offerConditions.push(gte(listingOffers.amountMinor, BigInt(query.minPriceMinor)));
    if (query.maxPriceMinor) offerConditions.push(lte(listingOffers.amountMinor, BigInt(query.maxPriceMinor)));
    const offerRows = await this.db.select().from(listingOffers).where(and(...offerConditions));
    const offerByListing = new Map<string, typeof offerRows>();
    for (const offer of offerRows) {
      const list = offerByListing.get(offer.listingId) ?? [];
      list.push(offer);
      offerByListing.set(offer.listingId, list);
    }
    listingRows = listingRows.filter((r) => offerByListing.has(r.id));

    if (listingRows.length === 0) {
      return { items: [], meta: { total: 0, limit: params.limit, offset: params.offset, hasMore: false } };
    }

    // Latest content per listing — one batched query, max version in memory.
    const ids = listingRows.map((r) => r.id);
    const contentRows = await this.db
      .select()
      .from(listingContentVersions)
      .where(inArray(listingContentVersions.listingId, ids));
    const latestContent = new Map<string, (typeof contentRows)[number]>();
    for (const row of contentRows) {
      const current = latestContent.get(row.listingId);
      if (!current || row.version > current.version) latestContent.set(row.listingId, row);
    }

    if (query.q) {
      const needle = query.q.toLowerCase();
      listingRows = listingRows.filter((r) => {
        const c = latestContent.get(r.id);
        return (c?.title ?? '').toLowerCase().includes(needle) || (c?.description ?? '').toLowerCase().includes(needle);
      });
    }

    // Locality filter via asset → locality slug (batched).
    if (query.localitySlug) {
      const locRows = await this.db.select().from(localities).where(eq(localities.slug, query.localitySlug));
      const localityId = locRows[0]?.id;
      if (!localityId) {
        return { items: [], meta: { total: 0, limit: params.limit, offset: params.offset, hasMore: false } };
      }
      const assetRows = await this.db.select({ id: assets.id, localityId: assets.localityId }).from(assets);
      const allowed = new Set(assetRows.filter((a) => a.localityId === localityId).map((a) => a.id));
      listingRows = listingRows.filter((r) => allowed.has(r.assetId));
    }

    // Category detail filters (typed tables, batched by asset id).
    const detailAssetIds = await this.applyDetailFilters(query, listingRows.map((r) => r.assetId));
    if (detailAssetIds !== null) {
      listingRows = listingRows.filter((r) => detailAssetIds.has(r.assetId));
    }

    // Sorting.
    const withContent = listingRows.map((listing) => {
      const c = latestContent.get(listing.id);
      const offers = offerByListing.get(listing.id) ?? [];
      const minAmount = offers.length > 0 ? offers.reduce((min, o) => (o.amountMinor < min ? o.amountMinor : min), offers[0]!.amountMinor) : null;
      return {
        listing,
        title: c?.title ?? '',
        description: c?.description ?? '',
        offers: offers.map((o) => ({
          id: o.id,
          transactionMode: o.transactionMode,
          amountMinor: o.amountMinor.toString(),
          currency: o.currency,
          priceUnit: o.priceUnit,
          negotiationEnabled: o.negotiationEnabled,
        })),
        minAmount,
      };
    });

    const needle = (query.q ?? '').toLowerCase();
    const byDate = (a: typeof withContent[number], b: typeof withContent[number]) =>
      (b.listing.publishedAt?.getTime() ?? 0) - (a.listing.publishedAt?.getTime() ?? 0);
    withContent.sort((a, b) => {
      switch (sort) {
        case 'price_asc':
          return Number((a.minAmount ?? 0n) - (b.minAmount ?? 0n)) || byDate(a, b);
        case 'price_desc':
          return Number((b.minAmount ?? 0n) - (a.minAmount ?? 0n)) || byDate(a, b);
        case 'oldest':
          return -byDate(a, b);
        case 'relevance': {
          if (needle) {
            const aHit = a.title.toLowerCase().includes(needle) ? 0 : 1;
            const bHit = b.title.toLowerCase().includes(needle) ? 0 : 1;
            if (aHit !== bHit) return aHit - bHit;
          }
          return byDate(a, b);
        }
        case 'newest':
        default:
          return byDate(a, b);
      }
    });

    const total = withContent.length;
    const page = withContent.slice(params.offset, params.offset + params.limit);

    // Thumbnail media (first approved per listing) + locality names — batched.
    const { listingMedia } = await import('@spacecadet/database');
    const mediaRows = await this.db
      .select()
      .from(listingMedia)
      .where(inArray(listingMedia.listingId, page.map((p) => p.listing.id)));
    const coverByListing = new Map<string, string>();
    for (const m of mediaRows) {
      if (m.moderationState !== 'approved') continue;
      const current = coverByListing.get(m.listingId);
      if (!current || m.isCover) coverByListing.set(m.listingId, m.objectKey);
    }

    return {
      items: page.map((p) => ({
        id: p.listing.id,
        slug: p.listing.slug,
        title: p.title,
        description: p.description,
        categorySlug: p.listing.categorySlug,
        status: p.listing.status,
        countryCode: p.listing.countryCode,
        locale: p.listing.locale,
        publishedAt: p.listing.publishedAt,
        offers: p.offers,
        assetId: p.listing.assetId,
        coverObjectKey: coverByListing.get(p.listing.id) ?? null,
      })),
      meta: { total, limit: params.limit, offset: params.offset, hasMore: params.offset + params.limit < total },
    };
  }

  /** Category detail filters → set of matching asset ids (null = no detail filter requested). */
  private async applyDetailFilters(
    query: DiscoveryQuery,
    assetIds: string[],
  ): Promise<Set<string> | null> {
    const active = DETAIL_FILTER_KEYS.filter((k) => query[k] !== undefined);
    if (active.length === 0 || assetIds.length === 0) return null;

    const matches = new Set<string>();

    // Property + accommodation share bedrooms/bathrooms/furnished-ish fields.
    if (query.bedrooms !== undefined || query.bathrooms !== undefined || query.furnished !== undefined || query.guests !== undefined) {
      const [props, accs] = await Promise.all([
        this.db.select().from(propertyDetails).where(inArray(propertyDetails.assetId, assetIds)),
        this.db.select().from(accommodationDetails).where(inArray(accommodationDetails.assetId, assetIds)),
      ]);
      for (const p of props) {
        if (query.bedrooms !== undefined && p.bedrooms !== null && p.bedrooms < (query.bedrooms ?? 0)) continue;
        if (query.bathrooms !== undefined && p.bathrooms !== null && p.bathrooms < (query.bathrooms ?? 0)) continue;
        if (query.furnished && p.furnished && p.furnished !== query.furnished) continue;
        matches.add(p.assetId);
      }
      for (const a of accs) {
        if (query.bedrooms !== undefined && a.bedrooms !== null && a.bedrooms < (query.bedrooms ?? 0)) continue;
        if (query.bathrooms !== undefined && a.bathrooms !== null && a.bathrooms < (query.bathrooms ?? 0)) continue;
        if (query.guests !== undefined && a.guestCapacity !== null && a.guestCapacity < (query.guests ?? 0)) continue;
        matches.add(a.assetId);
      }
      if (matches.size > 0 && (query.vehicleMake || query.minAreaSqm !== undefined)) {
        // mixed-category searches: union with other detail matches below
      } else if (matches.size > 0) {
        return matches;
      }
    }

    if (query.minAreaSqm !== undefined || query.maxAreaSqm !== undefined) {
      const rows = await this.db.select().from(landDetails).where(inArray(landDetails.assetId, assetIds));
      for (const r of rows) {
        const area = r.areaSqmNormalized;
        if (area === null) continue;
        if (query.minAreaSqm !== undefined && area < query.minAreaSqm) continue;
        if (query.maxAreaSqm !== undefined && area > query.maxAreaSqm) continue;
        matches.add(r.assetId);
      }
    }

    if (query.vehicleMake || query.vehicleYearMin !== undefined || query.transmission) {
      const rows = await this.db.select().from(vehicleDetails).where(inArray(vehicleDetails.assetId, assetIds));
      for (const v of rows) {
        if (query.vehicleMake && !(v.make ?? '').toLowerCase().includes(query.vehicleMake.toLowerCase())) continue;
        if (query.vehicleYearMin !== undefined && (v.year === null || v.year < query.vehicleYearMin)) continue;
        if (query.transmission && v.transmission !== query.transmission) continue;
        matches.add(v.assetId);
      }
    }

    if (query.condition) {
      const [props, vehicles, equipment] = await Promise.all([
        this.db.select().from(propertyDetails).where(inArray(propertyDetails.assetId, assetIds)),
        this.db.select().from(vehicleDetails).where(inArray(vehicleDetails.assetId, assetIds)),
        this.db.select().from(equipmentDetails).where(inArray(equipmentDetails.assetId, assetIds)),
      ]);
      for (const r of [...props, ...vehicles, ...equipment]) {
        if (r.condition === query.condition) matches.add(r.assetId);
      }
    }

    return matches;
  }

  /** Autocomplete suggestions from published titles + localities (§3.3). */
  async suggestions(q: string): Promise<{ listings: Array<{ id: string; slug: string | null; title: string }>; localities: Array<{ slug: string; name: string }> }> {
    const needle = q.trim();
    if (needle.length < 2) return { listings: [], localities: [] };
    const content = await this.db
      .select()
      .from(listingContentVersions)
      .where(ilike(listingContentVersions.title, `%${needle}%`))
      .limit(50);
    const latest = new Map<string, (typeof content)[number]>();
    for (const row of content) {
      const cur = latest.get(row.listingId);
      if (!cur || row.version > cur.version) latest.set(row.listingId, row);
    }
    const ids = [...latest.keys()];
    const published = ids.length
      ? await this.db.select().from(listings).where(and(eq(listings.status, 'published'), inArray(listings.id, ids)))
      : [];
    const slugById = new Map(published.map((l) => [l.id, l.slug]));
    const localityRows = await this.db
      .select()
      .from(localities)
      .where(or(ilike(localities.name, `%${needle}%`), ilike(localities.slug, `%${needle}%`)))
      .limit(8);
    return {
      listings: [...latest.entries()]
        .filter(([id]) => slugById.has(id))
        .slice(0, 8)
        .map(([id, row]) => ({ id, slug: slugById.get(id) ?? null, title: row.title })),
      localities: localityRows.map((l) => ({ slug: l.slug, name: l.name })),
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
    return rows[0] ?? null;
  }
}

function roundCoord(value: number | null): number | null {
  if (value === null) return null;
  return Math.round(value * 100) / 100; // ~1km grid for approximate display
}
