/**
 * Mobile contract tests for the APK fixes.
 *
 * Reported APK gaps pinned here:
 *  - messaging system missing entirely → conversations/thread/send/read/
 *    typing/poll endpoints must exist on the client and hit the same
 *    /conversations contract as web;
 *  - recommendations inside listings → getRelated() (GET /listings/:id/related);
 *  - cancel bookings → cancelBooking() posts to /bookings/:id/cancel with
 *    NO client-supplied `by` (the server derives customer vs seller —
 *    a client-sent side must never be honoured);
 *  - price sort buttons → search() forwards sort=price_asc/price_desc;
 *  - 404 poster → mediaUri() passes the API's absolute cover URL through
 *    and resolves legacy web-relative keys against the WEB origin, never
 *    the API origin (which 404s /catalogue/*).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: {} } },
}));

import { mediaUri, mobileApi } from './api.js';

interface CapturedCall {
  url: string;
  method: string;
  body: unknown;
}

let calls: CapturedCall[] = [];

function stubFetchOk(payload: unknown = {}): void {
  globalThis.fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ?? null });
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as never;
}

function calledPath(suffix: string): CapturedCall {
  const call = calls.find((c) => c.url.includes(suffix));
  if (!call) throw new Error(`No fetch call containing ${suffix}; calls: ${JSON.stringify(calls)}`);
  return call;
}

beforeEach(() => {
  calls = [];
});

describe('mediaUri (404 poster regression)', () => {
  it('passes absolute API cover URLs through unchanged', () => {
    const absolute = 'https://spacecadet-reg-a939.vercel.app/catalogue/stays/x/01-cover.jpg';
    expect(mediaUri(absolute)).toBe(absolute);
  });

  it('resolves legacy web-relative keys against the WEB origin, not the API', () => {
    const uri = mediaUri('/catalogue/vehicles/rav4/01-cover.jpg');
    expect(uri).toBe('https://spacecadet-reg-a939.vercel.app/catalogue/vehicles/rav4/01-cover.jpg');
    expect(uri).not.toContain('10.0.2.2');
    expect(uri).not.toContain('/api/v1');
  });

  it('returns null for empty keys (designed fallback tile, never a 404)', () => {
    expect(mediaUri(null)).toBeNull();
    expect(mediaUri(undefined)).toBeNull();
    expect(mediaUri('')).toBeNull();
    expect(mediaUri('   ')).toBeNull();
  });
});

describe('price sort buttons', () => {
  it('forwards sort=price_asc and sort=price_desc to the API', async () => {
    stubFetchOk({ items: [], meta: { total: 0 } });
    await mobileApi.search({ sort: 'price_asc', limit: 20 });
    expect(calledPath('/listings?')).toMatchObject({ method: 'GET' });
    expect(calledPath('/listings?').url).toContain('sort=price_asc');
    calls = [];
    await mobileApi.search({ sort: 'price_desc', limit: 20 });
    expect(calledPath('/listings?').url).toContain('sort=price_desc');
  });
});

describe('recommendations inside a listing', () => {
  it('getRelated hits GET /listings/:id/related', async () => {
    stubFetchOk([]);
    await mobileApi.getRelated('listing-123');
    const call = calledPath('/listings/listing-123/related');
    expect(call.method).toBe('GET');
  });
});

describe('cancel booking (no client-supplied side)', () => {
  it('posts to /bookings/:id/cancel without a `by` field', async () => {
    stubFetchOk({ id: 'booking-1', status: 'cancelled_by_customer' });
    await mobileApi.cancelBooking('booking-1');
    const call = calledPath('/bookings/booking-1/cancel');
    expect(call.method).toBe('POST');
    const body = JSON.parse(String(call.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('by');
  });

  it('forwards an optional reason only', async () => {
    stubFetchOk({ id: 'booking-1', status: 'cancelled_by_customer' });
    await mobileApi.cancelBooking('booking-1', 'plans changed');
    const body = JSON.parse(String(calledPath('/bookings/booking-1/cancel').body)) as Record<string, unknown>;
    expect(body).toEqual({ reason: 'plans changed' });
  });
});

describe('messaging client surface (was missing entirely)', () => {
  it('lists conversations and the unread count', async () => {
    stubFetchOk([]);
    await mobileApi.conversations();
    expect(calledPath('/conversations').method).toBe('GET');
    calls = [];
    await mobileApi.conversationUnreadCount();
    expect(calledPath('/conversations/unread-count').method).toBe('GET');
  });

  it('loads a thread, polls since a timestamp, and marks read', async () => {
    stubFetchOk({ messages: [] });
    await mobileApi.getConversation('conv-9');
    expect(calledPath('/conversations/conv-9').method).toBe('GET');
    calls = [];
    await mobileApi.pollMessages('conv-9', '2026-06-01T10:00:00.000Z');
    expect(calledPath('/conversations/conv-9/messages?since=')).toBeTruthy();
    calls = [];
    await mobileApi.markConversationRead('conv-9');
    const read = calledPath('/conversations/conv-9/read');
    expect(read.method).toBe('POST');
  });

  it('sends with a clientMessageId dedupe key and pings typing', async () => {
    stubFetchOk({});
    await mobileApi.sendMessage('conv-9', 'Hello seller', 'mobile-abc');
    const send = calledPath('/conversations/conv-9/messages');
    expect(send.method).toBe('POST');
    expect(JSON.parse(String(send.body))).toEqual({ body: 'Hello seller', clientMessageId: 'mobile-abc' });
    calls = [];
    await mobileApi.pingTyping('conv-9');
    expect(calledPath('/conversations/conv-9/typing').method).toBe('POST');
  });
});
