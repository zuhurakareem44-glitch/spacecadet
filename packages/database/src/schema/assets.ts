/**
 * Assets (SPEC §5.2, §7.2). Common root + typed detail tables with real FKs —
 * never polymorphic subject_type/subject_id references. Ownership/authority is
 * recorded on asset_parties; it is never inferred from who created a listing.
 */
import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { parties } from './identity.js';
import { countries, localities } from './geography.js';

export const assetTypeEnum = pgEnum('asset_type', [
  'accommodation_unit',
  'property',
  'land_parcel',
  'vehicle',
  'equipment',
  'other',
]);

export type AssetType = (typeof assetTypeEnum.enumValues)[number];

export const assetLifecycleEnum = pgEnum('asset_lifecycle', [
  'active',
  'archived',
  'deleted',
]);

export const assetPartyRoleEnum = pgEnum('asset_party_role', [
  'owner',
  'manager',
  'agent',
  'authorized_advertiser',
]);

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: assetTypeEnum('type').notNull(),
    /** Parent asset for hierarchy: building → apartment, parcel → plot, fleet → vehicle. */
    parentAssetId: uuid('parent_asset_id'),
    countryCode: text('country_code')
      .notNull()
      .references(() => countries.code),
    localityId: uuid('locality_id').references(() => localities.id),
    /** Owning/representing party context (§7.10 tenant ownership). */
    primaryPartyId: uuid('primary_party_id').references(() => parties.id),
    lifecycle: assetLifecycleEnum('lifecycle').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('assets_parent_idx').on(table.parentAssetId),
    index('assets_party_idx').on(table.primaryPartyId),
    index('assets_type_country_idx').on(table.type, table.countryCode),
  ],
);

/** Self-referential parent FK (declared after the table to keep Drizzle simple). */
export const assetRelationships = pgTable(
  'asset_relationships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    relatedAssetId: uuid('related_asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    relationshipType: text('relationship_type').notNull(), // parent_child | subdivision | fleet_member | related
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('asset_relationships_unique').on(table.assetId, table.relatedAssetId, table.relationshipType),
  ],
);

export const assetParties = pgTable(
  'asset_parties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    partyId: uuid('party_id')
      .notNull()
      .references(() => parties.id, { onDelete: 'cascade' }),
    role: assetPartyRoleEnum('role').notNull(),
    /** Authority is distinct from ownership (§5.1.5, TRU-006). */
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validTo: timestamp('valid_to', { withTimezone: true }),
    evidenceRef: text('evidence_ref'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('asset_parties_unique').on(table.assetId, table.partyId, table.role),
    index('asset_parties_asset_idx').on(table.assetId),
    index('asset_parties_party_idx').on(table.partyId),
  ],
);

// --- Typed detail tables: one row per asset (unique FK), real referential integrity.

export const propertyDetails = pgTable('property_details', {
  assetId: uuid('asset_id')
    .primaryKey()
    .references(() => assets.id, { onDelete: 'cascade' }),
  propertyKind: text('property_kind'), // house | apartment | office | shop | warehouse …
  floorAreaSqm: doublePrecision('floor_area_sqm'),
  plotAreaSqm: doublePrecision('plot_area_sqm'),
  bedrooms: integer('bedrooms'),
  bathrooms: integer('bathrooms'),
  condition: text('condition'),
  furnished: text('furnished'), // furnished | unfurnished | partially_furnished
  hasParking: boolean('has_parking'),
});

export const accommodationDetails = pgTable('accommodation_details', {
  assetId: uuid('asset_id')
    .primaryKey()
    .references(() => assets.id, { onDelete: 'cascade' }),
  unitKind: text('unit_kind'), // room | guesthouse_unit | serviced_apartment | holiday_home
  guestCapacity: integer('guest_capacity'),
  bedrooms: integer('bedrooms'),
  beds: integer('beds'),
  bathrooms: integer('bathrooms'),
  amenities: jsonb('amenities').notNull().default([]),
  houseRules: text('house_rules'),
  checkInPolicy: text('check_in_policy'),
  checkOutPolicy: text('check_out_policy'),
  minStayNights: integer('min_stay_nights'),
  maxStayNights: integer('max_stay_nights'),
});

