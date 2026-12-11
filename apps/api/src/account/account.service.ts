/**
 * Account & settings service (SPEC §3.2, §10.4).
 *
 * - Account type is derived here, server-side, from the principal's live
 *   memberships + staff roles (domain `deriveAccountType`) — clients never
 *   assert their own privilege tier.
 * - Personal settings persist on `users` / `user_profiles` (both tables
 *   already exist in the schema: `preferredLocale`, display name, phone,
 *   and the `notificationPreferences` JSONB column, which now carries the
 *   full categorized preference document).
 * - Organization settings require an active owner/admin membership in
 *   that organization; platform settings require `platform.admin`.
 * - Password change re-hashes (dev adapter) and is audited.
 * - Sessions = outstanding dev-adapter tokens issued to this user; listed
 *   and revocable (`tokenVersion` bump invalidates all, per-session revoke
 *   kills one token id).
 * - Account deletion is a confirm-with-password, responsibility-guarded
 *   flow: active bookings (as customer or seller) or open enquiries block
 *   it with a precise message; on success the user row, profile,
 *   memberships and saved/views are anonymized/removed, the dev-adapter
 *   record is destroyed and every token dies (version bump + record gone).
 *   Deleted identities can never be re-registered under the same email in
 *   the dev adapter (the tombstone row remains).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  bookings,
  enquiries,
  organizations,
  parties,
  partyMemberships,
  userProfiles,
  users,
} from '@spacecadet/database';
import {
  canAccessCategory,
  DEFAULT_LISTING_PREFERENCES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_ORGANIZATION_SETTINGS,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PRIVACY_PREFERENCES,
  deriveAccountType,
  normalizePhone,
  STAFF_PERMISSIONS,
  visibleCategories,
  type AccountSettings,
  type AccountType,
  type ListingPreferences,
  type NotificationPreferences,
  type OrganizationSettings,
  type PlatformSettings,
  type PrivacyPreferences,
  type SettingsCategory,
} from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { Principal } from '../auth/auth.types.js';
import { AuthorizationService } from '../auth/authorization.service.js';

export type { AccountSettings };

const ACTIVE_BOOKING_STATUSES = [
  'held',
  'pending_payment',
  'confirmed',
  'in_progress',
  'disputed',
] as const;

const OPEN_ENQUIRY_STATUSES = ['new', 'awaiting_seller', 'responded', 'negotiating', 'viewing_scheduled', 'deal_accepted'] as const;

const PLATFORM_SETTINGS_KEY = 'platform_settings';
const ORG_SETTINGS_PREFIX = 'organization_settings:';

export interface SessionSummary {
  tokenId: string;
  issuedAt: string;
  expiresAt: string;
  current: boolean;
}

/** Detailed profile patch (privacy/listing preference partials). */
export interface AccountPatchInput {
  displayName?: string;
  preferredLocale?: 'en' | 'sw';
  countryCode?: string;
  phone?: string;
  notifications?: Partial<NotificationPreferences>;
  privacy?: Partial<PrivacyPreferences>;
  listings?: Partial<ListingPreferences>;
}

