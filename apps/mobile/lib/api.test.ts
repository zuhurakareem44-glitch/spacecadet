/**
 * Mobile client unit tests — offline honesty (§18.6) and contract shapes.
 * SecureStore/Constants are mocked at the module boundary.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: {} } },
}));

import { mobileApi } from './api.js';

describe('mobile api client', () => {
  it('surfaces OFFLINE instead of faking success when fetch fails', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      throw new Error('Network request failed');
    }) as never;
    try {
      await expect(mobileApi.placeHold('offer-1', { startsAt: '2026-12-24T14:00:00Z', endsAt: '2026-12-26T11:00:00Z' }))
        .rejects.toMatchObject({ code: 'OFFLINE' });
    } finally {
      globalThis.fetch = original;
    }
  });

  it('maps API error codes through', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: { code: 'BOOKING_CONFLICT', message: 'conflict' } }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as never;
    await expect(mobileApi.search({ limit: 1 })).rejects.toMatchObject({ code: 'BOOKING_CONFLICT' });
  });
});
