/**
 * Trust, compliance & audit (SPEC §7.8). Verification subjects are distinct
 * (TRU-001); outcomes use precise names (TRU-003); evidence lives in PRIVATE
 * storage with an access log on every read (TRU-005, §12.2).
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
  uuid,
} from 'drizzle-orm/pg-core';
import { assets } from './assets.js';
import { parties, users } from './identity.js';
import { listings } from './listings.js';

export const verificationSubjectEnum = pgEnum('verification_subject', [
  'identity',
  'organization',
  'seller_authority',
  'asset_evidence',
  'physical_inspection',
]);

export const verificationOutcomeEnum = pgEnum('verification_outcome', [
  'identity_checked',
  'organization_checked',
  'seller_authority_reviewed',
  'location_visited',
  'document_reviewed',
  'inspection_completed',
]);

export const verificationCaseStatusEnum = pgEnum('verification_case_status', [
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'expired',
  'revoked',
  'appealed',
]);

export const verificationCases = pgTable(
  'verification_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subject: verificationSubjectEnum('subject').notNull(),
    /** Exactly one claimant subject depending on type (FKs, no polymorphism). */
    userId: uuid('user_id').references(() => users.id),
    partyId: uuid('party_id').references(() => parties.id),
    assetId: uuid('asset_id').references(() => assets.id),
    listingId: uuid('listing_id').references(() => listings.id),
    countryCode: text('country_code').notNull().default('TZ'),
    countryPolicyVersion: text('country_policy_version'),
    status: verificationCaseStatusEnum('status').notNull().default('submitted'),
    reviewerUserId: uuid('reviewer_user_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('verification_cases_status_idx').on(table.status),
    index('verification_cases_subject_idx').on(table.subject),
  ],
);

export const verificationEvidence = pgTable(
  'verification_evidence',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    verificationCaseId: uuid('verification_case_id')
      .notNull()
      .references(() => verificationCases.id, { onDelete: 'cascade' }),
    /** PRIVATE bucket object key — never a public URL (§9.1). */
    objectKey: text('object_key').notNull(),
    evidenceType: text('evidence_type').notNull(),
    sha256: text('sha256'),
    /** identity_document | authority_letter | title_document | inspection_photo … */
    sensitivity: text('sensitivity').notNull().default('restricted'),
    retentionPolicy: text('retention_policy').notNull().default('case_lifetime_plus_legal'),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_evidence_case_idx').on(table.verificationCaseId)],
);

export const verificationDecisions = pgTable(
  'verification_decisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    verificationCaseId: uuid('verification_case_id')
      .notNull()
      .references(() => verificationCases.id, { onDelete: 'cascade' }),
    outcome: verificationOutcomeEnum('outcome').notNull(),
    /** Human-readable scope of what was actually checked (TRU-008). */
    scopeDescription: text('scope_description').notNull(),
    decidedByUserId: uuid('decided_by_user_id').references(() => users.id),
    /** SpaceCadet | named partner category — disclosed on badges (TRU-008). */
    decidedByKind: text('decided_by_kind').notNull().default('spacecadet'),
    reason: text('reason'),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull().defaultNow(),
    validTo: timestamp('valid_to', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_decisions_case_idx').on(table.verificationCaseId)],
);

/** Every read of restricted evidence is logged (TRU-005, OPS-008). */
export const verificationAccessLogs = pgTable(
  'verification_access_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    evidenceId: uuid('evidence_id')
      .notNull()
      .references(() => verificationEvidence.id, { onDelete: 'cascade' }),
    accessedByUserId: uuid('accessed_by_user_id').references(() => users.id),
    purpose: text('purpose').notNull().default('review'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_access_logs_evidence_idx').on(table.evidenceId)],
);

export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    policyVersion: text('policy_version').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
  },
  (table) => [index('consents_user_idx').on(table.userId)],
);

export const privacyRequests = pgTable(
  'privacy_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id),
    kind: text('kind').notNull(), // access | correction | export | deletion
    status: text('status').notNull().default('received'), // received | processing | fulfilled | rejected
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [index('privacy_requests_status_idx').on(table.status)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    actorKind: text('actor_kind').notNull().default('user'), // user | staff | system | provider
    action: text('action').notNull(),
    resourceKind: text('resource_kind').notNull(),
    resourceId: text('resource_id'),
    beforeJson: jsonb('before_json'),
    afterJson: jsonb('after_json'),
    correlationId: text('correlation_id'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorUserId),
    index('audit_logs_resource_idx').on(table.resourceKind, table.resourceId),
    index('audit_logs_created_idx').on(table.createdAt),
  ],
);

/** Explainable risk observations for human review — no opaque auto-accusations (§12.4). */
export const riskFlags = pgTable(
  'risk_flags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectKind: text('subject_kind').notNull(), // user | listing | party | asset
    subjectId: text('subject_id').notNull(),
    signal: text('signal').notNull(),
    explanation: text('explanation').notNull(),
    status: text('status').notNull().default('open'), // open | reviewed | dismissed | actioned
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('risk_flags_subject_idx').on(table.subjectKind, table.subjectId)],
);

export const moderationActions = pgTable(
  'moderation_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectKind: text('subject_kind').notNull(),
    subjectId: text('subject_id').notNull(),
    action: text('action').notNull(), // hide_listing | suspend_account | dismiss_report …
    reasonCode: text('reason_code').notNull(),
    notes: text('notes'),
    actedByUserId: uuid('acted_by_user_id').references(() => users.id),
    appealStatus: text('appeal_status').notNull().default('none'), // none | appealed | upheld | overturned
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('moderation_actions_subject_idx').on(table.subjectKind, table.subjectId)],
);

export const verificationCasesRelations = relations(verificationCases, ({ one, many }) => ({
  user: one(users, { fields: [verificationCases.userId], references: [users.id] }),
  party: one(parties, { fields: [verificationCases.partyId], references: [parties.id] }),
  evidence: many(verificationEvidence),
  decisions: many(verificationDecisions),
}));
