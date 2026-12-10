import { describe, expect, it } from 'vitest';
import { money } from './money.js';
import {
  applyProviderEvent,
  applySucceededRefund,
  refundableBalance,
  requestRefund,
  transitionRefund,
  type PaymentIntentRecord,
  type ProviderEventRecord,
  type RefundRecord,
} from './payments.js';

function makeIntent(overrides: Partial<PaymentIntentRecord> = {}): PaymentIntentRecord {
  return {
    id: 'pi_1',
    providerAccountId: 'pa_1',
    bookingId: 'bk_1',
    purpose: 'booking_payment',
    amount: money(100000n, 'TZS'),
    refundedMinor: 0n,
    status: 'processing',
    idempotencyKey: 'idem_1',
    createdAt: new Date(),
    ...overrides,
  };
}

class MemoryStore {
  intents = new Map<string, PaymentIntentRecord>();
  events = new Map<string, ProviderEventRecord>();
  hasProviderEvent(provider: string, id: string): boolean {
    return this.events.has(`${provider}:${id}`);
  }
  recordProviderEvent(event: ProviderEventRecord): void {
    this.events.set(`${event.provider}:${event.providerEventId}`, event);
  }
  getIntent(id: string): PaymentIntentRecord | undefined {
    return this.intents.get(id);
  }
  saveIntent(intent: PaymentIntentRecord): void {
    this.intents.set(intent.id, intent);
  }
}

describe('payments (SPEC §6.8, §15.2)', () => {
  it('case 2: duplicate webhook delivery posts exactly one financial effect', () => {
    const store = new MemoryStore();
    const intent = makeIntent();
    store.saveIntent(intent);
    const evt = { provider: 'sandbox', providerEventId: 'evt_1', intentId: 'pi_1', type: 'payment.captured' as const };
    const first = applyProviderEvent(store, evt);
    const second = applyProviderEvent(store, evt);
    const third = applyProviderEvent(store, evt);
    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(third.deduplicated).toBe(true);
    expect(intent.status).toBe('captured');
    expect(store.events.size).toBe(1);
  });

  it('case 3: late/out-of-order events do not corrupt final state', () => {
    const store = new MemoryStore();
    const intent = makeIntent();
    store.saveIntent(intent);
    applyProviderEvent(store, { provider: 'sandbox', providerEventId: 'e1', intentId: 'pi_1', type: 'payment.captured' });
    // A stale "processing" event arrives afterwards: recorded, but no regression.
    const late = applyProviderEvent(store, { provider: 'sandbox', providerEventId: 'e2', intentId: 'pi_1', type: 'payment.processing' });
    expect(late.deduplicated).toBe(false);
    expect(intent.status).toBe('captured');
  });

  it('case 5: refunds are idempotent and capped at refundable balance', () => {
    const intent = makeIntent({ status: 'captured' });
    const refund = requestRefund({
      intent,
      amount: money(40000n, 'TZS'),
      reason: 'customer_cancelled',
      idempotencyKey: 'rf_key_1',
      existingByKey: undefined,
    });
    // Same idempotency key → same refund, no double creation.
    const again = requestRefund({
      intent,
      amount: money(40000n, 'TZS'),
      reason: 'customer_cancelled',
      idempotencyKey: 'rf_key_1',
      existingByKey: refund as RefundRecord,
    });
    expect(again.id).toBe(refund.id);

    expect(() =>
      requestRefund({
        intent,
        amount: money(100001n, 'TZS'),
        reason: 'too much',
        idempotencyKey: 'rf_key_2',
        existingByKey: undefined,
      }),
    ).toThrow(/exceeds refundable balance/);

    transitionRefund(refund, 'processing');
    transitionRefund(refund, 'succeeded');
    applySucceededRefund(intent, refund);
    expect(intent.status).toBe('partially_refunded');
    expect(refundableBalance(intent).minor).toBe(60000n);
    expect(() =>
      requestRefund({ intent, amount: money(60001n, 'TZS'), reason: 'x', idempotencyKey: 'k3', existingByKey: undefined }),
    ).toThrow(/exceeds refundable balance/);
  });

  it('refunds require a captured payment', () => {
    const intent = makeIntent({ status: 'processing' });
    expect(() =>
      requestRefund({ intent, amount: money(1n, 'TZS'), reason: 'x', idempotencyKey: 'k', existingByKey: undefined }),
    ).toThrow(/captured/);
  });
});
