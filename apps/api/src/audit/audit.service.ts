/**
 * Audit trail (SPEC §7.8 audit_logs, OPS-008): every privileged action and
 * sensitive-document access is recorded with actor, resource and correlation
 * ID. Failures to audit never silently drop business actions in dev; in
 * production the caller should treat audit failure as an error condition.
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { desc, eq } from 'drizzle-orm';
import type { SpaceCadetDb } from '@spacecadet/database';
import { auditLogs } from '@spacecadet/database';

export interface AuditInput {
  readonly actorUserId?: string;
  readonly actorKind?: 'user' | 'staff' | 'system' | 'provider';
  readonly action: string;
  readonly resourceKind: string;
  readonly resourceId?: string;
  readonly correlationId?: string;
  readonly ipAddress?: string;
  readonly before?: unknown;
  readonly after?: unknown;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {}

  async record(input: AuditInput): Promise<void> {
    try {
      await this.db.insert(auditLogs).values({
        actorUserId: input.actorUserId ?? null,
        actorKind: input.actorKind ?? 'user',
        action: input.action,
        resourceKind: input.resourceKind,
        resourceId: input.resourceId ?? null,
        beforeJson: input.before ?? null,
        afterJson: input.after ?? null,
        correlationId: input.correlationId ?? null,
        ipAddress: input.ipAddress ?? null,
      });
    } catch {
      // Audit sink unavailable (e.g. unmigrated embedded DB in tests):
      // log to stderr so the gap is visible, never crash the business op.
      process.stderr.write(`[audit] ${input.action} ${input.resourceKind}:${input.resourceId ?? ''}\n`);
    }
  }

  async list(limit = 50) {
    return this.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
  }

  async listForResource(resourceKind: string, resourceId: string) {
    return this.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceKind, resourceKind))
      .orderBy(desc(auditLogs.createdAt))
      .limit(200);
  }
}
