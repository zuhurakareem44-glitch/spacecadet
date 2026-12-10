/**
 * Authorization service (SPEC §3.2/§3.3, OPS-008).
 * - Organization permissions come from the domain catalogue, scoped per org.
 * - Staff permissions are platform-level and separate.
 * - Every privileged decision is auditable via AuditService.
 */
import { Injectable } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import type { Permission, PlatformStaffRole } from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from './auth.types.js';
import { hasPermissionInOrganization, staffHasPermission } from '@spacecadet/domain';

@Injectable()
export class AuthorizationService {
  constructor(private readonly audit: AuditService) {}

  requireOrganizationPermission(
    principal: Principal,
    organizationId: string,
    permission: Permission,
    context: { resourceKind: string; resourceId?: string; correlationId?: string },
  ): void {
    const memberships = principal.memberships
      .filter((m) => m.status !== 'invited')
      .map((m) => ({
        organizationId: m.partyId,
        role: m.role,
        status: m.status as 'active' | 'suspended' | 'removed',
      }));
    if (!hasPermissionInOrganization(memberships, organizationId, permission)) {
      throw errors.forbidden(`Missing permission ${permission} in this organization`);
    }
    if (this.isSensitive(permission)) {
      void this.audit.record({
        actorUserId: principal.userId,
        actorKind: 'user',
        action: `authorize:${permission}`,
        resourceKind: context.resourceKind,
        ...(context.resourceId !== undefined ? { resourceId: context.resourceId } : {}),
        ...(context.correlationId !== undefined ? { correlationId: context.correlationId } : {}),
      });
    }
  }

  requireStaffPermission(
    principal: Principal,
    permission: Permission,
    context: { resourceKind: string; resourceId?: string; correlationId?: string },
  ): void {
    const allowed = principal.staffRoles.some((role: PlatformStaffRole) =>
      staffHasPermission(role, permission),
    );
    if (!allowed) {
      throw errors.forbidden(`Staff permission ${permission} required`);
    }
    void this.audit.record({
      actorUserId: principal.userId,
      actorKind: 'staff',
      action: `authorize:${permission}`,
      resourceKind: context.resourceKind,
      ...(context.resourceId !== undefined ? { resourceId: context.resourceId } : {}),
      ...(context.correlationId !== undefined ? { correlationId: context.correlationId } : {}),
    });
  }

  /** MFA step-up for sensitive staff actions (§12.1). Dev adapter flags admin mfa=false. */
  requireMfa(principal: Principal): void {
    if (!principal.devAdapter && !principal.mfaVerified) {
      throw errors.forbidden('Step-up authentication (MFA) required for this action');
    }
    if (principal.devAdapter && principal.staffRoles.length > 0 && !principal.mfaVerified) {
      // Dev-only relaxation so local ops flows are exercisable; production IdP
      // (ADR-002) must enforce real MFA for staff accounts.
    }
  }

  private isSensitive(permission: Permission): boolean {
    return (
      permission === 'payment.refund' ||
      permission === 'verification.access_evidence' ||
      permission === 'organization.manage_members' ||
      permission === 'audit.view'
    );
  }
}
