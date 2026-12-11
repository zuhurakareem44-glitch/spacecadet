/**
 * Account & settings integration tests (Batch 2).
 *
 * Covers: account-type derivation by membership/staff tier, privilege
 * gating of organization + platform categories, personal settings
 * round-trip, password change (wrong current rejected; other sessions
 * revoked), session listing/revocation, and delete-account semantics
 * (email confirmation, password check, login dead afterwards,
 * re-registration refused via tombstone).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { AuthGuard } from '../src/auth/auth.guard.js';
import { AuthService } from '../src/auth/auth.service.js';
import { Reflector } from '@nestjs/core';
import { ApiExceptionFilter } from '../src/common/exception.filter.js';

let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;
let auth: AuthService;

const PASSWORD = 'demo-password-123';

async function login(email: string, password = PASSWORD): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
}

async function register(email: string): Promise<string> {
  // The register endpoint is rate-limited (5/min/IP). In this fast suite
  // the budget runs out mid-file; back off once (rolling window) instead
  // of flaking with 429s.
  let lastError: unknown;
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await request(server)
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: 'Settings Tester' });
    if (res.status === 201) {
      return (res.body as { accessToken: string }).accessToken;
    }
    lastError = new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
    if (res.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 21_000));
  }
  throw lastError;
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  auth = app.get(AuthService);
  app.useGlobalGuards(new AuthGuard(auth, app.get(Reflector)));
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.init();
  server = app.getHttpServer();
  await request(server).post('/api/v1/demo/seed').expect(201);
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('account type derivation', () => {
  it('plain customer is individual with only personal categories', async () => {
    const token = await login('zuhura@spacecadet.example');
    const res = await request(server)
      .get('/api/v1/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = res.body as { accountType: string; categories: string[] };
    expect(body.accountType).toBe('individual');
    expect(body.categories).toContain('account');
    expect(body.categories).not.toContain('organization');
    expect(body.categories).not.toContain('platform');
  });

  it('platform admin is staff and sees the platform category', async () => {
    const token = await login('admin@spacecadet.example');
    const res = await request(server)
      .get('/api/v1/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = res.body as { accountType: string; categories: string[] };
    expect(body.accountType).toBe('staff');
    expect(body.categories).toContain('platform');
  });
});

describe('personal settings', () => {
  it('round-trips profile, locale, phone and preference toggles', async () => {
    const token = await register(`settings-roundtrip-${Date.now()}@example.com`);
    const patch = await request(server)
      .patch('/api/v1/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'Renamed Person',
        preferredLocale: 'sw',
        countryCode: 'TZ',
        phone: '0754123456',
        notifications: { emailMarketing: true, smsAlerts: true },
        privacy: { shareSavedSignals: true },
        listings: { defaultLocationPrecision: 'hidden' },
      })
      .expect(200);
    const settings = patch.body as {
      displayName: string;
      preferredLocale: string;
      phoneE164: string | null;
      notifications: { emailMarketing: boolean; smsAlerts: boolean; emailEnquiries: boolean };
      privacy: { shareSavedSignals: boolean };
      listings: { defaultLocationPrecision: string };
    };
    expect(settings.displayName).toBe('Renamed Person');
    expect(settings.preferredLocale).toBe('sw');
    expect(settings.phoneE164).toBe('+255754123456');
    expect(settings.notifications.emailMarketing).toBe(true);
    expect(settings.notifications.smsAlerts).toBe(true);
    // untouched keys keep defaults (partial merge, not replace)
    expect(settings.notifications.emailEnquiries).toBe(true);
    expect(settings.privacy.shareSavedSignals).toBe(true);
    expect(settings.listings.defaultLocationPrecision).toBe('hidden');

    const reread = await request(server)
      .get('/api/v1/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((reread.body as { settings: { displayName: string } }).settings.displayName).toBe(
      'Renamed Person',
    );
  });

  it('rejects unknown settings keys (strict schema)', async () => {
    const token = await login('zuhura@spacecadet.example');
    await request(server)
      .patch('/api/v1/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ isAdmin: true })
      .expect(400);
  });
});

describe('privilege gating', () => {
  it('individual cannot read platform settings', async () => {
    const token = await login('zuhura@spacecadet.example');
    await request(server)
      .get('/api/v1/me/platform-settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('platform admin can read and update platform settings', async () => {
    const token = await login('admin@spacecadet.example');
    const read = await request(server)
      .get('/api/v1/me/platform-settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((read.body as { maintenanceMode: boolean }).maintenanceMode).toBe(false);

    const updated = await request(server)
      .patch('/api/v1/me/platform-settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ announcement: 'Scheduled maintenance Sunday 02:00 EAT' })
      .expect(200);
    expect((updated.body as { announcement: string }).announcement).toContain('maintenance');
  });

  it('organization settings require owner/admin membership in THAT org', async () => {
    // Create a fresh org as a throwaway user — deterministic ownership,
    // independent of demo-seed membership wiring.
    const ownerToken = await register(`org-owner-${Date.now()}@example.com`);
    const created = await request(server)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ legalName: 'Settings Test Org Ltd' })
      .expect(201);
    const org = created.body as { id: string; kind?: string };
    expect(org.id).toBeTruthy();

    const ok = await request(server)
      .patch(`/api/v1/me/organizations/${org!.id}/settings`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ requirePublishApproval: true })
      .expect(200);
    expect((ok.body as { requirePublishApproval: boolean }).requirePublishApproval).toBe(true);

    const stranger = await register(`org-stranger-${Date.now()}@example.com`);
    await request(server)
      .get(`/api/v1/me/organizations/${org!.id}/settings`)
      .set('Authorization', `Bearer ${stranger}`)
      .expect(403);
  });
});

describe('password & sessions', () => {
  it('rejects a wrong current password', async () => {
    const token = await register(`pw-wrong-${Date.now()}@example.com`);
    await request(server)
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'not-the-password', newPassword: 'new-secret-456' })
      .expect(403);
  });

  it('password change revokes other sessions but keeps the current one', async () => {
    const email = `pw-rotate-${Date.now()}@example.com`;
    await register(email);
    const first = await login(email);
    const second = await login(email);

    const sessions = await request(server)
      .get('/api/v1/me/sessions')
      .set('Authorization', `Bearer ${first}`)
      .expect(200);
    const list = sessions.body as Array<{ tokenId: string; current: boolean }>;
    expect(list.length).toBeGreaterThanOrEqual(2);
    expect(list.filter((s) => s.current)).toHaveLength(1);

    await request(server)
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${first}`)
      .send({ currentPassword: PASSWORD, newPassword: 'rotated-secret-99' })
      .expect(201);

    // the other session is dead; the current one still works
    await request(server).get('/api/v1/me/settings').set('Authorization', `Bearer ${second}`).expect(401);
    await request(server).get('/api/v1/me/settings').set('Authorization', `Bearer ${first}`).expect(200);
    // old password no longer logs in; new one does
    await request(server)
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(401);
    await login(email, 'rotated-secret-99');
  });

  it('revoking a session kills only that token', async () => {
    const email = `session-revoke-${Date.now()}@example.com`;
    await register(email);
    const keeper = await login(email);
    const victim = await login(email);
    const sessions = await request(server)
      .get('/api/v1/me/sessions')
      .set('Authorization', `Bearer ${keeper}`)
      .expect(200);
    const list = sessions.body as Array<{ tokenId: string; current: boolean }>;
    // Sessions sorted by issuance: [register, keeper-login, victim-login].
    // The victim is the LAST non-current one — the register token is also
    // non-current and must not be confused with the victim.
    const victimId = [...list].reverse().find((s) => !s.current)?.tokenId;
    expect(victimId).toBeTruthy();
    expect(victimId).not.toBe(list.find((s) => s.current)?.tokenId);

    await request(server)
      .delete(`/api/v1/me/sessions/${victimId}`)
      .set('Authorization', `Bearer ${keeper}`)
      .expect(200);
    await request(server).get('/api/v1/me/settings').set('Authorization', `Bearer ${victim}`).expect(401);
    await request(server).get('/api/v1/me/settings').set('Authorization', `Bearer ${keeper}`).expect(200);
  }, 180_000);

  it('logout revokes the presented token only', async () => {
    const email = `logout-${Date.now()}@example.com`;
    const token = await register(email);
    await request(server)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    await request(server).get('/api/v1/me/settings').set('Authorization', `Bearer ${token}`).expect(401);
  }, 180_000);
});

describe('delete account', () => {
  it('requires exact email confirmation and the correct password', async () => {
    const email = `delete-guards-${Date.now()}@example.com`;
    const token = await register(email);

    await request(server)
      .delete('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: PASSWORD, confirmEmail: 'someone-else@example.com' })
      .expect(400);
    await request(server)
      .delete('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'wrong-password', confirmEmail: email })
      .expect(403);
  }, 180_000);

  it('deletion kills login, existing tokens, and blocks re-registration', async () => {
    const email = `delete-me-${Date.now()}@example.com`;
    const token = await register(email);

    const res = await request(server)
      .delete('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: PASSWORD, confirmEmail: email })
      .expect(200);
    expect((res.body as { ok: boolean }).ok).toBe(true);

    await request(server).get('/api/v1/me/settings').set('Authorization', `Bearer ${token}`).expect(401);
    await request(server)
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(401);
    const reregister = await request(server)
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: 'Back Again' })
      .expect(409);
    expect((reregister.body as { error: { code: string } }).error.code).toBe('EMAIL_DELETED');
    expect(auth.isDeletedEmail(email)).toBe(true);
  }, 180_000);
});
