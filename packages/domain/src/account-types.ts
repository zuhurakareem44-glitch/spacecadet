/**
 * Account types & settings catalogue (SPEC §3.2, §10.4).
 *
 * "Account type" is derived SERVER-SIDE from the principal — never a
 * client-supplied claim:
 *
 *   staff             member holds ≥1 platform staff role
 *   organization_owner  member owns an organization party
 *   organization_admin  member administers an organization (admin)
 *   organization_member member of an organization, no manage privilege
 *   individual        personal party only (default)
 *
 * Privilege is evaluated from the HIGHEST applicable tier, and tiers are
 * additive: an org owner also gets every individual setting. Staff sees
 * platform settings only with an explicit staff permission (see
 * STAFF_SETTINGS) — being staff never unlocks another user's account
 * settings, and no tier can edit another user's data.
 *
 * Settings are categorized; every category lists the minimum privileges
 * required. The API enforces this catalogue per-request; UIs render from
 * it so web and mobile never drift.
 */

import type { Permission } from './permissions.js';

export const ACCOUNT_TYPES = [
  'individual',
  'organization_member',
  'organization_admin',
  'organization_owner',
  'staff',
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Privilege rank — higher includes everything below it. */
export const ACCOUNT_TYPE_RANK: Readonly<Record<AccountType, number>> = {
  individual: 0,
  organization_member: 1,
  organization_admin: 2,
  organization_owner: 3,
  staff: 4,
};

/**
 * Derive the account type from a principal's memberships + staff roles.
 * Input is deliberately structural (party kind + role) so the API, tests
 * and clients can all derive it identically.
 */
export interface AccountTypeInput {
  readonly staffRoles: readonly string[];
  readonly memberships: readonly {
    readonly kind: 'individual' | 'organization';
    readonly role: string;
    readonly status: string;
  }[];
}

export function deriveAccountType(input: AccountTypeInput): AccountType {
  if (input.staffRoles.length > 0) return 'staff';
  const activeOrgs = input.memberships.filter(
    (m) => m.kind === 'organization' && m.status === 'active',
  );
  if (activeOrgs.some((m) => m.role === 'owner')) return 'organization_owner';
  if (activeOrgs.some((m) => m.role === 'admin')) return 'organization_admin';
  if (activeOrgs.length > 0) return 'organization_member';
  return 'individual';
}

/** Categories of settings, in display order. */
export const SETTINGS_CATEGORIES = [
  'account',
  'notifications',
  'privacy',
  'security',
  'listings',
  'organization',
  'platform',
] as const;

export type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number];

/**
 * Minimum account-type privilege per category. `platform` additionally
 * requires the named staff permission (checked separately in the API).
 */
export const SETTINGS_CATEGORY_MIN_TYPE: Readonly<Record<SettingsCategory, AccountType>> = {
  account: 'individual',
  notifications: 'individual',
  privacy: 'individual',
  security: 'individual',
  listings: 'individual',
  organization: 'organization_member',
  platform: 'staff',
};

/** Staff permissions required to read/write platform-level settings. */
export const PLATFORM_SETTINGS_PERMISSION: Permission = 'platform.admin';

export function accountTypeAtLeast(actual: AccountType, minimum: AccountType): boolean {
  return ACCOUNT_TYPE_RANK[actual] >= ACCOUNT_TYPE_RANK[minimum];
}

export function canAccessCategory(
  actual: AccountType,
  category: SettingsCategory,
  opts: { staffPermissions?: readonly Permission[] } = {},
): boolean {
  if (category === 'platform') {
    // BOTH conditions: staff account type AND the platform.admin permission.
    // Permission alone must not open platform settings to other account
    // types (e.g. an organization_owner holding a stray grant).
    return (
      accountTypeAtLeast(actual, SETTINGS_CATEGORY_MIN_TYPE.platform) &&
      (opts.staffPermissions ?? []).includes(PLATFORM_SETTINGS_PERMISSION)
    );
  }
  return accountTypeAtLeast(actual, SETTINGS_CATEGORY_MIN_TYPE[category]);
}

/** Categories visible to an account type (platform needs the permission too). */
export function visibleCategories(
  actual: AccountType,
  staffPermissions: readonly Permission[] = [],
): SettingsCategory[] {
  return SETTINGS_CATEGORIES.filter((c) => canAccessCategory(actual, c, { staffPermissions }));
}

// ── Settings value model ────────────────────────────────────────────────

export interface NotificationPreferences {
  emailEnquiries: boolean;
  emailBookingUpdates: boolean;
  emailDealUpdates: boolean;
  emailMarketing: boolean;
  smsAlerts: boolean;
  pushEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  emailEnquiries: true,
  emailBookingUpdates: true,
  emailDealUpdates: true,
  emailMarketing: false,
  smsAlerts: false,
  pushEnabled: true,
};

export type ListingVisibilityDefault = 'public' | 'unlisted';
export type DefaultTransactionMode =
  | 'managed_booking'
  | 'enquiry_only'
  | 'offer_and_deal'
  | 'external_transaction';

export interface ListingPreferences {
  /** Default public precision for new listings' locations (§9.4). */
  defaultLocationPrecision: 'exact' | 'approximate' | 'hidden';
  defaultTransactionMode: DefaultTransactionMode;
  autoPublishAfterReview: boolean;
}

export const DEFAULT_LISTING_PREFERENCES: ListingPreferences = {
  defaultLocationPrecision: 'approximate',
  defaultTransactionMode: 'enquiry_only',
  autoPublishAfterReview: false,
};

export interface PrivacyPreferences {
  /** Show verified badges on public profile surfaces when earned. */
  showVerifiedBadges: boolean;
  /** Allow sellers to see "saved by" signals (anonymized counts only). */
  shareSavedSignals: boolean;
  /** Directory listing of organizations the user represents. */
  publicOrgDirectory: boolean;
}

export const DEFAULT_PRIVACY_PREFERENCES: PrivacyPreferences = {
  showVerifiedBadges: true,
  shareSavedSignals: false,
  publicOrgDirectory: true,
};

export interface AccountSettings {
  displayName: string;
  preferredLocale: 'en' | 'sw';
  countryCode: string | null;
  phoneE164: string | null;
  notifications: NotificationPreferences;
  privacy: PrivacyPreferences;
  listings: ListingPreferences;
}

/** Organization-scoped settings (owner/admin privilege). */
export interface OrganizationSettings {
  /** Auto-assign incoming enquiries to a member role (display hint only). */
  enquiryAutoAssign: boolean;
  /** Require two-person approval before publishing (org policy flag). */
  requirePublishApproval: boolean;
  /** Business-profile JSON kept on the organizations row. */
  businessProfile: Record<string, unknown>;
}

export const DEFAULT_ORGANIZATION_SETTINGS: OrganizationSettings = {
  enquiryAutoAssign: false,
  requirePublishApproval: false,
  businessProfile: {},
};

/** Platform settings (platform.admin permission). */
export interface PlatformSettings {
  maintenanceMode: boolean;
  featuredCategories: string[];
  announcement: string | null;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  featuredCategories: [],
  announcement: null,
};
