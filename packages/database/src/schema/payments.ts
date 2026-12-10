/**
 * Payments & ledger (SPEC §7.7, §6.8). Intent ≠ attempt ≠ provider event.
 * Provider events land in a durable inbox, deduplicated by
 * (provider_account, provider_event_id) — repeated webhooks post once.
 * Journal entries balance per currency and are immutable; payouts table exists
 * but stays disabled until per-country clearance (PAY-014).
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
import { bookings } from './bookings.js';

export const providerAccounts = pgTable('provider_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  countryCode: text('country_code').notNull(),
  provider: text('provider').notNull(), // sandbox | <provider name after ADR-003>
  merchantRef: text('merchant_ref'),
  methodsJson: jsonb('methods_json').notNull().default([]),
  isEnabled: boolean('is_enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const paymentIntentStatusEnum = pgEnum('payment_intent_status', [
  'requires_payment_method',
  'processing',
  'requires_action',
  'captured',
  'failed',
  'cancelled',
  'partially_refunded',
  'refunded',
]);

export const paymentIntentPurposeEnum = pgEnum('payment_intent_purpose', [
  'booking_payment',
  'refund',
]);

export const paymentIntents = pgTable(
  'payment_intents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    providerAccountId: uuid('provider_account_id')
      .notNull()
      .references(() => providerAccounts.id),
    bookingId: uuid('booking_id').references(() => bookings.id),
    purpose: paymentIntentPurposeEnum('purpose').notNull().default('booking_payment'),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
    refundedMinor: bigint('refunded_minor', { mode: 'bigint' }).notNull(),
    status: paymentIntentStatusEnum('status').notNull().default('requires_payment_method'),
    idempotencyKey: text('idempotency_key').notNull(),
    providerReference: text('provider_reference'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('payment_intents_idempotency_unique').on(table.idempotencyKey),
    index('payment_intents_booking_idx').on(table.bookingId),
    check('payment_intents_amount_positive', sql`${table.amountMinor} > 0`),
    check(
      'payment_intents_refund_within_amount',
      sql`${table.refundedMinor} >= 0 AND ${table.refundedMinor} <= ${table.amountMinor}`,
    ),
  ],
);

export const paymentAttemptStatusEnum = pgEnum('payment_attempt_status', [
  'created',
  'sent_to_provider',
  'pending',
  'succeeded',
  'failed',
  'timed_out',
]);

export const paymentAttempts = pgTable(
  'payment_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    paymentIntentId: uuid('payment_intent_id')
      .notNull()
      .references(() => paymentIntents.id, { onDelete: 'cascade' }),
    providerReference: text('provider_reference'),
    status: paymentAttemptStatusEnum('status').notNull().default('created'),
    /** Redacted provider request/response summaries — never secrets or PAN. */
    requestJson: jsonb('request_json').notNull().default({}),
    responseJson: jsonb('response_json').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('payment_attempts_intent_idx').on(table.paymentIntentId)],
);

export const providerEventStatusEnum = pgEnum('provider_event_status', [
  'received',
  'processed',
  'duplicate_ignored',
  'failed_processing',
]);

/** Durable webhook inbox (PAY-003/004). Unique key enforces exactly-once effect. */
export const providerEvents = pgTable(
  'provider_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    providerAccountId: uuid('provider_account_id')
      .notNull()
      .references(() => providerAccounts.id),
    providerEventId: text('provider_event_id').notNull(),
    eventType: text('event_type').notNull(),
    /** Signature-verified raw payload (redacted at rest policy layer). */
    rawPayloadJson: jsonb('raw_payload_json').notNull().default({}),
    signatureValid: boolean('signature_valid').notNull().default(false),
    status: providerEventStatusEnum('status').notNull().default('received'),
    processingError: text('processing_error'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    unique('provider_events_dedupe_unique').on(table.providerAccountId, table.providerEventId),
    index('provider_events_status_idx').on(table.status),
  ],
);

export const refundStatusEnum = pgEnum('refund_status', [
  'requested',
  'processing',
  'succeeded',
  'failed',
  'cancelled',
]);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    paymentIntentId: uuid('payment_intent_id')
      .notNull()
      .references(() => paymentIntents.id),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
    reason: text('reason').notNull(),
    status: refundStatusEnum('status').notNull().default('requested'),
    idempotencyKey: text('idempotency_key').notNull(),
    providerReference: text('provider_reference'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('refunds_idempotency_unique').on(table.idempotencyKey),
    check('refunds_amount_positive', sql`${table.amountMinor} > 0`),
  ],
);

