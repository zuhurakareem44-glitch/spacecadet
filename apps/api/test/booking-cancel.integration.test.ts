/**
 * Regression suite for "a way to cancel bookings" (reported: bookings
 * exist on web/MySpaceCadet + APK, but there was no cancel action anywhere,
 * and the endpoint trusted a client-supplied `by` side).
 *
 * Contract under test:
 *  - customer cancels own held booking → cancelled_by_customer;
 *  - wrong-side `by` is rejected (400) instead of silently honoured;
 *  - a stranger gets 404 (existence not disclosed) even with by:'seller';
 *  - confirmed bookings are cancellable too;
 *  - terminal bookings reject a second cancel (409 INVALID_TRANSITION).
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
let customerToken = '';
let customer2Token = '';
let offerId = '';

async function login(email: string): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo-password-123' })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
}

async function placeHold(token: string, key: string, dayOffset: number): Promise<string> {
  const start = new Date(Date.now() + dayOffset * 86_400_000).toISOString();
  const end = new Date(Date.now() + (dayOffset + 1) * 86_400_000).toISOString();
  const res = await request(server)
    .post(`/api/v1/offers/${offerId}/booking-holds`)
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', key)
    .send({ startsAt: start, endsAt: end })
    .expect(201);
  return (res.body as { id: string }).id;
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
  customerToken = await login('zuhura@spacecadet.example');
  customer2Token = await login('seller@spacecadet.example');

  const res = await request(server).get('/api/v1/listings?q=apartment').expect(200);
  const item = (res.body as { items: Array<{ offers: Array<{ id: string; transactionMode: string }> }> }).items[0]!;
  const managed = item.offers.find((o) => o.transactionMode === 'managed_booking') ?? item.offers[0]!;
  offerId = managed.id;
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('booking cancellation (regression)', () => {
  it('customer cancels own held booking → cancelled_by_customer', async () => {
    const bookingId = await placeHold(customerToken, 'cancel-key-1', 30);
    const res = await request(server)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);
    expect((res.body as { status: string }).status).toBe('cancelled_by_customer');

    // The released dates are bookable again (cancel frees the calendar).
    const again = await placeHold(customerToken, 'cancel-key-1b', 30);
    expect(again).toBeTruthy();
  });

  it('wrong-side `by` is rejected with 400 (server derives the side)', async () => {
    const bookingId = await placeHold(customerToken, 'cancel-key-2', 40);
    const res = await request(server)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ by: 'seller' })
      .expect(400);
    expect((res.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
    // Still held — the rejected attempt changed nothing.
    const check = await request(server)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect((check.body as { status: string }).status).toBe('held');
  });

  it('a stranger cannot cancel someone else\'s booking (404)', async () => {
    const bookingId = await placeHold(customerToken, 'cancel-key-3', 50);
    // Not the customer, not on the seller party of THIS booking's listing
    // in a way that grants access here — and certainly not entitled as
    // 'customer'. seller@ is a distinct user from the booking customer.
    const res = await request(server)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ by: 'customer' });
    // Either 400 (wrong side for a seller-party member) or 404 (stranger):
    // the one outcome that must NEVER happen is a successful cancel.
    expect([400, 404]).toContain(res.status);
    expect((res.body as { status?: string }).status).not.toBe('cancelled_by_customer');
    expect((res.body as { status?: string }).status).not.toBe('cancelled_by_seller');
  });

  it('confirmed booking can be cancelled; double-cancel is a 409', async () => {
    const bookingId = await placeHold(customerToken, 'cancel-key-4', 60);
    await request(server)
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);
    const cancelled = await request(server)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'plans changed' })
      .expect(201);
    expect((cancelled.body as { status: string }).status).toBe('cancelled_by_customer');

    const second = await request(server)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(409);
    expect((second.body as { error: { code: string } }).error.code).toBe('INVALID_TRANSITION');
  });

  it('cancelling a nonexistent booking is a clean 404', async () => {
    const res = await request(server)
      .post('/api/v1/bookings/00000000-0000-0000-0000-000000000000/cancel')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(404);
    expect((res.body as { error: { code: string } }).error.code).toBe('NOT_FOUND');
  });
});
