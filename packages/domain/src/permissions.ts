/**
 * Permission catalogue (SPEC §3.3). Roles are configurable from this catalogue,
 * never arbitrary frontend booleans. Authorization is enforced on the API for
 * every resource (§3.2); UI hiding is not security.
 */

export const PERMISSIONS = [
  'organization.manage_members',
  'organization.manage_billing',
  'organization.view',
  'listing.create',
  'listing.edit',
  'listing.publish',
  'listing.moderate',
  'asset.create',
  'asset.edit',
  'asset.view_private',
  'enquiry.respond',
  'conversation.participate',
  'deal.negotiate',
  'booking.create',
  'booking.manage',
  'booking.cancel',
  'payment.view',
  'payment.refund',
  'payment.reconcile',
  'verification.review',
  'verification.access_evidence',
  'moderation.review',
  'support.manage',
  'audit.view',
  'country.configure',
  'finance.view',
  'platform.admin',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ORGANIZATION_ROLES = [
  'owner',
  'admin',
  'listing_manager',
  'booking_manager',
  'finance_viewer',
  'support_viewer',
  'agent',
  'member',
] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

/** Role → permissions. The catalogue is data: new roles compose from it. */
export const ROLE_PERMISSIONS: Readonly<Record<OrganizationRole, readonly Permission[]>> = {
  owner: [...PERMISSIONS],
  admin: PERMISSIONS.filter((p) => p !== 'platform.admin' && p !== 'country.configure'),
  listing_manager: [
    'organization.view',
    'listing.create',
    'listing.edit',
    'listing.publish',
    'asset.create',
    'asset.edit',
    'enquiry.respond',
    'conversation.participate',
    'deal.negotiate',
  ],
  booking_manager: [
    'organization.view',
    'listing.create',
    'listing.edit',
    'asset.create',
    'asset.edit',
    'enquiry.respond',
    'conversation.participate',
    'booking.manage',
    'booking.cancel',
  ],
  finance_viewer: ['organization.view', 'payment.view', 'finance.view'],
  support_viewer: ['organization.view', 'enquiry.respond', 'conversation.participate', 'support.manage'],
  agent: [
    'organization.view',
    'listing.create',
    'listing.edit',
    'enquiry.respond',
    'conversation.participate',
    'deal.negotiate',
  ],
  member: ['organization.view'],
};

export function roleHasPermission(role: OrganizationRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** A user's effective permissions = union across organizations, but each
 *  organization is evaluated independently (SPEC §3.2: membership in one org
 *  grants no access to another). Resource-level assignment may narrow further. */
export function hasPermissionInOrganization(
  memberships: readonly { organizationId: string; role: OrganizationRole; status: 'active' | 'suspended' | 'removed' }[],
  organizationId: string,
  permission: Permission,
): boolean {
  return memberships.some(
    (m) =>
      m.organizationId === organizationId &&
      m.status === 'active' &&
      roleHasPermission(m.role, permission),
  );
}

/** Staff (platform) permissions are separate from organization roles (§3.2). */
export const PLATFORM_STAFF_ROLES = [
  'verification_reviewer',
  'moderator',
  'support_agent',
  'finance_operator',
  'platform_administrator',
] as const;

export type PlatformStaffRole = (typeof PLATFORM_STAFF_ROLES)[number];

export const STAFF_PERMISSIONS: Readonly<Record<PlatformStaffRole, readonly Permission[]>> = {
  verification_reviewer: ['verification.review', 'verification.access_evidence', 'audit.view'],
  // Moderators run the listing approval queue: review + moderate + the
  // publish decision (staffPublish/staffReject). Without 'listing.publish'
  // here the approve action 403s for every staff role — the reported
  // "new listings don't reach admin" dead-end.
  moderator: ['moderation.review', 'listing.moderate', 'listing.publish', 'audit.view'],
  support_agent: ['support.manage', 'audit.view'],
  finance_operator: ['payment.view', 'payment.refund', 'payment.reconcile', 'finance.view', 'audit.view'],
  // Platform administrator: role/policy configuration only in combination with
  // permission checks + MFA; every action audited (§3.2, OPS-008).
  platform_administrator: [
    'country.configure',
    'moderation.review',
    'listing.moderate',
    'listing.publish',
    'support.manage',
    'audit.view',
    'finance.view',
    'payment.refund',
    'platform.admin',
  ],
};

export function staffHasPermission(role: PlatformStaffRole, permission: Permission): boolean {
  return STAFF_PERMISSIONS[role].includes(permission);
}
