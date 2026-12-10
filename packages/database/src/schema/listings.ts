/**
 * Listings & offers (SPEC §5.3, §7.3). A listing advertises exactly ONE asset;
 * commercial terms live on offers, separately from descriptive content, and
 * price history is auditable (LST-008). Each offer declares ONE transaction
 * mode (§4.3) and one currency with integer minor units (PAY-010).
 */
import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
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
import { sql } from 'drizzle-orm';
import { assets } from './assets.js';
import { parties, users } from './identity.js';

export const listingStatusEnum = pgEnum('listing_status', [
  'draft',
  'submitted',
  'under_review',
  'published',
  'paused',
  'rejected',
  'expired',
  'sold',
  'rented',
  'archived',
  'moderation_hold',
]);

export const transactionModeEnum = pgEnum('transaction_mode', [
  'managed_booking',
  'enquiry_only',
  'offer_and_deal',
  'external_transaction',
]);

export const priceUnitEnum = pgEnum('price_unit', [
  'per_night',
  'per_week',
  'per_month',
  'per_day',
  'per_hour',
  'per_acre',
  'per_sqm',
  'total',
]);

export const listings = pgTable(
  'listings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').unique(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    /** Creator ≠ owner: represented party is explicit (LST-004). */
    createdByUserId: uuid('created_by_user_id').references(() => users.id),
    representedPartyId: uuid('represented_party_id')
      .notNull()
      .references(() => parties.id),
    categorySlug: text('category_slug').notNull(),
    status: listingStatusEnum('status').notNull().default('draft'),
    countryCode: text('country_code').notNull().default('TZ'),
    locale: text('locale').notNull().default('en'),
    timeZone: text('time_zone').notNull().default('Africa/Dar_es_Salaam'),
    /** Optimistic-concurrency version for concurrent edits (§8.6). */
    version: integer('version').notNull().default(1),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    /** Seller must periodically confirm accuracy (§11.3 freshness). */
    lastConfirmedAt: timestamp('last_confirmed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('listings_asset_idx').on(table.assetId),
    index('listings_party_status_idx').on(table.representedPartyId, table.status),
    index('listings_status_country_idx').on(table.status, table.countryCode),
    index('listings_category_status_idx').on(table.categorySlug, table.status),
  ],
);

export const listingContentVersions = pgTable(
  'listing_content_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    locale: text('locale').notNull().default('en'),
    editedByUserId: uuid('edited_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('listing_content_version_unique').on(table.listingId, table.version)],
);

export const listingOffers = pgTable(
  'listing_offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    transactionMode: transactionModeEnum('transaction_mode').notNull(),
    /** Integer minor units + ISO code/exponent (PAY-010). Never float. */
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(), // ISO 4217
    currencyExponent: integer('currency_exponent').notNull(),
    priceUnit: priceUnitEnum('price_unit').notNull(),
    /** Itemized extras kept explicit rather than folded into headline price (§10.3). */
    feesMinor: bigint('fees_minor', { mode: 'bigint' }),
    depositMinor: bigint('deposit_minor', { mode: 'bigint' }),
    minDurationDays: integer('min_duration_days'),
    maxDurationDays: integer('max_duration_days'),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validTo: timestamp('valid_to', { withTimezone: true }),
    cancellationPolicyVersion: text('cancellation_policy_version'),
    negotiationEnabled: boolean('negotiation_enabled').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    /** Versioned so edits are traceable (LST-008). */
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('listing_offers_listing_idx').on(table.listingId),
    check('listing_offers_amount_positive', sql`${table.amountMinor} > 0`),
  ],
);

export const listingPriceHistory = pgTable(
  'listing_price_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => listingOffers.id, { onDelete: 'cascade' }),
    oldAmountMinor: bigint('old_amount_minor', { mode: 'bigint' }),
    newAmountMinor: bigint('new_amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
    priceUnit: priceUnitEnum('price_unit'),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('listing_price_history_offer_idx').on(table.offerId)],
);

