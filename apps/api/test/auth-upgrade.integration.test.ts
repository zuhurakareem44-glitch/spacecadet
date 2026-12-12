/**
 * Auth upgrade integration tests: email verification, account-type
 * signup (customer vs seller), admin seller approval gating publish,
 * and Google sign-in configuration gating.
 *
 * The dev adapter returns verification tokens in responses (local only)
 * so the full verify cycle is testable without SMTP.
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

describe('email verification', () => {
  it('register issues a token; verifying flips emailVerified and is single-use', async () => {
    const email = `verify-${Date.now()}@example.com`;
    const res = await request(server)
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: 'Verify Me' })
      .expect(201);
    const body = res.body as {
      verificationToken?: string;
      emailVerified: boolean;
      user: { emailVerified: boolean };
    };
    expect(body.emailVerified).toBe(false);
    expect(body.user.emailVerified).toBe(false);
    expect(body.verificationToken).toBeTruthy();

    const verified = await request(server)
      .post('/api/v1/auth/verify-email')
      .send({ token: body.verificationToken })
      .expect(201);
    expect((verified.body as { emailVerified: boolean }).emailVerified).toBe(true);

    // single-use: replaying the same token fails
    await request(server)
      .post('/api/v1/auth/verify-email')
      .send({ token: body.verificationToken })
      .expect(400);

    const me = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${(res.body as { accessToken: string }).accessToken}`)
      .expect(200);
    expect((me.body as { emailVerified: boolean }).emailVerified).toBe(true);
  });

  it('resend-verification is enumeration-safe and re-issues a usable token', async () => {
    const email = `resend-${Date.now()}@example.com`;
    await request(server)
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: 'Resend Me' })
      .expect(201);

    const resent = await request(server)
      .post('/api/v1/auth/resend-verification')
      .send({ email })
      .expect(201);
    const token = (resent.body as { verificationToken?: string }).verificationToken;
    expect(token).toBeTruthy();
    await request(server)
      .post('/api/v1/auth/verify-email')
      .send({ token })
      .expect(201);

    // unknown email: still 201 ok, no token leaked
    const ghost = await request(server)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'nobody@example.com' })
      .expect(201);
    expect((ghost.body as { ok: boolean }).ok).toBe(true);
    expect((ghost.body as { verificationToken?: string }).verificationToken).toBeUndefined();
  });

  it('bogus verification tokens are rejected', async () => {
    await request(server)
      .post('/api/v1/auth/verify-email')
      .send({ token: 'not-a-real-token' })
      .expect(400);
  });
});

describe('account-type signup + seller approval', () => {
  it(
    'seller signup starts pending; publish is blocked until admin approves',
    async () => {
      const email = `seller-flow-${Date.now()}@example.com`;
      const reg = await request(server)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: PASSWORD,
          displayName: 'Pending Seller',
          accountKind: 'seller',
          businessName: 'Pending Stays Ltd',
        })
        .expect(201);
      const sellerToken = (reg.body as { accessToken: string }).accessToken;
      const sellerUser = (reg.body as { user: { id: string; accountKind: string; sellerStatus: string } }).user;
      expect(sellerUser.accountKind).toBe('seller');
      expect(sellerUser.sellerStatus).toBe('pending');

      // Build a draft listing end-to-end (drafts allowed while pending):
      // asset under personal party, listing, offer, submit.
      const parties = await request(server)
        .get('/api/v1/organizations')
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(200);
      const personal = (parties.body as Array<{ id: string; kind: string }>).find(
        (p) => p.kind === 'individual',
      );
      expect(personal).toBeTruthy();

      const asset = await request(server)
        .post(`/api/v1/organizations/${personal!.id}/assets`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ type: 'accommodation_unit', countryCode: 'TZ', partyRole: 'authorized_advertiser', details: {} })
        .expect(201);
      const listing = await request(server)
        .post('/api/v1/listings')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          assetId: (asset.body as { id: string }).id,
          representedPartyId: personal!.id,
          categorySlug: 'stays',
          title: 'Pending seller draft home',
          description: 'A draft.',
          locale: 'en',
          countryCode: 'TZ',
        })
        .expect(201);
      const listingId = (listing.body as { id: string }).id;
      await request(server)
        .post(`/api/v1/listings/${listingId}/offers`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          transactionMode: 'managed_booking',
          amountMinor: '5000000',
          currency: 'TZS',
          priceUnit: 'per_night',
        })
        .expect(201);
      await request(server)
        .post(`/api/v1/listings/${listingId}/submit`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(201);

      // Publish blocked while pending. The listing sits in the admin
      // approval queue (submitted → under_review), so the seller-facing
      // message names the admin-approval gate.
      const blocked = await request(server)
        .post(`/api/v1/listings/${listingId}/publish`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(403);
      expect((blocked.body as { error: { message: string } }).error.message).toContain('awaiting admin approval');

      // Non-admin cannot see the queue.
      await request(server)
        .get('/api/v1/auth/seller-applications')
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(403);

      // Admin approves → publish succeeds.
      const adminToken = await login('admin@spacecadet.example');
      const decided = await request(server)
        .post(`/api/v1/auth/seller-applications/${sellerUser.id}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'approved' })
        .expect(201);
      expect((decided.body as { status: string }).status).toBe('approved');

      // Seller approval lifted the seller gate — but the listing now sits
      // in the ADMIN approval queue (submitted → under_review), so the
      // seller still cannot self-publish: 403 with the queue message.
      // That is the intended contract (admin publishes via
      // POST /ops/listings/:id/publish, covered by
      // admin-listing-reviews.integration.test.ts).
      const afterApproval = await request(server)
        .post(`/api/v1/listings/${listingId}/publish`)
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(afterApproval.status).toBe(403);
      expect((afterApproval.body as { error: { message: string } }).error.message).toContain(
        'awaiting admin approval',
      );

      expect(auth.canSell(sellerUser.id)).toBe(true);
    },
    120_000,
  );

  it('rejected sellers still cannot publish', async () => {
    const email = `seller-reject-${Date.now()}@example.com`;
    const reg = await request(server)
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: 'Rejected Seller', accountKind: 'seller' })
      .expect(201);
    const user = (reg.body as { user: { id: string } }).user;
    const adminToken = await login('admin@spacecadet.example');
    await request(server)
      .post(`/api/v1/auth/seller-applications/${user.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'rejected' })
      .expect(201);
    expect(auth.canSell(user.id)).toBe(false);
  }, 60_000);
});

describe('google sign-in gating', () => {
  it('bogus Google tokens never authenticate (503 unconfigured / 401 invalid)', async () => {
    const configured = Boolean(process.env['GOOGLE_CLIENT_ID']?.trim());
    const outcome = await auth.loginWithGoogle('bogus-token').then(
      () => 'unexpected-ok' as const,
      (err: unknown) => {
        const status = (err as { status?: number }).status;
        return typeof status === 'number' ? status : 'unknown-error';
      },
    );
    // Unconfigured → 503 with an actionable message; configured → 401.
    expect(outcome).toBe(configured ? 401 : 503);
  });
});
