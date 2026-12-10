/**
 * System & reliability (SPEC §7.9, §13.4): transactional outbox, idempotent
 * inbox, request idempotency keys, durable scheduled tasks, feature flags.
 * The DB — not the queue — is the source of truth for critical work.
 */
import { relations } from 'drizzle-orm';
import {
  boolean,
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
import { users } from './identity.js';

export const outboxStatusEnum = pgEnum('outbox_status', ['pending', 'delivered', 'dead_letter']);

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    aggregateType: text('aggregate_type').notNull(),
    aggregateId: text('aggregate_id').notNull(),
    type: text('type').notNull(),
    payloadJson: jsonb('payload_json').notNull().default({}),
    status: outboxStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(8),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    lastError: text('last_error'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  },
  (table) => [
    index('outbox_status_next_idx').on(table.status, table.nextAttemptAt),
    index('outbox_aggregate_idx').on(table.aggregateType, table.aggregateId),
  ],
);

/** Idempotent receipt of external/internal events by consumers (§13.4). */
export const inboxEvents = pgTable(
  'inbox_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    consumer: text('consumer').notNull(),
    eventKey: text('event_key').notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('inbox_events_consumer_key_unique').on(table.consumer, table.eventKey)],
);

/** Request-level idempotency for financial/retry-sensitive writes (PAY-006). */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    operation: text('operation').notNull(),
    /** Client-supplied key; uniqueness is per (actor, operation). */
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status'),
    responseJson: jsonb('response_json'),
    resourceKind: text('resource_kind'),
    resourceId: text('resource_id'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('idempotency_actor_operation_key_unique').on(
      table.actorUserId,
      table.operation,
      table.idempotencyKey,
    ),
  ],
);

/** Durable scheduled work recoverable from DB state (§13.4): hold expiry, etc. */
export const scheduledTasks = pgTable(
  'scheduled_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskType: text('task_type').notNull(), // expire_booking_hold | listing_freshness …
    payloadJson: jsonb('payload_json').notNull().default({}),
    runAt: timestamp('run_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('pending'), // pending | running | done | failed
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('scheduled_tasks_due_idx').on(table.status, table.runAt)],
);

export const featureFlags = pgTable('feature_flags', {
  key: text('key').primaryKey(),
  description: text('description'),
  enabled: boolean('enabled').notNull().default(false),
  owner: text('owner'),
  /** Flags must carry a review/expiry date (§19.3). */
  reviewBy: timestamp('review_by', { withTimezone: true }),
  rolloutJson: jsonb('rollout_json').notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const webhookDeliveryAttempts = pgTable(
  'webhook_delivery_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    webhookUrl: text('webhook_url').notNull(),
    eventType: text('event_type').notNull(),
    statusCode: integer('status_code'),
    error: text('error'),
    attemptNumber: integer('attempt_number').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('webhook_delivery_created_idx').on(table.createdAt)],
);

/** Analytics events (SPEC §17) — aggregate signals, no PII payloads. */
export const analyticsEvents = pgTable(
  'analytics_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventName: text('event_name').notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    countryCode: text('country_code'),
    categorySlug: text('category_slug'),
    channel: text('channel').notNull().default('web'),
    resourceKind: text('resource_kind'),
    resourceId: text('resource_id'),
    /** Anonymous/session-level context only — never phone/identity numbers. */
    contextJson: jsonb('context_json').notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('analytics_events_name_time_idx').on(table.eventName, table.occurredAt),
    index('analytics_events_resource_idx').on(table.resourceKind, table.resourceId),
  ],
);

export const outboxEventsRelations = relations(outboxEvents, ({ one }) => ({
  // Self-relation placeholder keeps relations import graph explicit.
  self: one(outboxEvents, { fields: [outboxEvents.id], references: [outboxEvents.id] }),
}));
