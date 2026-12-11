/**
 * Parties & organizations (SPEC §3, §7.1). Users create/join organizations
 * subject to invitation rules (ID-003/ID-004); roles come from the domain
 * permission catalogue. Membership changes are audited (OPS-008).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import { organizations, parties, partyMemberships, users } from '@spacecadet/database';
import { normalizePhone, type OrganizationRole } from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';

interface CreateOrganizationInput {
  legalName: string;
  countryCode?: string;
  phone?: string;
}

const VALID_ROLES: OrganizationRole[] = [
  'owner', 'admin', 'listing_manager', 'booking_manager', 'finance_viewer', 'support_viewer', 'agent', 'member',
];

@Injectable()
export class PartiesService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  async createOrganization(principal: Principal, input: CreateOrganizationInput) {
    const countryCode = (input.countryCode ?? 'TZ').toUpperCase();
    const partyId = randomUUID();
    await this.db.insert(parties).values({
      id: partyId,
      kind: 'organization',
      displayName: input.legalName,
      countryCode,
    });
    await this.db.insert(organizations).values({ partyId, legalName: input.legalName });
    const membershipId = randomUUID();
    await this.db.insert(partyMemberships).values({
      id: membershipId,
      userId: principal.userId,
      partyId,
      role: 'owner',
      status: 'active',
      invitedByUserId: principal.userId,
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'organization.created',
      resourceKind: 'organization',
      resourceId: partyId,
    });
    return { id: partyId, legalName: input.legalName, countryCode, role: 'owner' as OrganizationRole };
  }

  async listMyOrganizations(principal: Principal) {
    const memberships = principal.memberships.filter((m) => m.status === 'active');
    const rows = [];
    for (const membership of memberships) {
      const partyRows = await this.db.select().from(parties).where(eq(parties.id, membership.partyId));
      const party = partyRows[0];
      if (party) {
        rows.push({ id: party.id, kind: party.kind, displayName: party.displayName, role: membership.role });
      }
    }
    return rows;
  }

  /**
   * The caller's own individual party (or null until one has been created).
   * The web listing flow uses this to offer "list as yourself" alongside
   * organizations without forcing account creation steps.
   */
  async myPersonalParty(principal: Principal) {
    for (const membership of principal.memberships.filter((m) => m.status === 'active')) {
      const partyRows = await this.db
        .select()
        .from(parties)
        .where(eq(parties.id, membership.partyId));
      const party = partyRows[0];
      if (party && party.kind === 'individual') {
        return { id: party.id, kind: party.kind, displayName: party.displayName, role: membership.role };
      }
    }
    return null;
  }

  async inviteMember(
    principal: Principal,
    organizationId: string,
    input: { email: string; role: OrganizationRole },
  ) {
    this.assertRole(input.role);
    this.requireMembership(principal, organizationId, ['owner', 'admin']);
    const invitedUsers = await this.db.select().from(users).where(eq(users.email, input.email.toLowerCase()));
    const invited = invitedUsers[0];
    if (!invited) throw errors.validation('No registered user with that email (invite requires an account)');
    const existing = await this.db
      .select()
      .from(partyMemberships)
      .where(and(eq(partyMemberships.userId, invited.id), eq(partyMemberships.partyId, organizationId)));
    if (existing.length > 0) throw errors.conflict('ALREADY_MEMBER', 'User already belongs to this organization');
    const id = randomUUID();
    await this.db.insert(partyMemberships).values({
      id,
      userId: invited.id,
      partyId: organizationId,
      role: input.role,
      status: 'invited',
      invitedByUserId: principal.userId,
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'organization.member_invited',
      resourceKind: 'organization',
      resourceId: organizationId,
      after: { invitedUserId: invited.id, role: input.role },
    });
    return { id, userId: invited.id, organizationId, role: input.role, status: 'invited' };
  }

  async updateMemberRole(
    principal: Principal,
    organizationId: string,
    memberUserId: string,
    role: OrganizationRole,
  ) {
    this.assertRole(role);
    this.requireMembership(principal, organizationId, ['owner', 'admin']);
    const rows = await this.db
      .select()
      .from(partyMemberships)
      .where(and(eq(partyMemberships.userId, memberUserId), eq(partyMemberships.partyId, organizationId)));
    const current = rows[0];
    if (!current) throw errors.notFound('Membership');
    await this.db.update(partyMemberships).set({ role }).where(eq(partyMemberships.id, current.id));
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'organization.member_role_updated',
      resourceKind: 'organization',
      resourceId: organizationId,
      before: { role: current.role },
      after: { role },
    });
    return { ...current, role };
  }

  /** Case 7 (§15.2): leaving one org revokes only that org's access. */
  async removeMember(principal: Principal, organizationId: string, memberUserId: string) {
    this.requireMembership(principal, organizationId, ['owner', 'admin']);
    const rows = await this.db
      .select()
      .from(partyMemberships)
      .where(and(eq(partyMemberships.userId, memberUserId), eq(partyMemberships.partyId, organizationId)));
    const current = rows[0];
    if (!current) throw errors.notFound('Membership');
    await this.db.update(partyMemberships).set({ status: 'removed' }).where(eq(partyMemberships.id, current.id));
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'organization.member_removed',
      resourceKind: 'organization',
      resourceId: organizationId,
      before: { status: current.status },
      after: { status: 'removed', removedUserId: memberUserId },
    });
    return { organizationId, userId: memberUserId, status: 'removed' };
  }

  async normalizeContactPhone(phone: string, countryCode = 'TZ'): Promise<string> {
    return normalizePhone(phone, countryCode);
  }

  private requireMembership(principal: Principal, organizationId: string, roles: OrganizationRole[]): void {
    const ok = principal.memberships.some(
      (m) => m.partyId === organizationId && m.status === 'active' && roles.includes(m.role),
    );
    if (!ok) throw errors.forbidden('Only organization owners/admins can manage members');
  }

  private assertRole(role: OrganizationRole): void {
    if (!VALID_ROLES.includes(role)) throw errors.validation(`Unknown organization role: ${role}`);
  }
}