export const feeRules = pgTable(
  'fee_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    countryCode: text('country_code').notNull(),
    categorySlug: text('category_slug'),
    /** Basis points (100 = 1%). Zero until ADR-004 decides the fee model. */
    platformFeeBps: integer('platform_fee_bps').notNull().default(0),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
    validTo: timestamp('valid_to', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('fee_rules_country_idx').on(table.countryCode, table.categorySlug)],
);

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(), // e.g. provider_clearing_tzs
    name: text('name').notNull(),
    kind: text('kind').notNull(), // asset | liability | revenue | expense | equity
    currency: text('currency').notNull(),
  },
  (table) => [unique('ledger_accounts_code_currency_unique').on(table.code, table.currency)],
);

export const journalEntrySourceEnum = pgEnum('journal_entry_source', [
  'payment_captured',
  'refund_succeeded',
  'fee_recognized',
  'reversal',
  'adjustment',
  'settlement',
]);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryDate: timestamp('entry_date', { withTimezone: true }).notNull(),
    memo: text('memo').notNull(),
    sourceType: journalEntrySourceEnum('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    reversalOfEntryId: uuid('reversal_of_entry_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('journal_entries_source_idx').on(table.sourceType, table.sourceId)],
);

export const journalLines = pgTable(
  'journal_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    journalEntryId: uuid('journal_entry_id')
      .notNull()
      .references(() => journalEntries.id, { onDelete: 'cascade' }),
    ledgerAccountId: uuid('ledger_account_id')
      .notNull()
      .references(() => ledgerAccounts.id),
    side: text('side').notNull(), // debit | credit
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
  },
  (table) => [
    index('journal_lines_entry_idx').on(table.journalEntryId),
    index('journal_lines_account_idx').on(table.ledgerAccountId),
    check('journal_lines_amount_positive', sql`${table.amountMinor} > 0`),
    check('journal_lines_side_valid', sql`${table.side} IN ('debit', 'credit')`),
  ],
);

export const settlements = pgTable('settlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  providerAccountId: uuid('provider_account_id')
    .notNull()
    .references(() => providerAccounts.id),
  providerSettlementRef: text('provider_settlement_ref'),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: text('currency').notNull(),
  status: text('status').notNull().default('reported'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Disabled until per-market legal/provider/operational clearance (PAY-014). */
export const payouts = pgTable('payouts', {
  id: uuid('id').primaryKey().defaultRandom(),
  sellerPartyId: uuid('seller_party_id'),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: text('currency').notNull(),
  status: text('status').notNull().default('disabled'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reconciliationBatches = pgTable('reconciliation_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  providerAccountId: uuid('provider_account_id')
    .notNull()
    .references(() => providerAccounts.id),
  statementRef: text('statement_ref'),
  status: text('status').notNull().default('imported'), // imported | running | completed | failed
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reconciliationItems = pgTable(
  'reconciliation_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => reconciliationBatches.id, { onDelete: 'cascade' }),
    paymentIntentId: uuid('payment_intent_id').references(() => paymentIntents.id),
    providerReference: text('provider_reference'),
    /** matched | unmatched_provider | unmatched_spacecadet | amount_mismatch | duplicate */
    outcome: text('outcome').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('reconciliation_items_batch_idx').on(table.batchId)],
);

export const paymentIntentsRelations = relations(paymentIntents, ({ one, many }) => ({
  booking: one(bookings, { fields: [paymentIntents.bookingId], references: [bookings.id] }),
  attempts: many(paymentAttempts),
  refunds: many(refunds),
}));

export const journalEntriesRelations = relations(journalEntries, ({ many }) => ({
  lines: many(journalLines),
}));

export const journalLinesRelations = relations(journalLines, ({ one }) => ({
  entry: one(journalEntries, { fields: [journalLines.journalEntryId], references: [journalEntries.id] }),
  account: one(ledgerAccounts, { fields: [journalLines.ledgerAccountId], references: [ledgerAccounts.id] }),
}));
