import { describe, expect, it } from 'vitest';
import {
  canTransition,
  DEAL_TRANSITIONS,
  InvalidTransitionError,
  LISTING_TRANSITIONS,
  transitionBooking,
} from './state-machines.js';

describe('state machines (SPEC §6.7 booking, §6.3 listings, §6.6 deals)', () => {
  it('booking happy path: draft → held → confirmed → in_progress → completed', () => {
    const e1 = transitionBooking('draft', 'held', 'user_1');
    expect(e1.type).toBe('hold_placed');
    const e2 = transitionBooking('held', 'confirmed', 'user_1');
    expect(e2.type).toBe('confirmed');
    expect(transitionBooking('confirmed', 'in_progress', 'host_1').type).toBe('checked_in');
    expect(transitionBooking('in_progress', 'completed', 'host_1').type).toBe('completed');
  });

  it('booking rejects illegal jumps (client screen cannot confirm)', () => {
    expect(() => transitionBooking('draft', 'confirmed', 'user_1')).toThrow(InvalidTransitionError);
    expect(() => transitionBooking('completed', 'confirmed', 'user_1')).toThrow(InvalidTransitionError);
    expect(() => transitionBooking('expired', 'confirmed', 'user_1')).toThrow(InvalidTransitionError);
  });

  it('listing cannot publish from draft without review (LST-003)', () => {
    expect(canTransition(LISTING_TRANSITIONS, 'draft', 'published')).toBe(false);
    expect(canTransition(LISTING_TRANSITIONS, 'under_review', 'published')).toBe(true);
    // Moderation hold removes public availability immediately.
    expect(canTransition(LISTING_TRANSITIONS, 'published', 'moderation_hold')).toBe(true);
    expect(canTransition(LISTING_TRANSITIONS, 'moderation_hold', 'published')).toBe(true);
  });

  it('deal states never imply legal transfer (DEAL-006)', () => {
    expect(canTransition(DEAL_TRANSITIONS, 'agreement_preparation', 'reported_completed')).toBe(true);
    expect(canTransition(DEAL_TRANSITIONS, 'negotiating', 'reported_completed')).toBe(false);
    expect(canTransition(DEAL_TRANSITIONS, 'cancelled', 'reported_completed')).toBe(false);
  });
});
