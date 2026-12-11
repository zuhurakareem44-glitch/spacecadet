/**
 * Demo surface for local development (§14.3 environments) and Bubbly Preview.
 * Seeds the professional catalogue (catalogue.ts): eleven publication-ready
 * Mwanza listings — serviced stays, homes, an office, titled land, hire
 * vehicles and managed equipment — each with five professional photos,
 * posted under the seeded seller account (seller@spacecadet.example →
 * "Lakeview Stays Ltd"). Idempotent: recognised by stable slug, safe to call
 * repeatedly. The retired placeholder demo listings are archived so demo
 * data can never resurface. Disabled in production: demo data must never
 * masquerade as live supply.
 */
import { Controller, Post } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { seedReferenceData, type SpaceCadetDb } from '@spacecadet/database';
import {
  accommodationDetails,
  assetLocations,
  assetParties,
  assets,
  equipmentDetails,
  landDetails,
  listingMedia,
  listings,
  listingContentVersions,
  listingOffers,
  listingStatusEvents,
  localities,
  parties,
  partyMemberships,
  propertyDetails,
  vehicleDetails,
} from '@spacecadet/database';
import { AuthService } from '../auth/auth.service.js';
import { DB_HANDLE } from '../database/database.module.js';
import { errors } from '../common/errors.js';
import { Public } from '../common/public.decorator.js';
import { LEGACY_DEMO_SLUG_PREFIXES, PRO_LISTINGS, type CatalogueListing } from './catalogue.js';

const DEMO_PARTY_NAME = 'Lakeview Stays Ltd';

@Controller('demo')
export class DemoController {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Post('seed')
  @Public()
  async seed() {
    if (process.env['NODE_ENV'] === 'production') {
      throw errors.unavailable('Demo seeding is disabled in production');
    }
    // Self-heal reference data (countries, localities, currencies…). The
    // embedded-DB boot path seeds it automatically; a real Postgres
    // (Neon) only gets it here or via db:seed — FK targets must exist
    // before any asset insert can succeed.
    await seedReferenceData(this.db);
    // Find or create demo seller party.
    const existingParties = await this.db.select().from(parties).where(eq(parties.displayName, DEMO_PARTY_NAME));
    let partyId = existingParties[0]?.id;
    if (!partyId) {
      partyId = randomUUID();
      await this.db.insert(parties).values({
        id: partyId,
        kind: 'organization',
        displayName: DEMO_PARTY_NAME,
        countryCode: 'TZ',
      });
    }

    // Link the demo seller account to Lakeview Stays as owner. Without this
    // membership row the seller principal cannot act for the party (no
    // enquiry replies, no conversation participation).
    const sellerUserId = this.auth.devUserIdByEmail('seller@spacecadet.example');
    if (sellerUserId) {
      try {
        // FK: party_memberships.user_id → users.id. ensureUserRow normally
        // runs at login, but seed runs BEFORE login in tests — create the
        // backing rows here (idempotent) so the membership insert can't FK-fail.
        const { users, userProfiles } = await import('@spacecadet/database');
        const userRows = await this.db.select({ id: users.id }).from(users).where(eq(users.id, sellerUserId));
        if (userRows.length === 0) {
          await this.db.insert(users).values({
            id: sellerUserId,
            email: 'seller@spacecadet.example',
            status: 'active',
          });
          await this.db.insert(userProfiles).values({
            userId: sellerUserId,
            displayName: 'Demo Seller (Lakeview Stays)',
          });
        }
        const { and } = await import('drizzle-orm');
        const existingMembership = await this.db
          .select({ id: partyMemberships.id })
          .from(partyMemberships)
          .where(and(eq(partyMemberships.userId, sellerUserId), eq(partyMemberships.partyId, partyId)))
          .limit(1);
        if (existingMembership.length === 0) {
          await this.db.insert(partyMemberships).values({
            id: randomUUID(),
            userId: sellerUserId,
            partyId,
            role: 'owner',
            status: 'active',
            invitedByUserId: sellerUserId,
          });
        }
      } catch {
        /* Embedded DB without migrations: in-memory grant below still applies. */
      }
      // Principal resolution merges persisted + in-memory memberships; the
      // grant also covers DBs where the insert above could not run.
      this.auth.grantMembership(sellerUserId, { partyId, role: 'owner', status: 'active' });
    }

    const archivedLegacy = await this.archiveLegacyDemoListings(partyId);

    let created = 0;
    let skipped = 0;
    const listingIds: string[] = [];
    for (const spec of PRO_LISTINGS) {
      const slug = spec.slug;
      const existing = await this.db.select().from(listings).where(eq(listings.slug, slug));
      if (existing.length > 0) {
        listingIds.push(existing[0]!.id);
        skipped += 1;
        continue;
      }

      const localityRows = await this.db.select().from(localities).where(eq(localities.slug, spec.localitySlug));
      const localityId = localityRows[0]?.id ?? null;

      const assetId = randomUUID();
      await this.db.insert(assets).values({
        id: assetId,
        type: spec.type,
        countryCode: 'TZ',
        localityId,
        primaryPartyId: partyId,
      });
      await this.insertDetails(assetId, spec.type, spec.details);
      await this.db.insert(assetParties).values({
        id: randomUUID(),
        assetId,
        partyId,
        role: 'authorized_advertiser',
        evidenceRef: 'catalogue-seed',
      });
      await this.db.insert(assetLocations).values({
        id: randomUUID(),
        assetId,
        localityId,
        latitude: spec.latitude,
        longitude: spec.longitude,
        publicPrecision: 'approximate',
        source: 'seller_pin',
      });

      const listingId = randomUUID();
      const now = new Date();
      await this.db.insert(listings).values({
        id: listingId,
        slug,
        assetId,
        representedPartyId: partyId,
        // createdByUserId intentionally omitted: the dev-adapter seller id is
      // a session-scoped UUID whose users row may not exist on a fresh
      // database (FK to users.id). representedPartyId + the party-membership
      // link carry the ownership; the listing is "posted as" the seller
      // account either way.
      createdByUserId: null,
        categorySlug: spec.categorySlug,
        status: 'published',
        countryCode: 'TZ',
        locale: 'en',
        publishedAt: now,
        lastConfirmedAt: now,
      });
      await this.db.insert(listingContentVersions).values({
        id: randomUUID(),
        listingId,
        version: 1,
        title: spec.title,
        description: spec.description,
        locale: 'en',
      });
      await this.db.insert(listingOffers).values({
        id: randomUUID(),
        listingId,
        transactionMode: spec.transactionMode,
        amountMinor: BigInt(spec.amountMinor),
        currency: 'TZS',
        currencyExponent: 2,
        priceUnit: spec.priceUnit,
        feesMinor: spec.feesMinor ? BigInt(spec.feesMinor) : null,
        depositMinor: spec.depositMinor ? BigInt(spec.depositMinor) : null,
        cancellationPolicyVersion: 'tz-launch-v1',
        negotiationEnabled: spec.negotiationEnabled ?? false,
        isActive: true,
      });
      // Five professional photos per listing, cover first; moderationState
      // 'approved' is what the discovery cover + gallery render.
      for (let i = 0; i < spec.images.length; i++) {
        await this.db.insert(listingMedia).values({
          id: randomUUID(),
          listingId,
          objectKey: spec.images[i]!,
          mediaType: 'image',
          sortOrder: i,
          isCover: i === 0,
          moderationState: 'approved',
          processingState: 'approved',
          // Same FK reason as createdByUserId above — omit the uploader id.
          uploadedByUserId: null,
          declaredContentType: 'image/jpeg',
        });
      }
      await this.db.insert(listingStatusEvents).values({
        id: randomUUID(),
        listingId,
        fromStatus: null,
        toStatus: 'published',
        actorUserId: null,
        reasonCode: 'catalogue_seed',
      });
      created += 1;
      listingIds.push(listingId);
    }
    return { partyId, created, skipped, archivedLegacy, listingIds, total: listingIds.length };
  }