export const landDetails = pgTable('land_details', {
  assetId: uuid('asset_id')
    .primaryKey()
    .references(() => assets.id, { onDelete: 'cascade' }),
  /** Seller claim until verified — evidence state is a separate field (§6.4 land). */
  landUseClaim: text('land_use_claim'),
  areaValue: doublePrecision('area_value'),
  /** Normalized unit for comparison: sqm | hectare | acre */
  areaUnit: text('area_unit').notNull().default('sqm'),
  areaSqmNormalized: doublePrecision('area_sqm_normalized'),
  hasRoadAccess: text('has_road_access'),
  utilitiesNotes: text('utilities_notes'),
  terrainNotes: text('terrain_notes'),
  /** unreviewed | document_reviewed | location_visited — never "legally cleared". */
  evidenceState: text('evidence_state').notNull().default('unreviewed'),
});

export const vehicleDetails = pgTable('vehicle_details', {
  assetId: uuid('asset_id')
    .primaryKey()
    .references(() => assets.id, { onDelete: 'cascade' }),
  make: text('make'),
  model: text('model'),
  trim: text('trim'),
  year: integer('year'),
  bodyType: text('body_type'),
  mileageKm: integer('mileage_km'),
  transmission: text('transmission'),
  fuelEnergy: text('fuel_energy'),
  passengerCapacity: integer('passenger_capacity'),
  condition: text('condition'),
  /** Registration status is not the registration number (private table below). */
  registrationStatus: text('registration_status'),
});

export const equipmentDetails = pgTable('equipment_details', {
  assetId: uuid('asset_id')
    .primaryKey()
    .references(() => assets.id, { onDelete: 'cascade' }),
  equipmentKind: text('equipment_kind'),
  make: text('make'),
  model: text('model'),
  capacityNotes: text('capacity_notes'),
  condition: text('condition'),
  requiresOperator: text('requires_operator'),
  deliveryOptions: jsonb('delivery_options').notNull().default([]),
  safetyRequirements: text('safety_requirements'),
});

/** Restricted identifiers (registration/chassis/document refs). Never public. */
export const assetIdentifiersPrivate = pgTable(
  'asset_identifiers_private',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // registration | chassis | vin | title_ref | survey_ref
    value: text('value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('asset_identifiers_asset_idx').on(table.assetId)],
);

export const assetsRelations = relations(assets, ({ one, many }) => ({
  parent: one(assets, {
    fields: [assets.parentAssetId],
    references: [assets.id],
    relationName: 'assetParent',
  }),
  children: many(assets, { relationName: 'assetParent' }),
  country: one(countries, { fields: [assets.countryCode], references: [countries.code] }),
  locality: one(localities, { fields: [assets.localityId], references: [localities.id] }),
  primaryParty: one(parties, { fields: [assets.primaryPartyId], references: [parties.id] }),
  parties: many(assetParties),
  propertyDetail: one(propertyDetails, { fields: [assets.id], references: [propertyDetails.assetId] }),
  accommodationDetail: one(accommodationDetails, { fields: [assets.id], references: [accommodationDetails.assetId] }),
  landDetail: one(landDetails, { fields: [assets.id], references: [landDetails.assetId] }),
  vehicleDetail: one(vehicleDetails, { fields: [assets.id], references: [vehicleDetails.assetId] }),
  equipmentDetail: one(equipmentDetails, { fields: [assets.id], references: [equipmentDetails.assetId] }),
}));

export const assetPartiesRelations = relations(assetParties, ({ one }) => ({
  asset: one(assets, { fields: [assetParties.assetId], references: [assets.id] }),
  party: one(parties, { fields: [assetParties.partyId], references: [parties.id] }),
}));
