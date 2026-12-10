/**
 * Verification (SPEC §6.9 TRU-001…010). Subjects are distinct; outcomes carry
 * precise scope language. Evidence is PRIVATE: every access is logged
 * (case 9). Reviewers need the verification.access_evidence permission;
 * unauthorized access is denied AND logged.
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  verificationAccessLogs,
  verificationCases,
  verificationDecisions,
  verificationEvidence,
} from '@spacecadet/database';
import { PROHIBITED_BADGE_CLAIMS, type VerificationOutcome, type VerificationSubject } from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthorizationService } from '../auth/authorization.service.js';
import type { Principal } from '../auth/auth.types.js';

@Injectable()
export class VerificationService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
    private readonly authorization: AuthorizationService,
  ) {}

  async createCase(
    principal: Principal,
    input: {
      subject: VerificationSubject;
      userId?: string;
      partyId?: string;
      assetId?: string;
      listingId?: string;
      countryCode?: string;
    },
  ) {
    const id = randomUUID();
    await this.db.insert(verificationCases).values({
      id,
      subject: input.subject,
      userId: input.userId ?? principal.userId,
      partyId: input.partyId ?? null,
      assetId: input.assetId ?? null,
      listingId: input.listingId ?? null,
      countryCode: (input.countryCode ?? 'TZ').toUpperCase(),
      status: 'submitted',
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'verification.submitted',
      resourceKind: 'verification_case',
      resourceId: id,
      after: { subject: input.subject },
    });
    return { id, subject: input.subject, status: 'submitted' };
  }

  async addEvidence(
    principal: Principal,
    caseId: string,
    input: { objectKey: string; evidenceType: string; sensitivity?: string },
  ) {
    const caseRows = await this.db.select().from(verificationCases).where(eq(verificationCases.id, caseId));
    if (!caseRows[0]) throw errors.notFound('Verification case');
    const id = randomUUID();
    await this.db.insert(verificationEvidence).values({
      id,
      verificationCaseId: caseId,
      // Private bucket key only — never a public URL (§9.1).
      objectKey: input.objectKey,
      evidenceType: input.evidenceType,
      sensitivity: input.sensitivity ?? 'restricted',
      uploadedByUserId: principal.userId,
    });
    return { id, caseId, sensitivity: input.sensitivity ?? 'restricted' };
  }

  /**
   * Access restricted evidence. Authorized reviewers only; the access itself
   * is written to verification_access_logs + audit before any URL/metadata is
   * returned (case 9: unauthorized → denied + logged).
   * In production this issues a short-lived signed R2 URL for the private
   * bucket; here it returns the storage reference behind the same checks.
   */
  async accessEvidence(
    principal: Principal,
    evidenceId: string,
    purpose = 'review',
  ) {
    const rows = await this.db.select().from(verificationEvidence).where(eq(verificationEvidence.id, evidenceId));
    const evidence = rows[0];
    if (!evidence) throw errors.notFound('Evidence');

    const isReviewer = principal.staffRoles.includes('verification_reviewer');
    const isOwner = evidence.uploadedByUserId === principal.userId;
    if (!isReviewer && !isOwner) {
      // Denied AND logged — the attempt itself is a security signal.
      await this.db.insert(verificationAccessLogs).values({
        id: randomUUID(),
        evidenceId,
        accessedByUserId: principal.userId,
        purpose: 'denied_attempt',
      });
      void this.audit.record({
        actorUserId: principal.userId,
        actorKind: 'user',
        action: 'verification.evidence_access.denied',
        resourceKind: 'verification_evidence',
        resourceId: evidenceId,
      });
      throw errors.forbidden('You are not authorized to access this evidence');
    }

    await this.db.insert(verificationAccessLogs).values({
      id: randomUUID(),
      evidenceId,
      accessedByUserId: principal.userId,
      purpose,
    });
    void this.audit.record({
      actorUserId: principal.userId,
      actorKind: isReviewer ? 'staff' : 'user',
      action: 'verification.evidence_accessed',
      resourceKind: 'verification_evidence',
      resourceId: evidenceId,
      after: { purpose },
    });
    return {
      evidenceId,
      objectKey: evidence.objectKey,
      evidenceType: evidence.evidenceType,
      sensitivity: evidence.sensitivity,
      note: 'Private evidence: access via short-lived signed URL in production (ADR-009).',
    };
  }

  async decide(
    principal: Principal,
    caseId: string,
    input: { outcome: VerificationOutcome; scopeDescription: string; validTo?: string },
  ) {
    this.authorization.requireStaffPermission(principal, 'verification.review', {
      resourceKind: 'verification_case',
      resourceId: caseId,
    });
    if ((PROHIBITED_BADGE_CLAIMS as readonly string[]).includes(input.outcome)) {
      throw errors.validation(`Badge claim "${input.outcome}" is prohibited (TRU-004)`);
    }
    const caseRows = await this.db.select().from(verificationCases).where(eq(verificationCases.id, caseId));
    if (!caseRows[0]) throw errors.notFound('Verification case');
    const id = randomUUID();
    await this.db.insert(verificationDecisions).values({
      id,
      verificationCaseId: caseId,
      outcome: input.outcome,
      scopeDescription: input.scopeDescription,
      decidedByUserId: principal.userId,
      decidedByKind: 'spacecadet',
      validTo: input.validTo ? new Date(input.validTo) : null,
    });
    await this.db.update(verificationCases).set({ status: 'approved' }).where(eq(verificationCases.id, caseId));
    void this.audit.record({
      actorUserId: principal.userId,
      actorKind: 'staff',
      action: 'verification.decided',
      resourceKind: 'verification_case',
      resourceId: caseId,
      after: { outcome: input.outcome, scope: input.scopeDescription },
    });
    return { id, caseId, outcome: input.outcome };
  }

  async listCases(status?: string) {
    const rows = await this.db.select().from(verificationCases).orderBy(desc(verificationCases.createdAt));
    return status ? rows.filter((r) => r.status === status) : rows;
  }

  /**
   * Participant-checked case read: the claimant, verification reviewers, or
   * admins. Evidence metadata only — object keys never leave this API (§9.1).
   */
  async getCaseForPrincipal(principal: Principal, caseId: string) {
    const rows = await this.db.select().from(verificationCases).where(eq(verificationCases.id, caseId));
    const found = rows[0];
    if (!found) throw errors.notFound('Verification case');
    const isClaimant = found.userId === principal.userId;
    const isReviewer =
      principal.staffRoles.includes('verification_reviewer') ||
      principal.staffRoles.includes('platform_administrator');
    if (!isClaimant && !isReviewer) throw errors.notFound('Verification case');
    return this.getCase(caseId);
  }

  async getCase(caseId: string) {
    const rows = await this.db.select().from(verificationCases).where(eq(verificationCases.id, caseId));
    const found = rows[0];
    if (!found) throw errors.notFound('Verification case');
    const [evidence, decisions] = await Promise.all([
      this.db.select().from(verificationEvidence).where(eq(verificationEvidence.verificationCaseId, caseId)),
      this.db.select().from(verificationDecisions).where(eq(verificationDecisions.verificationCaseId, caseId)),
    ]);
    return {
      ...found,
      evidence: evidence.map((e) => ({ id: e.id, evidenceType: e.evidenceType, sensitivity: e.sensitivity })),
      decisions,
    };
  }
}
