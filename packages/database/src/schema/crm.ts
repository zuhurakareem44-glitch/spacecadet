/**
 * CRM & deals (SPEC §7.5): enquiries, conversations, viewings, negotiation
 * offers (immutable; acceptance snapshots terms), deals, support cases.
 * Deal acceptance never implies payment or legal transfer (DEAL-006).
 */
import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { parties, users } from './identity.js';
import { listingOffers } from './listings.js';

export const enquiryStatusEnum = pgEnum('enquiry_status', [
  'new',
  'awaiting_seller',
  'responded',
  'viewing_scheduled',
  'negotiating',
  'deal_accepted',
  'closed_won',
  'closed_lost',
  'spam',
]);

export const enquiries = pgTable(
  'enquiries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => listingOffers.id),
    customerUserId: uuid('customer_user_id').references(() => users.id),
    customerPartyId: uuid('customer_party_id').references(() => parties.id),
    /** Responsible party/organization the enquiry is assigned to (CRM-002). */
    assignedPartyId: uuid('assigned_party_id')
      .notNull()
      .references(() => parties.id),
    assigneeUserId: uuid('assignee_user_id').references(() => users.id),
    status: enquiryStatusEnum('status').notNull().default('new'),
    message: text('message'),
    sourceChannel: text('source_channel').notNull().default('web'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('enquiries_offer_idx').on(table.offerId),
    index('enquiries_assigned_idx').on(table.assignedPartyId, table.status),
    index('enquiries_customer_idx').on(table.customerUserId),
  ],
);

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    enquiryId: uuid('enquiry_id').references(() => enquiries.id),
    bookingId: uuid('booking_id'),
    dealId: uuid('deal_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('conversations_updated_idx').on(table.updatedAt.desc())],
);

export const conversationParticipants = pgTable(
  'conversation_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    partyId: uuid('party_id').references(() => parties.id),
    role: text('role').notNull().default('participant'), // participant | support_observer
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  },
  (table) => [
    index('conversation_participants_conversation_idx').on(table.conversationId),
    index('conversation_participants_user_idx').on(table.userId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id').references(() => users.id),
    body: text('body').notNull(),
    /** active | flagged | removed (moderation state, CRM-009 reporting). */
    moderationState: text('moderation_state').notNull().default('active'),
    attachmentRefs: jsonb('attachment_refs').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    clientMessageId: text('client_message_id'),
  },
  (table) => [
    index('messages_conversation_idx').on(table.conversationId, table.createdAt),
    uniqueIndex('messages_client_message_id_unique')
      .on(table.conversationId, table.clientMessageId)
      .where(sql`${table.clientMessageId} IS NOT NULL`),
  ],
);

export const messageReads = pgTable(
  'message_reads',
  {
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.userId] })],
);

export const messageReports = pgTable(
  'message_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('message_reports_status_idx').on(table.status),
    index('message_reports_message_idx').on(table.messageId),
  ],
);

export const conversationMutes = pgTable(
  'conversation_mutes',
  {
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mutedUntil: timestamp('muted_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })],
);

export const conversationBlocks = pgTable(
  'conversation_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    blockerUserId: uuid('blocker_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedUserId: uuid('blocked_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('conversation_blocks_unique').on(table.conversationId, table.blockerUserId, table.blockedUserId),
  ],
);

export const conversationTyping = pgTable(
  'conversation_typing',
  {
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    typingUntil: timestamp('typing_until', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })],
);

export const viewingStatusEnum = pgEnum('viewing_status', [
  'proposed',
  'confirmed',
  'rescheduled',
  'cancelled',
  'completed',
  'no_show',
]);

export const viewings = pgTable(
  'viewings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    enquiryId: uuid('enquiry_id')
      .notNull()
      .references(() => enquiries.id, { onDelete: 'cascade' }),
    status: viewingStatusEnum('status').notNull().default('proposed'),
    proposedStartAt: timestamp('proposed_start_at', { withTimezone: true }).notNull(),
    confirmedStartAt: timestamp('confirmed_start_at', { withTimezone: true }),
    timeZone: text('time_zone').notNull().default('Africa/Dar_es_Salaam'),
    meetingKind: text('meeting_kind').notNull().default('in_person'), // in_person | remote
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('viewings_enquiry_idx').on(table.enquiryId)],
);

export const negotiationOfferStatusEnum = pgEnum('negotiation_offer_status', [
  'submitted',
  'accepted',
  'rejected',
  'countered',
  'expired',
  'withdrawn',
]);

