/**
 * Regression: "a way to cancel bookings".
 *
 * The domain state machine is the contract the API enforces, so the
 * cancellable set is pinned here: every state a customer/seller still
 * needs to escape from MUST allow a cancel transition, and terminal
 * states MUST NOT (a second cancel must 409, not resurrect).
 *
 * Before cancellations were reachable end-to-end (no UI at all), holds
 * could only age out after 30 minutes — confirmed bookings were stuck.
 */
import { describe, expect, it } from 'vitest';
import {
  BOOKING_TERMINAL_STATUSES,
  BOOKING_TRANSITIONS,
  canTransition,
  transitionBooking,
  type BookingStatus,
} from './state-machines.js';

const CANCELLABLE: BookingStatus[] = [
  'draft',
  'held',
  'pending_payment',
  'confirmed',
  'disputed',
];

describe('booking cancellation transitions', () => {
  it.each(CANCELLABLE)('%s can be cancelled by the customer', (from) => {
    expect(canTransition(BOOKING_TRANSITIONS, from, 'cancelled_by_customer')).toBe(true);
    const event = transitionBooking(from, 'cancelled_by_customer', 'customer_1');
    expect(event.type).toBe('cancelled');
    expect(event.to).toBe('cancelled_by_customer');
  });

  it.each(CANCELLABLE)('%s can be cancelled by the seller', (from) => {
    if (from === 'draft') {
      // A draft was never held; seller-cancel from draft is not offered.
      expect(canTransition(BOOKING_TRANSITIONS, from, 'cancelled_by_seller')).toBe(false);
      return;
    }
    expect(canTransition(BOOKING_TRANSITIONS, from, 'cancelled_by_seller')).toBe(true);
  });

  it.each(BOOKING_TERMINAL_STATUSES)('terminal %s cannot be cancelled again', (from) => {
    expect(canTransition(BOOKING_TRANSITIONS, from, 'cancelled_by_customer')).toBe(false);
    expect(canTransition(BOOKING_TRANSITIONS, from, 'cancelled_by_seller')).toBe(false);
  });

  it('in_progress cannot be cancelled (visit already started)', () => {
    expect(canTransition(BOOKING_TRANSITIONS, 'in_progress', 'cancelled_by_customer')).toBe(false);
    expect(canTransition(BOOKING_TRANSITIONS, 'in_progress', 'cancelled_by_seller')).toBe(false);
  });

  it('a cancelled booking records the actor and timestamp', () => {
    const at = new Date('2026-06-01T10:00:00.000Z');
    const event = transitionBooking('confirmed', 'cancelled_by_customer', 'user_42', 'plans changed', at);
    expect(event.actorId).toBe('user_42');
    expect(event.at).toEqual(at);
    expect(event.reason).toBe('plans changed');
  });
});
