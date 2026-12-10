import { describe, expect, it } from 'vitest';
import { createOutboxEvent, Inbox, recordDeliveryOutcome } from './outbox.js';

describe('transactional outbox (SPEC §13.4, §15.2 case 10)', () => {
  it('retries with backoff and dead-letters after max attempts', () => {
    const event = createOutboxEvent({ aggregateType: 'booking', aggregateId: 'bk_1', type: 'booking.confirmed', payload: {}, maxAttempts: 3 });
    recordDeliveryOutcome(event, 'failed', 'queue_down');
    expect(event.status).toBe('pending');
    expect(event.nextAttemptAt).not.toBeNull();
    recordDeliveryOutcome(event, 'failed', 'queue_down');
    recordDeliveryOutcome(event, 'failed', 'queue_down');
    expect(event.status).toBe('dead_letter');
    expect(event.attempts).toBe(3);
  });

  it('case 10: replayed events are processed exactly once by the inbox', () => {
    const inbox = new Inbox();
    let effects = 0;
    expect(inbox.processOnce('ob_1', () => { effects += 1; })).toBe(true);
    // Simulate queue restart + replay of the same event.
    expect(inbox.processOnce('ob_1', () => { effects += 1; })).toBe(false);
    expect(effects).toBe(1);
  });

  it('marks delivery success', () => {
    const event = createOutboxEvent({ aggregateType: 'x', aggregateId: '1', type: 'x.y', payload: null });
    recordDeliveryOutcome(event, 'delivered');
    expect(event.status).toBe('delivered');
    expect(event.nextAttemptAt).toBeNull();
  });
});