/** Immutable negotiation offers (DEAL-003): amount, currency, terms, expiry, actor. */
export const negotiationOffers = pgTable(
  'negotiation_offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    enquiryId: uuid('enquiry_id')
      .notNull()
      .references(() => enquiries.id, { onDelete: 'cascade' }),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => listingOffers.id),
    /** Previous offer in a counteroffer chain, if any. */
    parentNegotiationOfferId: uuid('parent_negotiation_offer_id'),
    madeByUserId: uuid('made_by_user_id').references(() => users.id),
    madeByPartyId: uuid('made_by_party_id').references(() => parties.id),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull(),
    termsJson: jsonb('terms_json').notNull().default({}),
    status: negotiationOfferStatusEnum('status').notNull().default('submitted'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('negotiation_offers_enquiry_idx').on(table.enquiryId)],
);

export const dealStatusEnum = pgEnum('deal_status', [
  'negotiating',
  'accepted',
  'due_diligence',
  'agreement_preparation',
  'reported_completed',
  'cancelled',
  'disputed',
]);

export const deals = pgTable(
  'deals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    enquiryId: uuid('enquiry_id').references(() => enquiries.id),
    negotiationOfferId: uuid('negotiation_offer_id').references(() => negotiationOffers.id),
    buyerPartyId: uuid('buyer_party_id').references(() => parties.id),
    sellerPartyId: uuid('seller_party_id').references(() => parties.id),
    status: dealStatusEnum('status').notNull().default('accepted'),
    /** Accepted-terms snapshot (DEAL-004). Acceptance ≠ payment/transfer (DEAL-006). */
    acceptedAmountMinor: bigint('accepted_amount_minor', { mode: 'bigint' }),
    acceptedCurrency: text('accepted_currency'),
    acceptedTermsJson: jsonb('accepted_terms_json').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('deals_enquiry_idx').on(table.enquiryId)],
);

export const dealEvents = pgTable(
  'deal_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    dealId: uuid('deal_id')
      .notNull()
      .references(() => deals.id, { onDelete: 'cascade' }),
    fromStatus: dealStatusEnum('from_status'),
    toStatus: dealStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('deal_events_deal_idx').on(table.dealId)],
);

export const supportCases = pgTable(
  'support_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectKind: text('subject_kind').notNull(), // user | listing | booking | deal | payment
    subjectId: uuid('subject_id'),
    openedByUserId: uuid('opened_by_user_id').references(() => users.id),
    assignedToUserId: uuid('assigned_to_user_id').references(() => users.id),
    status: text('status').notNull().default('open'), // open | in_progress | escalated | closed
    priority: integer('priority').notNull().default(3),
    summary: text('summary').notNull(),
    resolutionNotes: text('resolution_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('support_cases_status_idx').on(table.status)],
);

export const enquiriesRelations = relations(enquiries, ({ one, many }) => ({
  offer: one(listingOffers, { fields: [enquiries.offerId], references: [listingOffers.id] }),
  viewings: many(viewings),
  negotiationOffers: many(negotiationOffers),
}));

export const dealsRelations = relations(deals, ({ one, many }) => ({
  enquiry: one(enquiries, { fields: [deals.enquiryId], references: [enquiries.id] }),
  events: many(dealEvents),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  enquiry: one(enquiries, { fields: [conversations.enquiryId], references: [enquiries.id] }),
  participants: many(conversationParticipants),
  messages: many(messages),
  reports: many(messageReports),
  mutes: many(conversationMutes),
  blocks: many(conversationBlocks),
  typing: many(conversationTyping),
}));

export const conversationParticipantsRelations = relations(conversationParticipants, ({ one }) => ({
  conversation: one(conversations, {
    fields: [conversationParticipants.conversationId],
    references: [conversations.id],
  }),
  user: one(users, { fields: [conversationParticipants.userId], references: [users.id] }),
  party: one(parties, { fields: [conversationParticipants.partyId], references: [parties.id] }),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
  sender: one(users, { fields: [messages.senderUserId], references: [users.id] }),
  reads: many(messageReads),
  reports: many(messageReports),
}));

export const messageReportsRelations = relations(messageReports, ({ one }) => ({
  message: one(messages, { fields: [messageReports.messageId], references: [messages.id] }),
  conversation: one(conversations, {
    fields: [messageReports.conversationId],
    references: [conversations.id],
  }),
  reporter: one(users, { fields: [messageReports.reporterUserId], references: [users.id] }),
}));
