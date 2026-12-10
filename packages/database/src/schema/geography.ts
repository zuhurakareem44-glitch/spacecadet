/**
 * Geography & localization (SPEC §7.4). Country is data-driven: hierarchy depth,
 * currency, locale and time zone are configuration, never hardcoded (§10.1).
 * Coordinates are stored as plain double precision in v1 schema and indexed;
 * PostGIS geometry columns can replace them when the Neon plan proves support
 * (ADR-001/ADR-006) without changing the API.
 */
import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { assets } from './assets.js';

export const countries = pgTable('countries', {
  code: text('code').primaryKey(), // ISO 3166-1 alpha-2
  name: text('name').notNull(),
  defaultLocale: text('default_locale').notNull().default('en'),
  defaultCurrency: text('default_currency').notNull().default('TZS'),
  defaultTimeZone: text('default_time_zone').notNull().default('Africa/Dar_es_Salaam'),
  callingCode: text('calling_code').notNull(),
  /** Activation requires the full country-launch checklist (§10.1) — row ≠ live. */
  isActive: boolean('is_active').notNull().default(false),
  hierarchyLevels: text('hierarchy_levels').array().notNull().default(['region', 'district', 'ward']),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const currencies = pgTable('currencies', {
  code: text('code').primaryKey(), // ISO 4217
  exponent: integer('exponent').notNull(),
  isActive: boolean('is_active').notNull().default(false),
});

export const administrativeAreas = pgTable(
  'administrative_areas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    countryCode: text('country_code')
      .notNull()
      .references(() => countries.code),
    parentId: uuid('parent_id'),
    level: text('level').notNull(), // e.g. region | district | ward (configurable depth)
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('admin_areas_country_idx').on(table.countryCode),
    index('admin_areas_parent_idx').on(table.parentId),
  ],
);

export const localities = pgTable(
  'localities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    countryCode: text('country_code')
      .notNull()
      .references(() => countries.code),
    administrativeAreaId: uuid('administrative_area_id').references(() => administrativeAreas.id),
    kind: text('kind').notNull().default('city'), // city | town | village | suburb | neighbourhood
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('localities_country_slug_unique').on(table.countryCode, table.slug),
    index('localities_country_idx').on(table.countryCode),
  ],
);

/** Internal asset location with privacy precision (§9.4). Exact points never
 *  leak publicly when the seller chose approximate/hidden display (MKT-004). */
export const assetLocations = pgTable(
  'asset_locations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    localityId: uuid('locality_id').references(() => localities.id),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    /** exact | approximate | hidden — public display policy (§9.4) */
    publicPrecision: text('public_precision').notNull().default('approximate'),
    /** seller pin | geocoder | survey | field_visit */
    source: text('source').notNull().default('seller_pin'),
    accuracyMeters: integer('accuracy_meters'),
    addressText: text('address_text'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('asset_locations_asset_idx').on(table.assetId)],
);

/** Land boundary geometry reference (§7.4). A user-submitted polygon is NOT a
 *  certified cadastral boundary (§9.4); review state is mandatory. */
export const landBoundaries = pgTable(
  'land_boundaries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    /** GeoJSON polygon; replaced by PostGIS geometry when available. */
    boundaryGeojson: text('boundary_geojson').notNull(),
    source: text('source').notNull().default('seller_submitted'),
    coordinateRefSystem: text('coordinate_ref_system').notNull().default('EPSG:4326'),
    reviewState: text('review_state').notNull().default('unreviewed'), // unreviewed | reviewed | rejected
    isPublic: boolean('is_public').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('land_boundaries_asset_idx').on(table.assetId)],
);

export const countryPolicyVersions = pgTable(
  'country_policy_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    countryCode: text('country_code')
      .notNull()
      .references(() => countries.code),
    version: text('version').notNull(),
    policyJson: text('policy_json').notNull().default('{}'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('country_policy_unique').on(table.countryCode, table.version)],
);

export const administrativeAreasRelations = relations(administrativeAreas, ({ one, many }) => ({
  country: one(countries, { fields: [administrativeAreas.countryCode], references: [countries.code] }),
  parent: one(administrativeAreas, {
    fields: [administrativeAreas.parentId],
    references: [administrativeAreas.id],
    relationName: 'adminAreaParent',
  }),
  children: many(administrativeAreas, { relationName: 'adminAreaParent' }),
  localities: many(localities),
}));

export const localitiesRelations = relations(localities, ({ one }) => ({
  country: one(countries, { fields: [localities.countryCode], references: [countries.code] }),
  administrativeArea: one(administrativeAreas, {
    fields: [localities.administrativeAreaId],
    references: [administrativeAreas.id],
  }),
}));
