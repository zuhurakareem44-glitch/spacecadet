/**
 * Authenticated principal (SPEC §3.2: authentication ≠ authorization).
 * `memberships` drives organization permission checks; `staffRoles` are
 * platform-level and kept strictly separate from seller/customer roles.
 */
import type { OrganizationRole, PlatformStaffRole } from '@spacecadet/domain';

export interface Membership {
  readonly partyId: string;
  readonly role: OrganizationRole;
  readonly status: 'invited' | 'active' | 'suspended' | 'removed';
}

export interface Principal {
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly memberships: readonly Membership[];
  readonly staffRoles: readonly PlatformStaffRole[];
  /** True when the session was established via the dev adapter (ADR-002 interim). */
  readonly devAdapter: boolean;
  readonly mfaVerified: boolean;
  /** Dev-adapter session id (jti) for per-session revoke; null for OIDC. */
  readonly tokenId: string | null;
}
