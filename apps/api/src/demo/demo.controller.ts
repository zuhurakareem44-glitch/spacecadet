/**
 * Demo surface for local development (§14.3 environments) and Bubbly Preview.
 * Seeds a believable Mwanza marketplace — accommodation, land, vehicle,
 * property — under the Acme/Lakeview demo seller so the web app has real
 * data to render end-to-end (search → listing → enquiry → booking hold →
 * sandbox payment → ledger). Idempotent: safe to call repeatedly.
 * Disabled in production: demo data must never masquerade as live supply.
 */
import { Controller, Post } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  accommodationDetails,
  assetLocations,
  assets,
  landDetails,
  listings,
  listingContentVersions,
  listingOffers,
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

const DEMO_PARTY_NAME = 'Lakeview Stays Ltd';

interface DemoListingSpec {
  title: string;
  description: string;
  categorySlug: string;
  type: 'accommodation_unit' | 'land_parcel' | 'vehicle' | 'property';
  amountMinor: string;
  priceUnit: 'per_night' | 'per_month' | 'total' | 'per_day';
  transactionMode: 'managed_booking' | 'enquiry_only' | 'offer_and_deal';
  localitySlug: string;
  latitude: number;
  longitude: number;
  details: Record<string, unknown>;
  negotiationEnabled?: boolean;
}

const DEMO_LISTINGS: DemoListingSpec[] = [
  {
    title: 'Sunny serviced apartment near Rock City',
    description:
      'Bright self-catering apartment with lake views, fast Wi-Fi, backup power and a private terrace. Ideal for consultants and families staying in Mwanza.',
    categorySlug: 'stays',
    type: 'accommodation_unit',
    amountMinor: '8500000', // TZS 85,000.00 per night
    priceUnit: 'per_night',
    transactionMode: 'managed_booking',
    localitySlug: 'rock-city',
    latitude: -2.4831,
    longitude: 32.8833,
    details: { unitKind: 'serviced_apartment', guestCapacity: 4, bedrooms: 2, beds: 3, bathrooms: 2, amenities: ['wifi', 'parking', 'backup_power', 'kitchen'] },
  },
  {
    title: 'Family guesthouse with garden — Nyasaka',
    description:
      'Quiet guesthouse with a mature garden, housekeeper on request and secure parking. Five minutes from the ferry landing.',
    categorySlug: 'stays',
    type: 'accommodation_unit',
    amountMinor: '12000000',
    priceUnit: 'per_night',
    transactionMode: 'managed_booking',
    localitySlug: 'nyasaka',
    latitude: -2.575,
    longitude: 32.9,
    details: { unitKind: 'guesthouse_unit', guestCapacity: 6, bedrooms: 3, beds: 4, bathrooms: 2, amenities: ['garden', 'parking'] },
  },
  {
    title: 'Residential plot, 800 sqm — Igoma (title available)',
    description:
      'Level residential plot with road frontage and water/electricity nearby Io. Seller can share survey plan on viewing. Asking price negotiable.',
    categorySlug: 'land',
    type: 'land_parcel',
    amountMinor: '4500000000', // TZS 45,000,000 total
    priceUnit: 'total',
    transactionMode: 'offer_and_deal',
    localitySlug: 'igoma',
    latitude: -2.545,
    longitude: 32.925,
    details: { landUseClaim: 'Residential', areaValue: 800, areaUnit: 'sqm', areaSqmNormalized: 800, evidenceState: 'unreviewed' },
    negotiationEnabled: true,
  },
  {
    title: 'Toyota RAV4, 2019 — daily hire with driver options',
    description:
      'Well-maintained RAV4, recent service, insurance included. Self-drive or chauffeur available across Mwanza region.',
    categorySlug: 'vehicles',
    type: 'vehicle',
    amountMinor: '15000000', // TZS 150,000 per day
    priceUnit: 'per_day',
    transactionMode: 'managed_booking',
    localitySlug: 'mwanza-city-centre',
    latitude: -2.5164,
    longitude: 32.9017,
    details: { make: 'Toyota', model: 'RAV4', year: 2019, bodyType: 'SUV', mileageKm: 98000, transmission: 'automatic', fuelEnergy: 'petrol', passengerCapacity: 5, registrationStatus: 'registered' },
  },
  {
    title: 'Three-bed house for long-term rent — Kitangiri',
    description:
      'Spacious family home with fenced plot, borehole water and staff quarters. Available from 1 January, viewing by appointment.',
    categorySlug: 'residential-property',
    type: 'property',
    amountMinor: '180000000', // TZS 1,800,000 per month
    priceUnit: 'per_month',
    transactionMode: 'enquiry_only',
    localitySlug: 'kitangiri',
    latitude: -2.56,
    longitude: 32.86,
    details: { propertyKind: 'house', bedrooms: 3, bathrooms: 2, furnished: 'unfurnished' },
  },
];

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
    // enquiry replies, no conversation participation) — the personal-party
    // handoff promised in AuthService.ensurePersonalParty was never wired.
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

    let created = 0;
    let skipped = 0;
    const listingIds: string[] = [];
    for (const spec of DEMO_LISTINGS) {
      const existingListings = await this.db.select().from(listings).where(eq(listings.categorySlug, spec.categorySlug));
      const duplicate = existingListings.find((l) => l.representedPartyId === partyId);
      // Idempotency: skip if this exact demo set is already present (5+ listings for party).
      const partyListings = await this.db.select().from(listings).where(eq(listings.representedPartyId, partyId));
      if (partyListings.length >= DEMO_LISTINGS.length) {
        skipped = partyListings.length;
        listingIds.push(...partyListings.map((l) => l.id));
        break;
      }
      void duplicate;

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
      const slug = `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}-${listingId.slice(0, 6)}`;
      await this.db.insert(listings).values({
        id: listingId,
        slug,
        assetId,
        representedPartyId: partyId,
        categorySlug: spec.categorySlug,
        status: 'published',
        countryCode: 'TZ',
        locale: 'en',
        publishedAt: new Date(),
        lastConfirmedAt: new Date(),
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
        feesMinor: spec.transactionMode === 'managed_booking' ? BigInt('500000') : null,
        depositMinor: spec.transactionMode === 'managed_booking' ? BigInt('2000000') : null,
        cancellationPolicyVersion: 'tz-stays-v1',
        negotiationEnabled: spec.negotiationEnabled ?? false,
        isActive: true,
      });
      created += 1;
      listingIds.push(listingId);
    }
    return { partyId, created, skipped, listingIds, total: listingIds.length };
  }

  private async insertDetails(assetId: string, type: DemoListingSpec['type'], details: Record<string, unknown>) {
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
      default:
        break;
    }
  }
}