  /**
   * Retired placeholder demo listings (pre-catalogue slugs) are archived on
   * every seed run so they can never resurface in public discovery. Only
   * rows represented by the demo party are touched.
   */
  private async archiveLegacyDemoListings(partyId: string): Promise<number> {
    const rows = await this.db.select().from(listings).where(eq(listings.representedPartyId, partyId));
    let archived = 0;
    for (const row of rows) {
      const slug = row.slug ?? '';
      const isLegacy = LEGACY_DEMO_SLUG_PREFIXES.some((p) => slug.startsWith(p)) && row.status !== 'archived';
      if (!isLegacy) continue;
      await this.db.update(listings).set({ status: 'archived', updatedAt: new Date() }).where(eq(listings.id, row.id));
      await this.db.insert(listingStatusEvents).values({
        id: randomUUID(),
        listingId: row.id,
        fromStatus: row.status,
        toStatus: 'archived',
        reasonCode: 'catalogue_replaced_demo',
      });
      archived += 1;
    }
    return archived;
  }

  private async insertDetails(assetId: string, type: CatalogueListing['type'], details: Record<string, unknown>) {
    switch (type) {
      case 'accommodation_unit':
        await this.db.insert(accommodationDetails).values({ assetId, ...(details as object) });
        break;
      case 'land_parcel':
        await this.db.insert(landDetails).values({ assetId, ...(details as object) });
        break;
      case 'vehicle':
        await this.db.insert(vehicleDetails).values({ assetId, ...(details as object) });
        break;
      case 'property':
        await this.db.insert(propertyDetails).values({ assetId, ...(details as object) });
        break;
      case 'equipment':
        await this.db.insert(equipmentDetails).values({ assetId, ...(details as object) });
        break;
      default:
        break;
    }
  }
}
