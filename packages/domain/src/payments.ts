/**
 * Payment core (SPEC §6.8 PAY-002…009, §15.2 cases 2/3/5).
 *
 * - Payment intent ≠ attempt ≠ provider event.
 * - Webhooks are stored first, deduplicated by (provider, providerEventId) —
 *   the same webhook delivered N times posts exactly one financial effect.
 * - Refunds are separate records, capped at the refundable balance.
 * - No wallet/escrow/payout custody exists in v1 (PAY-013/PAY-014): the domain
 *   refuses to model buyer funds held for later release.
 */
import { addMoney, money, type Money } from './money.js';
import {
  assertTransition,
  PAYMENT_INTENT_TRANSITIONS,
  REFUND_TRANSITIONS,
  type PaymentIntentStatus,
  type RefundStatus,
} from './state-machines.js';

export interface PaymentIntentRecord {
  readonly id: string;
  readonly providerAccountId: string;
  readonly bookingId: string | null;
  readonly purpose: 'booking_payment' | 'refund';
  readonly amount: Money;
  readonly refundedMinor: bigint;
  status: PaymentIntentStatus;
  readonly idempotencyKey: string;
  readonly createdAt: Date;
}

export interface ProviderEventRecord {
  readonly provider: string;
  readonly providerEventId: string;
  readonly intentId: string;
  readonly type: string;
  readonly receivedAt: Date;
  /** False when this delivery was a duplicate and had no financial effect. */
  readonly deduplicated: boolean;
}

export interface RefundRecord {
  readonly id: string;
  readonly paymentIntentId: string;
  readonly amount: Money;
  readonly reason: string;
  status: RefundStatus;
  readonly idempotencyKey: string;
}

export function refundableBalance(intent: PaymentIntentRecord): Money {
  return money(intent.amount.minor - intent.refundedMinor, intent.amount.currency);
}

export class RefundExceedsBalanceError extends Error {
  constructor(requested: Money, available: Money) {
    super(`Refund of ${requested.minor} ${requested.currency} exceeds refundable balance ${available.minor}`);
    this.name = 'RefundExceedsBalanceError';
  }
}

/**
 * Idempotent webhook inbox + intent transition (PAY-003/004/006, case 2 & 3).
 * A duplicate delivery returns `deduplicated: true` and changes nothing.
 * Late/out-of-order events that don't fit the state machine are recorded as
 * deduplicated no-ops for reconciliation rather than corrupting state (BKG-010).
 */
export function applyProviderEvent(
  store: {
    hasProviderEvent(provider: string, providerEventId: string): boolean;
    recordProviderEvent(event: ProviderEventRecord): void;
    getIntent(intentId: string): PaymentIntentRecord | undefined;
    saveIntent(intent: PaymentIntentRecord): void;
  },
  event: {
    provider: string;
    providerEventId: string;
    intentId: string;
    type: 'payment.captured' | 'payment.failed' | 'payment.processing' | 'payment.requires_action';
  },
  now: Date = new Date(),
): ProviderEventRecord {
  if (store.hasProviderEvent(event.provider, event.providerEventId)) {
    return Object.freeze({
      provider: event.provider,
      providerEventId: event.providerEventId,
      intentId: event.intentId,
      type: event.type,
      receivedAt: now,
      deduplicated: true,
    });
  }
  const intent = store.getIntent(event.intentId);
  if (!intent) throw new Error(`Unknown payment intent ${event.intentId}`);

  const target: PaymentIntentStatus =
    event.type === 'payment.captured'
      ? 'captured'
      : event.type === 'payment.failed'
        ? 'failed'
        : event.type === 'payment.requires_action'
          ? 'requires_action'
          : 'processing';

  const recorded: ProviderEventRecord = Object.freeze({
    provider: event.provider,
    providerEventId: event.providerEventId,
    intentId: event.intentId,
    type: event.type,
    receivedAt: now,
    deduplicated: false,
  });
  store.recordProviderEvent(recorded);

  // Out-of-order/late events must not corrupt state (BKG-010): only apply when
  // the transition is legal from the current status.
  const legal = PAYMENT_INTENT_TRANSITIONS[intent.status]?.includes(target) ?? false;
  if (legal) {
    assertTransition('payment_intent', PAYMENT_INTENT_TRANSITIONS, intent.status, target);
    intent.status = target;
    store.saveIntent(intent);
  }
  return recorded;
}

/**
 * Create a refund against a captured intent (PAY-007, case 5).
 * Repeated refund requests with the same idempotency key return the existing
 * refund; totals can never exceed the refundable balance.
 */
export function requestRefund(input: {
  intent: PaymentIntentRecord;
  amount: Money;
  reason: string;
  idempotencyKey: string;
  existingByKey: RefundRecord | undefined;
}): RefundRecord {
  if (input.existingByKey) return input.existingByKey;
  if (input.intent.status !== 'captured' && input.intent.status !== 'partially_refunded') {
    throw new Error(`Refunds require a captured payment (intent status: ${input.intent.status})`);
  }
  if (input.amount.currency !== input.intent.amount.currency) {
    throw new Error('Refund currency must match the payment intent currency');
  }
  if (input.amount.minor <= 0n) throw new Error('Refund amount must be positive');
  const available = refundableBalance(input.intent);
  if (input.amount.minor > available.minor) {
    throw new RefundExceedsBalanceError(input.amount, available);
  }
  // Not frozen: `status` advances through REFUND_TRANSITIONS; identity fields never change.
  return {
    id: `rf_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`,
    paymentIntentId: input.intent.id,
    amount: input.amount,
    reason: input.reason,
    status: 'requested',
    idempotencyKey: input.idempotencyKey,
  };
}

export function transitionRefund(refund: RefundRecord, to: RefundStatus): RefundRecord {
  assertTransition('refund', REFUND_TRANSITIONS, refund.status, to);
  refund.status = to;
  return refund;
}

/** Apply a succeeded refund to the intent, moving it to partially_refunded/refunded. */
export function applySucceededRefund(intent: PaymentIntentRecord, refund: RefundRecord): void {
  if (refund.status !== 'succeeded') {
    throw new Error('Only succeeded refunds affect the refundable balance');
  }
  const updated: PaymentIntentRecord = Object.freeze({
    ...intent,
    refundedMinor: intent.refundedMinor + refund.amount.minor,
  });
  const target: PaymentIntentStatus =
    updated.refundedMinor >= intent.amount.minor ? 'refunded' : 'partially_refunded';
  assertTransition('payment_intent', PAYMENT_INTENT_TRANSITIONS, intent.status, target);
  intent.status = target;
  // refundedMinor is readonly on the record type; persist via the frozen copy
  // returned by the store pattern. Callers holding `intent` must re-read.
  (intent as { refundedMinor: bigint }).refundedMinor = updated.refundedMinor;
}

/** Escrow/wallet/payout custody is out of scope for v1 (PAY-013, PAY-014). */
export function assertNoCustodyModel(): never {
  throw new Error(
    'SpaceCadet v1 must not hold customer funds in a wallet/escrow or pay out sellers awaiting clearance (ADR-003)',
  );
}

export function sumMoney(values: readonly Money[], currency: Money['currency']): Money {
  return values.reduce<Money>((acc, v) => addMoney(acc, v), money(0n, currency));
}
