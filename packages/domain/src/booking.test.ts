import { describe, expect, it } from 'vitest';
import {
  BookingConflictError,
  expireHoldIfStale,
  placeHold,
  releaseHoldOnPaymentFailure,
  type BookingInventory,
  type BookingRecord,
} from './booking.js';
import { money } from './money.js';

class MemoryInventory implements BookingInventory {
  private readonly byAsset = new Map<string, BookingRecord[]>();
  listForAsset(assetId: string): BookingRecord[] {
    return [...(this.byAsset.get(assetId) ?? [])];
  }
  insert(booking: BookingRecord): void {
    const list = this.byAsset.get(booking.assetId) ?? [];
    list.push(booking);
    this.byAsset.set(booking.assetId, list);
  }
  update(): void {
    /* records are mutated in place by the pure core */
  }
}

const NOW = new Date('2026-12-10T08:00:00.000Z');
function baseRequest(overrides: Partial<Parameters<typeof placeHold>[1]> = {}) {
  return {
    assetId: 'asset_1',
    offerId: 'offer_1',
    listingId: 'listing_1',
    listingStatus: 'published',
    transactionMode: 'managed_booking',
    canManageBookings: true,
    customerPartyId: 'party_customer',
    sellerPartyId: 'party_seller',
    startsAt: new Date('2026-12-20T14:00:00.000Z'),
    endsAt: new Date('2026-12-22T11:00:00.000Z'),
    timeZone: 'Africa/Dar_es_Salaam',
    charges: [
      { kind: 'base' as const, label: '2 nights', amount: money(12000000n, 'TZS') }, // TZS 120,000.00
      { kind: 'cleaning_fee' as const, label: 'Cleaning', amount: money(1500000n, 'TZS') },
      { kind: 'deposit' as const, label: 'Refundable deposit', amount: money(5000000n, 'TZS') },
    ],
    cancellationPolicyVersion: 'tz-stays-v1',
    now: NOW,
    ...overrides,
  };
}

describe('booking holds (SPEC §6.7, §15.2)', () => {
  it('case 1: at most one overlapping active reservation succeeds', () => {
    const inventory = new MemoryInventory();
    const first = placeHold(inventory, baseRequest());
    expect(first.status).toBe('held');
    expect(first.holdExpiresAt?.getTime()).toBe(NOW.getTime() + 30 * 60_000);
    expect(() => placeHold(inventory, baseRequest({ customerPartyId: 'party_other' }))).toThrow(
      BookingConflictError,
    );
  });

  it('touching ranges do not conflict (checkout = next checkin)', () => {
    const inventory = new MemoryInventory();
    placeHold(inventory, baseRequest());
    const next = placeHold(
      inventory,
      baseRequest({
        startsAt: new Date('2026-12-22T11:00:00.000Z'),
        endsAt: new Date('2026-12-24T11:00:00.000Z'),
      }),
    );
    expect(next.status).toBe('held');
  });

  it('case 6: booking snapshots charges; later offer edits cannot mutate it', () => {
    const inventory = new MemoryInventory();
    const charges = baseRequest().charges.map((c) => ({ ...c, amount: { ...c.amount } }));
    const booking = placeHold(inventory, baseRequest({ charges }));
    charges[0]!.amount.minor = 1n; // simulate seller editing price afterwards
    expect(booking.charges[0]?.amount.minor).toBe(12000000n);
    expect(booking.total.minor).toBe(12000000n + 1500000n); // deposit excluded from total
  });

  it('case 8: moderation-hidden listing cannot be booked', () => {
    const inventory = new MemoryInventory();
    expect(() => placeHold(inventory, baseRequest({ listingStatus: 'moderation_hold' }))).toThrow(
      /not published/,
    );
    expect(() => placeHold(inventory, baseRequest({ listingStatus: 'paused' }))).toThrow(/not published/);
  });

  it('enquiry-only offers cannot create booking holds (BKG-001)', () => {
    const inventory = new MemoryInventory();
    expect(() => placeHold(inventory, baseRequest({ transactionMode: 'enquiry_only' }))).toThrow(
      /managed booking/,
    );
  });

  it('case 4: stale holds expire and release the unit; payment failure releases too', () => {
    const inventory = new MemoryInventory();
    const booking = placeHold(inventory, baseRequest());
    const later = new Date(NOW.getTime() + 31 * 60_000);
    expect(expireHoldIfStale(booking, later)?.to).toBe('expired');
    // Unit is free now.
    const rebooked = placeHold(inventory, baseRequest({ now: later }));
    expect(rebooked.status).toBe('held');
    releaseHoldOnPaymentFailure(rebooked, 'system');
    expect(rebooked.status).toBe('payment_failed');
    expect(rebooked.holdExpiresAt).toBeNull();
  });
});
