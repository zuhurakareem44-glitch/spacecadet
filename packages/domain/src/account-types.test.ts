import { describe, expect, it } from 'vitest';
import {
  accountTypeAtLeast,
  canAccessCategory,
  deriveAccountType,
  visibleCategories,
} from './account-types.js';

const org = (role: string, status = 'active') => ({ kind: 'organization' as const, role, status });
const individual = { kind: 'individual' as const, role: 'owner', status: 'active' };

describe('deriveAccountType (server-derived, never client-claimed)', () => {
  it('staff wins over every membership', () => {
    expect(
      deriveAccountType({ staffRoles: ['moderator'], memberships: [org('owner')] }),
    ).toBe('staff');
  });

  it('organization owner/admin/member tiers', () => {
    expect(deriveAccountType({ staffRoles: [], memberships: [individual, org('owner')] })).toBe(
      'organization_owner',
    );
    expect(deriveAccountType({ staffRoles: [], memberships: [org('admin')] })).toBe(
      'organization_admin',
    );
    expect(deriveAccountType({ staffRoles: [], memberships: [org('agent')] })).toBe(
      'organization_member',
    );
  });

  it('removed/suspended memberships do not count; invite pending does not count', () => {
    expect(deriveAccountType({ staffRoles: [], memberships: [org('owner', 'removed')] })).toBe(
      'individual',
    );
    expect(deriveAccountType({ staffRoles: [], memberships: [org('owner', 'invited')] })).toBe(
      'individual',
    );
  });

  it('personal party only → individual', () => {
    expect(deriveAccountType({ staffRoles: [], memberships: [individual] })).toBe('individual');
    expect(deriveAccountType({ staffRoles: [], memberships: [] })).toBe('individual');
  });
});

describe('settings category privileges', () => {
  it('organization category needs at least organization_member', () => {
    expect(canAccessCategory('individual', 'organization')).toBe(false);
    expect(canAccessCategory('organization_member', 'organization')).toBe(true);
    expect(canAccessCategory('organization_owner', 'organization')).toBe(true);
    expect(canAccessCategory('staff', 'organization')).toBe(true);
  });

  it('personal categories are open to every signed-in tier (additive)', () => {
    for (const type of ['individual', 'organization_member', 'organization_owner', 'staff'] as const) {
      for (const cat of ['account', 'notifications', 'privacy', 'security', 'listings'] as const) {
        expect(canAccessCategory(type, cat)).toBe(true);
      }
    }
  });

  it('platform requires the platform.admin staff permission, not just staff type', () => {
    expect(canAccessCategory('staff', 'platform')).toBe(false);
    expect(canAccessCategory('staff', 'platform', { staffPermissions: ['platform.admin'] })).toBe(true);
    expect(canAccessCategory('organization_owner', 'platform', { staffPermissions: ['platform.admin'] })).toBe(false);
  });

  it('visibleCategories reflects the same rules', () => {
    expect(visibleCategories('individual')).not.toContain('organization');
    expect(visibleCategories('individual')).not.toContain('platform');
    expect(visibleCategories('organization_admin')).toContain('organization');
    expect(visibleCategories('staff', ['platform.admin'])).toContain('platform');
  });

  it('rank ordering is monotonic', () => {
    expect(accountTypeAtLeast('organization_admin', 'organization_member')).toBe(true);
    expect(accountTypeAtLeast('organization_member', 'organization_admin')).toBe(false);
  });
});