export const listingMedia = pgTable(
  'listing_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    /** Object key in the PUBLIC media bucket only (§9.1 separation). */
    objectKey: text('object_key').notNull(),
    mediaType: text('media_type').notNull().default('image'), // image | video
    sortOrder: integer('sort_order').notNull().default(0),
    isCover: boolean('is_cover').notNull().default(false),
    /** pending_processing | approved | rejected (quarantine flow §9.2) */
    moderationState: text('moderation_state').notNull().default('pending_processing'),
    checksumSha256: text('checksum_sha256'),
    widthPx: integer('width_px'),
    heightPx: integer('height_px'),
    /** Upload-intent lifecycle (§9.2): intent issued → completed → quarantined.
     *  processingState: intent_pending | uploaded | quarantined | approved | rejected */
    processingState: text('processing_state').notNull().default('intent_pending'),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id),
    declaredContentType: text('declared_content_type'),
    declaredSizeBytes: integer('declared_size_bytes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('listing_media_listing_idx').on(table.listingId)],
);

export const listingStatusEvents = pgTable(
  'listing_status_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    fromStatus: listingStatusEnum('from_status'),
    toStatus: listingStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    reasonCode: text('reason_code'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('listing_status_events_listing_idx').on(table.listingId)],
);

export const listingReports = pgTable(
  'listing_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    reporterUserId: uuid('reporter_user_id').references(() => users.id),
    reason: text('reason').notNull(),
    details: text('details'),
    status: text('status').notNull().default('open'), // open | reviewing | actioned | dismissed
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('listing_reports_listing_idx').on(table.listingId)],
);

export const savedListings = pgTable(
  'saved_listings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('saved_listings_unique').on(table.userId, table.listingId)],
);

/** Recently-viewed listings per user (Directive §3.3): one row per
 *  (user, listing), lastViewedAt refreshed on each detail view. */
export const listingViews = pgTable(
  'listing_views',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    lastViewedAt: timestamp('last_viewed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('listing_views_unique').on(table.userId, table.listingId),
    index('listing_views_user_idx').on(table.userId, table.lastViewedAt),
  ],
);

export const bulkImportJobs = pgTable('bulk_import_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationPartyId: uuid('organization_party_id')
    .notNull()
    .references(() => parties.id),
  status: text('status').notNull().default('pending'), // pending | validating | completed | failed
  totalRows: integer('total_rows').notNull().default(0),
  succeededRows: integer('succeeded_rows').notNull().default(0),
  failedRows: integer('failed_rows').notNull().default(0),
  createdByUserId: uuid('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

export const bulkImportRows = pgTable(
  'bulk_import_rows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => bulkImportJobs.id, { onDelete: 'cascade' }),
    rowNumber: integer('row_number').notNull(),
    rawJson: jsonb('raw_json').notNull().default({}),
    /** Imports never silently publish unverified records (LST-009). */
    validationErrors: jsonb('validation_errors').notNull().default([]),
    resultingListingId: uuid('resulting_listing_id').references(() => listings.id),
    status: text('status').notNull().default('pending'),
  },
  (table) => [index('bulk_import_rows_job_idx').on(table.jobId)],
);

export const listingsRelations = relations(listings, ({ one, many }) => ({
  asset: one(assets, { fields: [listings.assetId], references: [assets.id] }),
  representedParty: one(parties, {
    fields: [listings.representedPartyId],
    references: [parties.id],
  }),
  offers: many(listingOffers),
  media: many(listingMedia),
  contentVersions: many(listingContentVersions),
  statusEvents: many(listingStatusEvents),
  reports: many(listingReports),
}));

export const listingOffersRelations = relations(listingOffers, ({ one, many }) => ({
  listing: one(listings, { fields: [listingOffers.listingId], references: [listings.id] }),
  priceHistory: many(listingPriceHistory),
}));
