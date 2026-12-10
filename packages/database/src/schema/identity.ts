/**
 * Identity & parties (SPEC §7.1). Users authenticate via the selected IdP
 * (ADR-002, open); this schema holds the mapping + profile state. A user may
 * belong to many parties/organizations; membership grants nothing elsewhere (§3.2).
 */
import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const partyKindEnum = pgEnum('party_kind', ['individual', 'organization']);
export const partyMembershipStatusEnum = pgEnum('party_membership_status', [
  'invited',
  'active',
  'suspended',
  'removed',
]);
export const organizationRoleEnum = pgEnum('organization_role', [
  'owner',
  'admin',
  'listing_manager',
  'booking_manager',
  'finance_viewer',
  'support_viewer',
  'agent',
  'member',
]);
export const accountStatusEnum = pgEnum('account_status', [
  'active',
  'suspended',
  'deletion_requested',
  'deleted',
]);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Auth subject at the external IdP (ADR-002). Null for dev-adapter users. */
  authSubject: text('auth_subject').unique(),
  email: text('email').unique(),
  /** E.164 (SPEC ID-006). */
  phoneE164: text('phone_e164'),
  status: accountStatusEnum('status').notNull().default('active'),
  preferredLocale: text('preferred_locale').notNull().default('en'),
  countryCode: text('country_code'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userProfiles = pgTable('user_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull().default(''),
  avatarObjectKey: text('avatar_object_key'),
  /** Notification preferences (in-app/email/sms/push); essential notices always sent. */
  notificationPreferences: jsonb('notification_preferences').notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const parties = pgTable('parties', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: partyKindEnum('kind').notNull(),
  displayName: text('display_name').notNull(),
  countryCode: text('country_code').notNull().default('TZ'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const organizations = pgTable('organizations', {
  partyId: uuid('party_id')
    .primaryKey()
    .references(() => parties.id, { onDelete: 'cascade' }),
  legalName: text('legal_name'),
  registrationRef: text('registration_ref'),
  businessProfile: jsonb('business_profile').notNull().default({}),
});

export const partyMemberships = pgTable(
  'party_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    partyId: uuid('party_id')
      .notNull()
      .references(() => parties.id, { onDelete: 'cascade' }),
    role: organizationRoleEnum('role').notNull().default('member'),
    status: partyMembershipStatusEnum('status').notNull().default('invited'),
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id),
    /** Optional resource assignment narrowing (SPEC §3.2). */
    assignedAssetIds: jsonb('assigned_asset_ids'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('party_memberships_user_party_unique').on(table.userId, table.partyId),
    index('party_memberships_party_idx').on(table.partyId),
  ],
);

export const partyContacts = pgTable(
  'party_contacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    partyId: uuid('party_id')
      .notNull()
      .references(() => parties.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // email | phone | whatsapp
    valueNormalized: text('value_normalized').notNull(),
    isVerified: boolean('is_verified').notNull().default(false),
    consentToDisplay: boolean('consent_to_display').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('party_contacts_party_idx').on(table.partyId)],
);

export const accountEvents = pgTable(
  'account_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    actorUserId: uuid('actor_user_id'),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('account_events_user_idx').on(table.userId)],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(userProfiles, { fields: [users.id], references: [userProfiles.userId] }),
  memberships: many(partyMemberships),
}));

export const partiesRelations = relations(parties, ({ one, many }) => ({
  organization: one(organizations, { fields: [parties.id], references: [organizations.partyId] }),
  memberships: many(partyMemberships),
  contacts: many(partyContacts),
}));

export const partyMembershipsRelations = relations(partyMemberships, ({ one }) => ({
  user: one(users, { fields: [partyMemberships.userId], references: [users.id] }),
  party: one(parties, { fields: [partyMemberships.partyId], references: [parties.id] }),
}));
