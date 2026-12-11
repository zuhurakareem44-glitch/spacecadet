/**
 * Payment provider selection tests (ADR-003 hardening):
 * - selecting an unconfigured real provider fails checkout loudly (never
 *   silently falls back to sandbox with real-money expectations);
 * - provider status endpoint reports configuration honestly;
 * - sandbox remains the default in dev/test.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GenericCheckoutProvider } from '../src/payments/providers/generic-checkout.provider.js';
import { ProviderNotConfiguredError } from '../src/payments/providers/payment-provider.js';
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

const PAYMENT_ENV_KEYS = [
  'PAYMENT_API_BASE_URL',
  'PAYMENT_API_KEY',
  'PAYMENT_MERCHANT_REF',
  'PAYMENT_WEBHOOK_SECRET',
  'PAYMENT_PROVIDER',
  'PAYMENT_TIMEOUT_MS',
  'PUBLIC_API_BASE_URL',
] as const;

function clearPaymentEnv(): void {
  for (const key of PAYMENT_ENV_KEYS) delete process.env[key];
}

function configureGenericEnv(): void {
  process.env['PAYMENT_API_BASE_URL'] = 'https://payments.example.test';
  process.env['PAYMENT_API_KEY'] = 'test-api-key';
  process.env['PAYMENT_MERCHANT_REF'] = 'merchant-123';
  process.env['PAYMENT_WEBHOOK_SECRET'] = 'test-webhook-secret';
  process.env['PUBLIC_API_BASE_URL'] = 'https://api.example.test';
}

describe('GenericCheckoutProvider HTTP behaviour', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearPaymentEnv();
  });

  it('rejects unconfigured charge with ProviderNotConfiguredError', async () => {
    clearPaymentEnv();
    const provider = new GenericCheckoutProvider();
    await expect(
      provider.charge({
        intentId: 'intent-1',
        bookingId: null,
        amountMinor: 1000n,
        currency: 'TZS',
        idempotencyKey: 'idem-1',
      }),
    ).rejects.toBeInstanceOf(ProviderNotConfiguredError);
  });

  it('posts charge to the configured URL with auth headers and maps the response', async () => {
    configureGenericEnv();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 201,
      text: async () =>
        JSON.stringify({
          id: 'prov-ref-1',
          checkoutUrl: 'https://checkout.example.test/pay',
          status: 'requires_action',
        }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GenericCheckoutProvider();
    const result = await provider.charge({
      intentId: 'intent-2',
      bookingId: 'booking-2',
      amountMinor: 2500n,
      currency: 'TZS',
      idempotencyKey: 'idem-2',
    });

    expect(result.providerReference).toBe('prov-ref-1');
    expect(result.checkoutUrl).toBe('https://checkout.example.test/pay');
    expect(result.status).toBe('requires_action');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://payments.example.test/charges');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer test-api-key');
    expect(headers['Idempotency-Key']).toBe('idem-2');
    expect(headers['Content-Type']).toBe('application/json');
    const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(payload['amountMinor']).toBe('2500');
    expect(payload['currency']).toBe('TZS');
    expect(payload['reference']).toBe('intent-2');
    expect(payload['idempotencyKey']).toBe('idem-2');
    expect(payload['callbackUrl']).toBe('https://api.example.test/webhooks/generic_checkout');
  });

  it('retries a network error exactly once then throws', async () => {
    configureGenericEnv();
    const fetchMock = vi.fn(async () => {
      throw new Error('socket hang up');
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GenericCheckoutProvider();
    await expect(
      provider.charge({
        intentId: 'intent-3',
        bookingId: null,
        amountMinor: 1000n,
        currency: 'TZS',
        idempotencyKey: 'idem-3',
      }),
    ).rejects.toThrow(/socket hang up/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry HTTP 500 responses', async () => {
    configureGenericEnv();
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 500,
      text: async () => 'internal server error',
    }));
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GenericCheckoutProvider();
    await expect(
      provider.charge({
        intentId: 'intent-4',
        bookingId: null,
        amountMinor: 1000n,
        currency: 'TZS',
        idempotencyKey: 'idem-4',
      }),
    ).rejects.toThrow(/HTTP 500/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
