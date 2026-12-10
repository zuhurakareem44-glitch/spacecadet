import { describe, expect, it } from 'vitest';
import {
  hasPermissionInOrganization,
  roleHasPermission,
  staffHasPermission,
} from './permissions.js';
import { normalizePhone } from './phone.js';

describe('authorization catalogue (SPEC §3.2/§3.3, §15.2 case 7)', () => {
  it('owner has everything; finance_viewer cannot publish listings', () => {
    expect(roleHasPermission('owner', 'payment.refund')).toBe(true);
    expect(roleHasPermission('finance_viewer', 'listing.publish')).toBe(false);
    expect(roleHasPermission('agent', 'organization.manage_members')).toBe(false);
  });

  it('case 7: leaving one organization revokes only that organization', () => {
    const memberships = [
      { organizationId: 'org_a', role: 'admin' as const, status: 'removed' as const },
      { organizationId: 'org_b', role: 'listing_manager' as const, status: 'active' as const },
    ];
    expect(hasPermissionInOrganization(memberships, 'org_a', 'listing.edit')).toBe(false);
    expect(hasPermissionInOrganization(memberships, 'org_b', 'listing.edit')).toBe(true);
  });

  it('platform staff permissions are separate from org roles', () => {
    expect(staffHasPermission('finance_operator', 'payment.reconcile')).toBe(true);
    expect(staffHasPermission('moderator', 'payment.reconcile')).toBe(false);
    expect(staffHasPermission('platform_administrator', 'country.configure')).toBe(true);
  });
});

describe('phone normalization (ID-006)', () => {
  it('normalizes TZ national numbers with explicit country context', () => {
    expect(normalizePhone('0754 123 456', 'TZ')).toBe('+255754123456');
    expect(normalizePhone('0712345678', 'KE')).toBe('+254712345678');
  });

  it('accepts international input directly and rejects missing context', () => {
    expect(normalizePhone('+255754123456')).toBe('+255754123456');
    expect(normalizePhone('00255754123456')).toBe('+255754123456');
    expect(() => normalizePhone('0754123456')).toThrow(/country context/);
  });
});
