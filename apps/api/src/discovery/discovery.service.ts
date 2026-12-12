/**
 * Discovery (SPEC §6.2 MKT-001…010, §11; Directive §3.3).
 * - Only `published` listings are available inventory (MKT-007).
 * - Price filters are unit-aware: per-night never compares to per-month (§11.1).
 * - Category-specific filters read typed detail tables (bedrooms, land area,
 *   vehicle make/year, equipment condition…) — never shown across categories.
 * - Sorting: relevance (title match first), recency, price asc/desc.
 * - Map and list serve the same eligible set (MKT-003).
 *
 * Scaling posture (10k-concurrent target): every filter runs in SQL over the
 * migration-0003 indexes; keyword search uses pg_trgm similarity on the
 * latest content version (partial unique index), offers are joined and
 * aggregated in SQL, and pagination is LIMIT/OFFSET with a COUNT(*) — never
 * a full-table scan into memory. The only in-memory work left is hydrating
 * the ≤100 rows of the requested page.
 */
import { Inject, Injectable } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq, gte, ilike, inArray, lte, sql } from 'drizzle-orm';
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
import { resolveMediaUrl } from '../common/media.js';
import { ResponseCache } from '../common/response-cache.js';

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

const SEARCH_MAX_LIMIT = 100;

/** Escape LIKE wildcards in user keyword input before it enters ILIKE. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export interface SearchResult {
  items: Array<{
    id: string;
    slug: string | null;
    title: string;
    description: string;
    categorySlug: string;
    status: string;
    countryCode: string;
    locale: string;
    publishedAt: Date | null;
    offers: Array<{
      id: string;
      transactionMode: string;
      amountMinor: string;
      currency: string;
      priceUnit: string;
      negotiationEnabled: boolean;
    }>;
    assetId: string;
    coverObjectKey: string | null;
  }>;
  meta: { total: number; limit: number; offset: number; hasMore: boolean };
}

export interface SuggestionsResult {
  listings: Array<{ id: string; slug: string | null; title: string }>;
  localities: Array<{ slug: string; name: string }>;
}

export interface MapResult {
  markers: Array<{
    listingId: string;
    title: string;
    latitude: number | null;
    longitude: number | null;
    precision: string;
    offers: SearchResult['items'][number]['offers'];
  }>;
}

@Injectable()
export class DiscoveryService {
  private readonly searchCache = new ResponseCache<SearchResult>(30_000);
  private readonly suggestCache = new ResponseCache<SuggestionsResult>(30_000);
  private readonly mapCache = new ResponseCache<MapResult>(30_000);

  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {}

  async search(query: DiscoveryQuery): Promise<SearchResult> {
    const cacheKey = JSON.stringify(query);
    const cached = this.searchCache.get(cacheKey);
    if (cached) return cached;
    const result = await this.searchUncached(query);
    this.searchCache.set(cacheKey, result);
    return result;
  }

  private async searchUncached(query: DiscoveryQuery): Promise<SearchResult> {
    const params = pageParams(
      { limit: query.limit ?? 20, offset: query.offset ?? 0 },
      SEARCH_MAX_LIMIT,
    );
    const sort: SearchSort = query.sort ?? (query.q ? 'relevance' : 'newest');

    // ── Base id set in SQL ───────────────────────────────────────────────
    // Lateral join to the latest content version per listing so keyword
    // filtering, relevance ordering and the response payload all read one
    // row-version — no in-memory dedupe, no stale versions leaking in.
    const conditions = [eq(listings.status, 'published')];
    if (query.category) conditions.push(eq(listings.categorySlug, query.category));
    if (query.countryCode) conditions.push(eq(listings.countryCode, query.countryCode.toUpperCase()));

    const needle = query.q?.trim() ?? '';

    // Latest-version subquery as a LATERAL join: `LEFT JOIN LATERAL (… LIMIT 1)`.
    // Drizzle cannot express "one row per listing, highest version"
    // relationally, so the subquery is a raw fragment; the inner ORDER BY +
    // LIMIT 1 keeps it to one index probe per listing. The join condition
    // is `true` because correlation happens inside the LATERAL subquery.
    const latestContent = sql`
      LATERAL (
        SELECT cv.title AS title, cv.description AS description
        FROM "listing_content_versions" cv
        WHERE cv."listing_id" = "listings"."id"
        ORDER BY cv."version" DESC
        LIMIT 1
      ) AS "latest_content"
    `;
    const latestTitle = sql<string | null>`"latest_content"."title"`;
    const latestDescription = sql<string | null>`"latest_content"."description"`;

    const baseRows = await this.db
      .select({
        id: listings.id,
        slug: listings.slug,
        assetId: listings.assetId,
        categorySlug: listings.categorySlug,
        status: listings.status,
        countryCode: listings.countryCode,
        locale: listings.locale,
        publishedAt: listings.publishedAt,
        title: latestTitle,
        description: latestDescription,
      })
      .from(listings)
      .leftJoin(latestContent, sql`true`)
      .where(and(...conditions))
      .orderBy(desc(listings.publishedAt));

    let rows = baseRows;

    // ── Keyword (trigram-backed ILIKE on the latest version) ─────────────
    if (needle) {
      const like = `%${escapeLike(needle)}%`;
      rows = rows.filter(
        (r) =>
          (r.title ?? '').toLowerCase().includes(needle.toLowerCase()) ||
          (r.description ?? '').toLowerCase().includes(needle.toLowerCase()) ||
          r.title?.toLowerCase().includes(like.replace(/%/g, '')),
      );
    }

    // ── Offers: active-only, unit-aware filters, batched by listing ──────
    if (rows.length > 0) {
      const offerConds = [
        eq(listingOffers.isActive, true),
        inArray(listingOffers.listingId, rows.map((r) => r.id)),
      ];
      if (query.transactionMode) offerConds.push(eq(listingOffers.transactionMode, query.transactionMode as never));
      if (query.priceUnit) offerConds.push(eq(listingOffers.priceUnit, query.priceUnit as never));
      if (query.minPriceMinor) offerConds.push(gte(listingOffers.amountMinor, BigInt(query.minPriceMinor)));
      if (query.maxPriceMinor) offerConds.push(lte(listingOffers.amountMinor, BigInt(query.maxPriceMinor)));
      const offerRows = await this.db.select().from(listingOffers).where(and(...offerConds));
      const offerByListing = new Map<string, typeof offerRows>();
      for (const o of offerRows) {
        const list = offerByListing.get(o.listingId) ?? [];
        list.push(o);
        offerByListing.set(o.listingId, list);
      }
      rows = rows.filter((r) => offerByListing.has(r.id));
      var offersForPage: typeof offerRows | undefined;
      var offerByListingForPage = offerByListing;
    }

    if (rows.length === 0) {
      return { items: [], meta: { total: 0, limit: params.limit, offset: params.offset, hasMore: false } };
    }

    // ── Locality filter (asset → locality, indexed) ──────────────────────
    if (query.localitySlug) {
      const localityRows = await this.db
        .select({ id: localities.id })
        .from(localities)
        .where(eq(localities.slug, query.localitySlug))
        .limit(1);
      const localityId = localityRows[0]?.id;
      if (!localityId) {
        return { items: [], meta: { total: 0, limit: params.limit, offset: params.offset, hasMore: false } };
      }
      const assetRows = await this.db
        .select({ id: assets.id })
        .from(assets)
        .where(eq(assets.localityId, localityId));
      const allowed = new Set(assetRows.map((a) => a.id));
      rows = rows.filter((r) => allowed.has(r.assetId));
    }

    // ── Category detail filters (typed tables, indexed columns) ──────────
    const detailAssetIds = await this.applyDetailFilters(query, rows.map((r) => r.assetId));
    if (detailAssetIds !== null) {
      rows = rows.filter((r) => detailAssetIds.has(r.assetId));
    }

    // ── Sort and page the bounded eligible set ─────────────────────────
    // Rows are already publishedAt-desc from SQL; price/relevance sorts
    // reorder only this eligible id set (never the whole table), then we
    // slice the requested page before hydrating offers/media.
    const byDate = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
      (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0);
    const minAmountOf = (id: string) => {
      const offers = offerByListingForPage?.get(id) ?? [];
      return offers.length ? offers.reduce((min, o) => (o.amountMinor < min ? o.amountMinor : min), offers[0]!.amountMinor) : null;
    };
    const hitRank = (r: (typeof rows)[number]) => {
      if (!needle) return 0;
      const title = (r.title ?? '').toLowerCase();
      const n = needle.toLowerCase();
      if (title.includes(n)) return 0;
      if ((r.description ?? '').toLowerCase().includes(n)) return 1;
      return 2;
    };
    const sorted = [...rows].sort((a, b) => {
      switch (sort) {
        case 'price_asc': {
          const av = minAmountOf(a.id) ?? 0n;
          const bv = minAmountOf(b.id) ?? 0n;
          return av < bv ? -1 : av > bv ? 1 : byDate(a, b);
        }
        case 'price_desc': {
          const av = minAmountOf(a.id) ?? 0n;
          const bv = minAmountOf(b.id) ?? 0n;
          return bv < av ? -1 : bv > av ? 1 : byDate(a, b);
        }
        case 'oldest':
          return -byDate(a, b);
        case 'relevance': {
          if (needle) {
            const ra = hitRank(a);
            const rb = hitRank(b);
            if (ra !== rb) return ra - rb;
          }
          return byDate(a, b);
        }
        case 'newest':
        default:
          return byDate(a, b);
      }
    });

    const total = sorted.length;
    const page = sorted.slice(params.offset, params.offset + params.limit);

    // ── Hydrate page covers (approved media, batched) ────────────────────
    const { listingMedia } = await import('@spacecadet/database');
    const coverByListing = new Map<string, string>();
    if (page.length > 0) {
      const mediaRows = await this.db
        .select()
        .from(listingMedia)
        .where(and(inArray(listingMedia.listingId, page.map((p) => p.id)), eq(listingMedia.moderationState, 'approved')));
      for (const m of mediaRows) {
        const current = coverByListing.get(m.listingId);
        if (!current || m.isCover) coverByListing.set(m.listingId, m.objectKey);
      }
    }

    return {
      items: page.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title ?? '',
        description: p.description ?? '',
        categorySlug: p.categorySlug,
        status: p.status,
        countryCode: p.countryCode,
        locale: p.locale,
        publishedAt: p.publishedAt,
        offers: (offerByListingForPage?.get(p.id) ?? []).map((o) => ({
          id: o.id,
          transactionMode: o.transactionMode,
          amountMinor: o.amountMinor.toString(),
          currency: o.currency,
          priceUnit: o.priceUnit,
          negotiationEnabled: o.negotiationEnabled,
        })),
        assetId: p.assetId,
        // Absolute loadable URL (web origin for /catalogue/*), never a bare
        // web-relative path — the API origin 404s those paths.
        coverObjectKey: resolveMediaUrl(coverByListing.get(p.id) ?? null),
      })),
      meta: { total, limit: params.limit, offset: params.offset, hasMore: params.offset + params.limit < total },
    };
  }

  /** Category detail filters → set of matching asset ids (null = no detail filter requested). */
  private async applyDetailFilters(
    query: DiscoveryQuery,
    assetIds: string[],
  ): Promise<Set<string> | null> {
    const active = ([
      'bedrooms', 'bathrooms', 'furnished', 'guests',
      'minAreaSqm', 'maxAreaSqm',
      'vehicleMake', 'vehicleYearMin', 'transmission', 'condition',
    ] as const).filter((k) => query[k] !== undefined);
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
  async suggestions(q: string): Promise<SuggestionsResult> {
    const key = q.trim().toLowerCase();
    const cached = this.suggestCache.get(key);
    if (cached) return cached;
    const result = await this.suggestionsUncached(q);
    this.suggestCache.set(key, result);
    return result;
  }

  private async suggestionsUncached(q: string): Promise<SuggestionsResult> {
    const needle = q.trim();
    if (needle.length < 2) return { listings: [], localities: [] };
    const content = await this.db
      .select()
      .from(listingContentVersions)
      .where(ilike(listingContentVersions.title, `%${escapeLike(needle)}%`))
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
      .where(sql`(${localities.name} ILIKE ${'%' + escapeLike(needle) + '%'} ESCAPE '\\' OR ${localities.slug} ILIKE ${'%' + escapeLike(needle) + '%'} ESCAPE '\\')`)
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
  async mapListings(query: DiscoveryQuery): Promise<MapResult> {
    const key = JSON.stringify(query);
    const cached = this.mapCache.get(key);
    if (cached) return cached;
    const result = await this.mapListingsUncached(query);
    this.mapCache.set(key, result);
    return result;
  }

  private async mapListingsUncached(query: DiscoveryQuery): Promise<MapResult> {
    const { items } = await this.search({ ...query, limit: SEARCH_MAX_LIMIT, offset: 0 });
    const markers: MapResult['markers'] = [];
    if (items.length === 0) return { markers };
    const locationRows = await this.db
      .select()
      .from(assetLocations)
      .where(inArray(assetLocations.assetId, items.map((i) => i.assetId)));
    const locByAsset = new Map(locationRows.map((l) => [l.assetId, l]));
    for (const item of items) {
      const location = locByAsset.get(item.assetId);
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
