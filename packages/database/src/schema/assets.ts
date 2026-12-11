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
  toilets: integer('toilets'),
  kitchens: integer('kitchens'),
  floors: integer('floors'),
  yearBuilt: integer('year_built'),
  builtInWardrobes: boolean('built_in_wardrobes'),
  waterHeater: boolean('water_heater'),
  balconyOrTerrace: boolean('balcony_or_terrace'),
  sharedPool: boolean('shared_pool'),
  fittedKitchen: boolean('fitted_kitchen'),
  servantQuarter: boolean('servant_quarter'),
  petsAllowed: boolean('pets_allowed'),
  availableFrom: text('available_from'),
  condition: text('condition'),
  furnished: text('furnished'), // furnished | unfurnished | partially_furnished
  hasParking: boolean('has_parking'),
  parkingSpaces: integer('parking_spaces'),
  amenities: jsonb('amenities').notNull().default([]),
  utilities: jsonb('utilities').notNull().default([]),
  securityFeatures: jsonb('security_features').notNull().default([]),
  /** Additional charges are seller-stated; never folded into headline price. */
  additionalChargesNotes: text('additional_charges_notes'),
  availabilityNotes: text('availability_notes'),
  termsNotes: text('terms_notes'),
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
  toilets: integer('toilets'),
  ensuiteBathrooms: integer('ensuite_bathrooms'),
  kitchenAccess: text('kitchen_access'), // full_kitchen | kitchenette | shared_kitchen | none
  petsAllowed: boolean('pets_allowed'),
  amenities: jsonb('amenities').notNull().default([]),
  houseRules: text('house_rules'),
  checkInPolicy: text('check_in_policy'),
  checkOutPolicy: text('check_out_policy'),
  minStayNights: integer('min_stay_nights'),
  maxStayNights: integer('max_stay_nights'),
  floorAreaSqm: doublePrecision('floor_area_sqm'),
  furnished: text('furnished'),
  hasParking: boolean('has_parking'),
  parkingSpaces: integer('parking_spaces'),
  utilities: jsonb('utilities').notNull().default([]),
  securityFeatures: jsonb('security_features').notNull().default([]),
  condition: text('condition'),
  availabilityNotes: text('availability_notes'),
  additionalChargesNotes: text('additional_charges_notes'),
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
  hasElectricity: text('has_electricity'), // on_plot | nearby | none | unknown
  hasWater: text('has_water'), // on_plot | nearby | none | unknown
  fenced: boolean('fenced'),
  titled: text('titled'), // titled | right_of_occupancy | customary | unclear | unknown
  utilitiesNotes: text('utilities_notes'),
  terrainNotes: text('terrain_notes'),
  /** unreviewed | document_reviewed | location_visited — never "legally cleared". */
  evidenceState: text('evidence_state').notNull().default('unreviewed'),
  landType: text('land_type'), // residential | agricultural | commercial | mixed
  plotReference: text('plot_reference'),
  intendedUse: text('intended_use'),
  zoningNotes: text('zoning_notes'),
  boundaryNotes: text('boundary_notes'),
  coordinatesNote: text('coordinates_note'),
  documentationNotes: text('documentation_notes'),
  saleOrLeaseTerms: text('sale_or_lease_terms'),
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
  vehicleCategory: text('vehicle_category'), // car | van | suv | pickup | motorcycle | truck
  engineCapacityCc: integer('engine_capacity_cc'),
  insuranceStatus: text('insurance_status'),
  rentalAvailability: text('rental_availability'),
  driverOptions: text('driver_options'), // self_drive | chauffeur | either
  rentalConditionsNotes: text('rental_conditions_notes'),
  drivetrain: text('drivetrain'), // fwd | rwd | awd | 4wd
  colour: text('colour'),
  seatingCapacity: integer('seating_capacity'),
  features: jsonb('features').notNull().default([]),
  serviceHistoryNotes: text('service_history_notes'),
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
  year: integer('year'),
  technicalSpecs: text('technical_specs'),
  powerRequirements: text('power_requirements'),
  rentalOrSaleTerms: text('rental_or_sale_terms'),
  availabilityNotes: text('availability_notes'),
  deliveryNotes: text('delivery_notes'),
  modelYear: integer('model_year'),
  serialNumberMasked: text('serial_number_masked'),
  fuelType: text('fuel_type'),
  transportNotes: text('transport_notes'),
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
