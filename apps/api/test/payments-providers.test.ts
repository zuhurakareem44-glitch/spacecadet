/**
 * Payment provider selection tests (ADR-003 hardening):
 * - selecting an unconfigured real provider fails checkout loudly (never
 *   silently falls back to sandbox with real-money expectations);
 * - provider status endpoint reports configuration honestly;
 * - sandbox remains the default in dev/test.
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
let token = '';
let bookingId = '';

async function login(email: string): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo-password-123' })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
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
  token = await login('zuhura@spacecadet.example');

  const listings = await request(server).get('/api/v1/listings?category=stays').expect(200);
  const offerId = (listings.body as { items: Array<{ offers: Array<{ id: string }> }> }).items[0]!.offers[0]!.id;
  const hold = await request(server)
    .post(`/api/v1/offers/${offerId}/booking-holds`)
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'provider-test-hold')
    .send({ startsAt: '2027-02-01T14:00:00.000Z', endsAt: '2027-02-03T11:00:00.000Z' })
    .expect(201);
  bookingId = (hold.body as { id: string }).id;
}, 120_000);

afterAll(async () => {
  delete process.env['PAYMENT_PROVIDER'];
  await app.close();
});

describe('payment provider selection', () => {
  it('reports provider status honestly (sandbox configured, generic not)', async () => {
    const res = await request(server)
      .get('/api/v1/payments/providers')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const providers = (res.body as { providers: Array<{ name: string; configured: boolean }> }).providers;
    const sandbox = providers.find((p) => p.name === 'sandbox');
    const generic = providers.find((p) => p.name === 'generic_checkout');
    expect(sandbox?.configured).toBe(true);
    expect(generic?.configured).toBe(false); // no credentials in test env
  });

  it('fails checkout loudly when an unconfigured real provider is selected', async () => {
    process.env['PAYMENT_PROVIDER'] = 'generic_checkout';
    try {
      const res = await request(server)
        .post('/api/v1/payment-intents')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', 'provider-test-intent-1')
        .send({ bookingId });
      expect(res.status).toBe(503);
      expect(JSON.stringify(res.body)).toMatch(/not configured/i);
    } finally {
      delete process.env['PAYMENT_PROVIDER'];
    }
  });

  it('sandbox checkout still works after the failed attempt', async () => {
    const res = await request(server)
      .post('/api/v1/payment-intents')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'provider-test-intent-2')
      .send({ bookingId })
      .expect(201);
    expect((res.body as { status: string }).status).toBe('processing');
    expect((res.body as { providerReference?: string }).providerReference).toBeTruthy();
  });
});