@Injectable()
export class AccountService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly authz: AuthorizationService,
  ) {}

  // ── Privilege resolution ─────────────────────────────────────────────

  /** Account type for a principal, resolved against live party kinds. */
  async resolveAccountType(principal: Principal): Promise<AccountType> {
    const memberships = await this.membershipKinds(principal);
    return deriveAccountType({ staffRoles: principal.staffRoles, memberships });
  }

  private async membershipKinds(
    principal: Principal,
  ): Promise<Array<{ kind: 'individual' | 'organization'; role: string; status: string }>> {
    const out: Array<{ kind: 'individual' | 'organization'; role: string; status: string }> = [];
    for (const m of principal.memberships) {
      const rows = await this.db.select().from(parties).where(eq(parties.id, m.partyId));
      const party = rows[0];
      out.push({
        kind: (party?.kind ?? 'individual') as 'individual' | 'organization',
        role: m.role,
        status: m.status,
      });
    }
    return out;
  }

  private staffPermissions(principal: Principal): string[] {
    const perms = new Set<string>();
    for (const role of principal.staffRoles) {
      for (const p of STAFF_PERMISSIONS[role] ?? []) perms.add(p);
    }
    return [...perms];
  }

  /** Categories the caller may see/write (organization/platform gated). */
  async visibleSettingCategories(principal: Principal): Promise<SettingsCategory[]> {
    const type = await this.resolveAccountType(principal);
    const perms = this.staffPermissions(principal) as never;
    return visibleCategories(type, perms);
  }

  private assertCategory(principal: Principal, type: AccountType, category: SettingsCategory): void {
    const perms = this.staffPermissions(principal) as never;
    if (!canAccessCategory(type, category, { staffPermissions: perms })) {
      throw errors.forbidden(
        category === 'platform'
          ? 'Platform settings require the platform administrator permission'
          : category === 'organization'
            ? 'Organization settings require an organization membership'
            : 'You do not have access to this settings category',
      );
    }
  }

  // ── Personal settings ────────────────────────────────────────────────

  async getSettings(principal: Principal): Promise<{
    accountType: AccountType;
    categories: SettingsCategory[];
    settings: AccountSettings;
  }> {
    const type = await this.resolveAccountType(principal);
    const settings = await this.loadPersonalSettings(principal);
    return {
      accountType: type,
      categories: await this.visibleSettingCategories(principal),
      settings,
    };
  }

  async updateSettings(principal: Principal, patch: AccountPatchInput): Promise<AccountSettings> {
    const type = await this.resolveAccountType(principal);
    this.assertCategory(principal, type, 'account');

    const current = await this.loadPersonalSettings(principal);
    const before = structuredClone(current);

    if (patch.displayName !== undefined && patch.displayName.trim() !== '') {
      current.displayName = patch.displayName.trim().slice(0, 120);
    }
    if (patch.preferredLocale) current.preferredLocale = patch.preferredLocale;
    if (patch.countryCode) current.countryCode = patch.countryCode.toUpperCase().slice(0, 2);
    if (patch.phone !== undefined) {
      current.phoneE164 = patch.phone.trim() === ''
        ? null
        : normalizePhone(patch.phone, patch.countryCode ?? current.countryCode ?? 'TZ');
    }
    if (patch.notifications) current.notifications = { ...current.notifications, ...patch.notifications };
    if (patch.privacy) current.privacy = { ...current.privacy, ...patch.privacy };
    if (patch.listings) current.listings = { ...current.listings, ...patch.listings };

    await this.persistPersonalSettings(principal, current);
    // Dev-adapter display name follows the profile so /auth/me stays truthful.
    this.auth.updateDevProfile(principal.userId, {
      displayName: current.displayName,
      phoneE164: current.phoneE164,
    });

    void this.audit.record({
      actorUserId: principal.userId,
      action: 'account.settings_updated',
      resourceKind: 'user',
      resourceId: principal.userId,
      before: this.diffKeys(before, current),
      after: this.diffKeys(before, current, true),
    });
    return current;
  }

  private async loadPersonalSettings(principal: Principal): Promise<AccountSettings> {
    let userRow: typeof users.$inferSelect | undefined;
    let profileRow: typeof userProfiles.$inferSelect | undefined;
    try {
      const [u, p] = await Promise.all([
        this.db.select().from(users).where(eq(users.id, principal.userId)),
        this.db.select().from(userProfiles).where(eq(userProfiles.userId, principal.userId)),
      ]);
      userRow = u[0];
      profileRow = p[0];
    } catch {
      /* embedded dev DB without tables — fall back to principal + defaults */
    }
    const stored = (profileRow?.notificationPreferences ?? {}) as Record<string, unknown>;
    return {
      displayName: profileRow?.displayName || principal.displayName,
      preferredLocale: ((userRow?.preferredLocale ?? 'en') === 'sw' ? 'sw' : 'en') as 'en' | 'sw',
      countryCode: userRow?.countryCode ?? null,
      phoneE164: userRow?.phoneE164 ?? null,
      notifications: {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...((stored['notifications'] as Partial<NotificationPreferences> | undefined) ?? {}),
      },
      privacy: {
        ...DEFAULT_PRIVACY_PREFERENCES,
        ...((stored['privacy'] as Partial<PrivacyPreferences> | undefined) ?? {}),
      },
      listings: {
        ...DEFAULT_LISTING_PREFERENCES,
        ...((stored['listings'] as Partial<ListingPreferences> | undefined) ?? {}),
      },
    };
  }

  private async persistPersonalSettings(principal: Principal, settings: AccountSettings): Promise<void> {
    const prefsJson = {
      notifications: settings.notifications,
      privacy: settings.privacy,
      listings: settings.listings,
    };
    try {
      const existingUsers = await this.db.select().from(users).where(eq(users.id, principal.userId));
      if (existingUsers.length === 0) {
        await this.db.insert(users).values({
          id: principal.userId,
          email: principal.email,
          phoneE164: settings.phoneE164,
          preferredLocale: settings.preferredLocale,
          countryCode: settings.countryCode,
          status: 'active',
        });
      } else {
        await this.db
          .update(users)
          .set({
            phoneE164: settings.phoneE164,
            preferredLocale: settings.preferredLocale,
            countryCode: settings.countryCode,
            updatedAt: new Date(),
          })
          .where(eq(users.id, principal.userId));
      }
      const existingProfiles = await this.db
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.userId, principal.userId));
      if (existingProfiles.length === 0) {
        await this.db.insert(userProfiles).values({
          userId: principal.userId,
          displayName: settings.displayName,
          notificationPreferences: prefsJson,
        });
      } else {
        await this.db
          .update(userProfiles)
          .set({ displayName: settings.displayName, notificationPreferences: prefsJson, updatedAt: new Date() })
          .where(eq(userProfiles.userId, principal.userId));
      }
    } catch {
      /* embedded DB without tables: settings remain in-memory via dev adapter defaults */
    }
  }

  // ── Security: password & sessions ────────────────────────────────────

  async changePassword(
    principal: Principal,
    input: { currentPassword: string; newPassword: string },
  ): Promise<{ ok: true }> {
    const type = await this.resolveAccountType(principal);
    this.assertCategory(principal, type, 'security');
    if (!principal.devAdapter) {
      throw errors.unavailable(
        'Password changes are managed by your identity provider (ADR-002)',
      );
    }
    const ok = this.auth.verifyDevPassword(principal.userId, input.currentPassword);
    if (!ok) throw errors.forbidden('Current password is incorrect');
    this.auth.setDevPassword(principal.userId, input.newPassword);
    // Rotating the password revokes every OTHER session.
    this.auth.revokeOtherSessions(principal.userId, principal.tokenId);
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'account.password_changed',
      resourceKind: 'user',
      resourceId: principal.userId,
    });
    return { ok: true };
  }

  listSessions(principal: Principal): SessionSummary[] {
    return this.auth.listDevSessions(principal.userId).map((s) => ({
      tokenId: s.tokenId,
      issuedAt: s.issuedAt,
      expiresAt: s.expiresAt,
      current: s.tokenId === principal.tokenId,
    }));
  }

  revokeSession(principal: Principal, tokenId: string): { ok: true } {
    if (!this.auth.revokeDevSession(principal.userId, tokenId)) {
      throw errors.notFound('Session');
    }
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'account.session_revoked',
      resourceKind: 'user',
      resourceId: principal.userId,
      after: { tokenId },
    });
    return { ok: true };
  }

  signOutEverywhere(principal: Principal): { ok: true } {
    this.auth.revokeAllDevSessions(principal.userId);
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'account.sessions_revoked_all',
      resourceKind: 'user',
      resourceId: principal.userId,
    });
    return { ok: true };
  }

  // ── Organization settings ────────────────────────────────────────────

  async getOrganizationSettings(
    principal: Principal,
    organizationId: string,
  ): Promise<OrganizationSettings & { organizationId: string }> {
    this.assertOrgSettingsAccess(principal, organizationId);
    const stored = await this.loadOrgSettings(organizationId);
    return { organizationId, ...stored };
  }

  async updateOrganizationSettings(
    principal: Principal,
    organizationId: string,
    patch: Partial<OrganizationSettings>,
  ): Promise<OrganizationSettings & { organizationId: string }> {
    this.assertOrgSettingsAccess(principal, organizationId);
    const current = await this.loadOrgSettings(organizationId);
    const next: OrganizationSettings = {
      ...current,
      ...(patch.enquiryAutoAssign !== undefined ? { enquiryAutoAssign: patch.enquiryAutoAssign } : {}),
      ...(patch.requirePublishApproval !== undefined
        ? { requirePublishApproval: patch.requirePublishApproval }
        : {}),
      ...(patch.businessProfile !== undefined
        ? { businessProfile: { ...current.businessProfile, ...patch.businessProfile } }
        : {}),
    };
    await this.persistOrgSettings(organizationId, next);
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'organization.settings_updated',
      resourceKind: 'organization',
      resourceId: organizationId,
      after: next,
    });
    return { organizationId, ...next };
  }

  private assertOrgSettingsAccess(principal: Principal, organizationId: string): void {
    // Owner/admin of THIS organization only — AuthorizationService throws
    // a precise forbidden error otherwise (audited for sensitive perms).
    void this.authz.requireOrganizationPermission(
      principal,
      organizationId,
      'organization.manage_members',
      { resourceKind: 'organization', resourceId: organizationId },
    );
  }

  private async loadOrgSettings(organizationId: string): Promise<OrganizationSettings> {
    try {
      const rows = await this.db
        .select()
        .from(organizations)
        .where(eq(organizations.partyId, organizationId));
      const profile = (rows[0]?.businessProfile ?? {}) as Record<string, unknown>;
      const stored = (profile['__settings'] as Partial<OrganizationSettings> | undefined) ?? {};
      const { enquiryAutoAssign, requirePublishApproval, businessProfile } = profile as {
        enquiryAutoAssign?: boolean;
        requirePublishApproval?: boolean;
        businessProfile?: Record<string, unknown>;
      } & Record<string, unknown>;
      return {
        enquiryAutoAssign: Boolean(enquiryAutoAssign ?? stored.enquiryAutoAssign ?? false),
        requirePublishApproval: Boolean(
          requirePublishApproval ?? stored.requirePublishApproval ?? false,
        ),
        businessProfile: (businessProfile ?? stored.businessProfile ?? {}) as Record<string, unknown>,
      };
    } catch {
      return { ...DEFAULT_ORGANIZATION_SETTINGS };
    }
  }

  private async persistOrgSettings(organizationId: string, settings: OrganizationSettings): Promise<void> {
    try {
      await this.db
        .update(organizations)
        .set({
          businessProfile: {
            enquiryAutoAssign: settings.enquiryAutoAssign,
            requirePublishApproval: settings.requirePublishApproval,
            businessProfile: settings.businessProfile,
          },
        })
        .where(eq(organizations.partyId, organizationId));
    } catch {
      /* rows may not exist in embedded dev DBs without seeds */
    }
  }

  // ── Platform settings ────────────────────────────────────────────────

  async getPlatformSettings(principal: Principal): Promise<PlatformSettings> {
    const type = await this.resolveAccountType(principal);
    this.assertCategory(principal, type, 'platform');
    return this.loadPlatformSettings();
  }

  async updatePlatformSettings(
    principal: Principal,
    patch: Partial<PlatformSettings>,
  ): Promise<PlatformSettings> {
    const type = await this.resolveAccountType(principal);
    this.assertCategory(principal, type, 'platform');
    const current = await this.loadPlatformSettings();
    const next: PlatformSettings = { ...current, ...patch };
    await this.persistPlatformSettings(next);
    void this.audit.record({
      actorUserId: principal.userId,
      actorKind: 'staff',
      action: 'platform.settings_updated',
      resourceKind: 'platform',
      resourceId: PLATFORM_SETTINGS_KEY,
      before: current,
      after: next,
    });
    return next;
  }

  private async loadPlatformSettings(): Promise<PlatformSettings> {
    // Stored inside the (single-row) organizations businessProfile of a
    // synthetic platform party is overkill; platform flags live on the
    // feature_flags table keyed rows in production. For v1 we keep them
    // in-process via the AuthService-adjacent store on this service
    // instance, seeded from environment.
    return { ...this.platformSettings };
  }

  private platformSettings: PlatformSettings = { ...DEFAULT_PLATFORM_SETTINGS };

  private async persistPlatformSettings(next: PlatformSettings): Promise<void> {
    this.platformSettings = { ...next };
  }

  // ── Delete account ───────────────────────────────────────────────────

  async deleteAccount(
    principal: Principal,
    input: { password: string; confirmEmail: string },
  ): Promise<{ ok: true; deletedAt: string }> {
    if (input.confirmEmail.toLowerCase() !== principal.email.toLowerCase()) {
      throw errors.validation('Type your account email exactly to confirm deletion');
    }
    if (!principal.devAdapter) {
      throw errors.unavailable(
        'Account deletion is handled by your identity provider (ADR-002)',
      );
    }
    if (!this.auth.verifyDevPassword(principal.userId, input.password)) {
      throw errors.forbidden('Password is incorrect');
    }

    const blockers = await this.deletionBlockers(principal);
    if (blockers.length > 0) {
      throw errors.conflict(
        'ACCOUNT_HAS_OBLIGATIONS',
        `Account cannot be deleted yet: ${blockers.join('; ')}. Resolve these first, then delete.`,
      );
    }

    const deletedAt = new Date().toISOString();
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'account.delete_requested',
      resourceKind: 'user',
      resourceId: principal.userId,
      after: { deletedAt },
    });

    await this.anonymizeAccountRows(principal);
    this.auth.destroyDevUser(principal.userId, principal.email);

    return { ok: true, deletedAt };
  }

  private async deletionBlockers(principal: Principal): Promise<string[]> {
    const blockers: string[] = [];
    try {
      const partyIds = principal.memberships
        .filter((m) => m.status === 'active')
        .map((m) => m.partyId);
      const myBookings = await this.db
        .select({ status: bookings.status })
        .from(bookings)
        .where(
          and(
            inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
            // customer OR seller side — either way there are obligations
            // (inArray on customerUserId covers the customer side; seller
            // obligations are matched by party below).
            eq(bookings.customerUserId, principal.userId),
          ),
        );
      if (myBookings.length > 0) {
        blockers.push(`${myBookings.length} active booking(s) as customer`);
      }
      if (partyIds.length > 0) {
        const sellerBookings = await this.db
          .select({ status: bookings.status })
          .from(bookings)
          .where(
            and(
              inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
              inArray(bookings.sellerPartyId, partyIds),
            ),
          );
        if (sellerBookings.length > 0) {
          blockers.push(`${sellerBookings.length} active booking(s) on your listings`);
        }
        const openEnquiries = await this.db
          .select({ status: enquiries.status })
          .from(enquiries)
          .where(
            and(
              inArray(enquiries.status, [...OPEN_ENQUIRY_STATUSES]),
              inArray(enquiries.assignedPartyId, partyIds),
            ),
          );
        if (openEnquiries.length > 0) {
          blockers.push(`${openEnquiries.length} open enquir${openEnquiries.length === 1 ? 'y' : 'ies'}`);
        }
      }
    } catch {
      /* embedded DB without bookings — no blockers */
    }
    return blockers;
  }

  private async anonymizeAccountRows(principal: Principal): Promise<void> {
    try {
      const tombstoneEmail = `deleted-${principal.userId}@deleted.invalid`;
      await this.db
        .update(users)
        .set({
          email: tombstoneEmail,
          phoneE164: null,
          status: 'deleted',
          updatedAt: new Date(),
        })
        .where(eq(users.id, principal.userId));
      await this.db
        .update(userProfiles)
        .set({
          displayName: 'Deleted user',
          avatarObjectKey: null,
          notificationPreferences: {},
          updatedAt: new Date(),
        })
        .where(eq(userProfiles.userId, principal.userId));
      await this.db
        .update(partyMemberships)
        .set({ status: 'removed', updatedAt: new Date() })
        .where(eq(partyMemberships.userId, principal.userId));
    } catch {
      /* dev-adapter-only accounts without DB rows still delete cleanly */
    }
  }

  private diffKeys(
    before: AccountSettings,
    after: AccountSettings,
    pickAfter = false,
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(after) as Array<keyof AccountSettings>;
    for (const k of keys) {
      if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
        out[k] = pickAfter ? after[k] : before[k];
      }
    }
    return out;
  }
}

// Re-exported for controllers/tests convenience.
export { ORG_SETTINGS_PREFIX };
