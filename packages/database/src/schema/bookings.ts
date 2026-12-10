/**
 * Bookings (SPEC §7.6). Concurrency is enforced at the DB transaction boundary:
 * the booking service locks the asset row, expires stale holds, checks overlaps
 * and inserts the hold in ONE transaction (see apps/api booking service).
 * Bookings snapshot price/policy at creation (BKG-008); refunds have their own
 * lifecycle and never erase booking history (§6.7).
 */
import { relations } from 'drizzle-orm';
import {
  bigint,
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
import { assets } from './assets.js';
import { parties, users } from './identity.js';
import { listingOffers } from './listings.js';

export const bookingStatusEnum = pgEnum('booking_status', [
  'draft',
  'held',
  'pending_payment',
  'confirmed',
  'in_progress',
  'completed',
  'expired',
  'payment_failed',
  'cancelled_by_customer',
  'cancelled_by_seller',
  'no_show',
  'disputed',
]);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The reserved unit (individual asset, ADR-011). */
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => listingOffers.id),
    customerPartyId: uuid('customer_party_id')
      .notNull()
      .references(() => parties.id),
    customerUserId: uuid('customer_user_id').references(() => users.id),
    sellerPartyId: uuid('seller_party_id')
      .notNull()
      .references(() => parties.id),
    status: bookingStatusEnum('status').notNull().default('held'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    timeZone: text('time_zone').notNull().default('Africa/Dar_es_Salaam'),
    /** Frozen totals (minor units) — seller price edits never rewrite these. */
    totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
    cancellationPolicyVersion: text('cancellation_policy_version').notNull(),
    /** Explicit hold expiry (BKG-005); cleared on confirm/terminal. */
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
    /** Idempotency for retry-safe hold creation (PAY-006 pattern). */
    idempotencyKey: text('idempotency_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('bookings_asset_status_idx').on(table.assetId, table.status),
    index('bookings_asset_range_idx').on(table.assetId, table.startsAt, table.endsAt),
    index('bookings_customer_idx').on(table.customerPartyId),
    index('bookings_seller_idx').on(table.sellerPartyId),
    index('bookings_hold_expiry_idx').on(table.holdExpiresAt),
    unique('bookings_idempotency_unique').on(table.idempotencyKey),
  ],
);

export const bookingEvents = pgTable(
  'booking_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fromStatus: bookingStatusEnum('from_status'),
    toStatus: bookingStatusEnum('to_status').notNull(),
    eventType: text('event_type').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    actorLabel: text('actor_label').notNull().default('user'),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('booking_events_booking_idx').on(table.bookingId, table.createdAt)],
);

export const bookingCharges = pgTable(
  'booking_charges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // base | cleaning_fee | service_fee | deposit | tax | platform_fee | discount
    label: text('label').notNull(),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
  },
  (table) => [index('booking_charges_booking_idx').on(table.bookingId)],
);

export const bookingCancellations = pgTable('booking_cancellations', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id),
  cancelledByRole: text('cancelled_by_role').notNull(), // customer | seller
  reason: text('reason'),
  policyVersion: text('policy_version').notNull(),
  /** Calculated refund expectation snapshot (minor units). */
  expectedRefundMinor: bigint('expected_refund_minor', { mode: 'bigint' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bookingParticipants = pgTable(
  'booking_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    displayName: text('display_name'),
    role: text('role').notNull().default('guest'),
  },
  (table) => [index('booking_participants_booking_idx').on(table.bookingId)],
);

export const availabilityRules = pgTable(
  'availability_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    ruleType: text('rule_type').notNull().default('recurring'), // recurring | seasonal
    /** JSON rule: daysOfWeek, open/close times, season windows (display tz aware). */
    ruleJson: jsonb('rule_json').notNull().default({}),
    isAvailableByDefault: integer('is_available_by_default').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('availability_rules_asset_idx').on(table.assetId)],
);

export const availabilityExceptions = pgTable(
  'availability_exceptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    kind: text('kind').notNull().default('blocked'), // blocked | available_override
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('availability_exceptions_asset_range_idx').on(table.assetId, table.startsAt, table.endsAt)],
);

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  asset: one(assets, { fields: [bookings.assetId], references: [assets.id] }),
  offer: one(listingOffers, { fields: [bookings.offerId], references: [listingOffers.id] }),
  events: many(bookingEvents),
  charges: many(bookingCharges),
  cancellations: many(bookingCancellations),
  participants: many(bookingParticipants),
}));
