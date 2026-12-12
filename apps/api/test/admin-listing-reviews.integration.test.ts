/**
 * Regression suite for "new listings don't reach admin so they can be
 * approved" (reported verbatim).
 *
 * Before the fix:
 *  - submit() left the listing in `submitted` — no admin surface listed
 *    it as awaiting a decision, and the ops workspace offered no approve
 *    action, so new listings were never published.
 *  - the seller dashboard offered a self-service "Publish" button from
 *    under_review/submitted, bypassing admin review entirely.
 *
 * Contract now:
 *  - submit lands in the admin queue (submitted → under_review) and is
 *    immediately visible at GET /ops/listing-reviews (staff only);
 *  - seller self-publish from the queue is forbidden (403);
 *  - staff approve publishes; staff reject returns to draft with a reason;
 *  - non-staff cannot read the queue or decide (403/401).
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
let sellerToken = '';
let customerToken = '';
let adminToken = '';
let partyId = '';
let assetId = '';

async function login(email: string): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo-password-123' })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
}

/** Create a fresh draft listing (seller) with one enquiry offer. */
async function createDraft(title: string): Promise<string> {
  const created = await request(server)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      assetId,
      representedPartyId: partyId,
      categorySlug: 'stays',
      title,
      description: 'Regression listing for the admin approval queue.',
      countryCode: 'TZ',
    })
    .expect(201);
  const listingId = (created.body as { id: string }).id;
  await request(server)
    .post(`/api/v1/listings/${listingId}/offers`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      transactionMode: 'enquiry_only',
      amountMinor: '5000000',
      currency: 'TZS',
      priceUnit: 'per_night',
    })
    .expect(201);
  return listingId;
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalGuards(new AuthGuard(app.get(AuthService), app.get(Reflector)));
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.init();
  server = app.getHttpServer();

  await request(server).post('/api/v1/demo/seed').expect(201);
  sellerToken = await login('seller@spacecadet.example');
  customerToken = await login('zuhura@spacecadet.example');
  adminToken = await login('admin@spacecadet.example');

  // The seeded seller's personal party + a fresh asset to list against.
  const parties = await request(server)
    .get('/api/v1/organizations')
    .set('Authorization', `Bearer ${sellerToken}`)
    .expect(200);
  partyId = (parties.body as Array<{ id: string; kind: string }>).find((p) => p.kind === 'individual')?.id
    ?? (parties.body as Array<{ id: string }>)[0]!.id;

  const asset = await request(server)
    .post(`/api/v1/organizations/${partyId}/assets`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ type: 'accommodation_unit' })
    .expect(201);
  assetId = (asset.body as { id: string }).id;
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('admin listing approvals (regression)', () => {
  it('submit puts the listing in the admin queue immediately', async () => {
    const listingId = await createDraft('Approval Queue Probe Villa');
    const submitted = await request(server)
      .post(`/api/v1/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({})
      .expect(201);
    expect((submitted.body as { status: string }).status).toBe('under_review');

    const queue = await request(server)
      .get('/api/v1/ops/listing-reviews')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const rows = queue.body as Array<{ id: string; status: string; title: string }>;
    const mine = rows.find((r) => r.id === listingId);
    expect(mine).toBeTruthy();
    expect(mine!.status).toBe('under_review');
    expect(mine!.title).toContain('Approval Queue Probe Villa');
  });

  it('seller cannot self-publish out of the review queue (403)', async () => {
    const listingId = await createDraft('Self Publish Attempt Cottage');
    await request(server)
      .post(`/api/v1/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({})
      .expect(201);
    const res = await request(server)
      .post(`/api/v1/listings/${listingId}/publish`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({})
      .expect(403);
    expect((res.body as { error: { message: string } }).error.message).toContain('awaiting admin approval');
  });

  it('staff approve publishes the listing and it leaves the queue', async () => {
    const listingId = await createDraft('Admin Approved Bungalow');
    await request(server)
      .post(`/api/v1/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({})
      .expect(201);

    const published = await request(server)
      .post(`/api/v1/ops/listings/${listingId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(201);
    expect((published.body as { status: string }).status).toBe('published');

    const queue = await request(server)
      .get('/api/v1/ops/listing-reviews')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((queue.body as Array<{ id: string }>).some((r) => r.id === listingId)).toBe(false);

    // And it is publicly visible now.
    const detail = await request(server).get(`/api/v1/listings/${listingId}`).expect(200);
    expect((detail.body as { status: string; restricted?: boolean }).status).toBe('published');
    expect((detail.body as { restricted?: boolean }).restricted).not.toBe(true);
  });

  it('staff reject returns the listing to draft', async () => {
    const listingId = await createDraft('Admin Rejected Shauri');
    await request(server)
      .post(`/api/v1/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({})
      .expect(201);
    const rejected = await request(server)
      .post(`/api/v1/ops/listings/${listingId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reasonCode: 'incomplete_details' })
      .expect(201);
    expect((rejected.body as { status: string }).status).toBe('draft');
  });

  it('non-staff cannot read the queue or decide (403/401)', async () => {
    const listingId = await createDraft('Queue Privacy Test House');
    await request(server)
      .post(`/api/v1/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({})
      .expect(201);

    const asCustomer = await request(server)
      .get('/api/v1/ops/listing-reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
    expect(asCustomer.status).toBe(403);

    const decideAsCustomer = await request(server)
      .post(`/api/v1/ops/listings/${listingId}/publish`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(403);
    expect(decideAsCustomer.status).toBe(403);

    await request(server).get('/api/v1/ops/listing-reviews').expect(401);
  });
});
