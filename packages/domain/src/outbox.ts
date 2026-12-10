/**
 * Transactional outbox (SPEC §7.9, §13.4, §15.2 case 10).
 * Business state + outbox event commit atomically; the worker publishes and
 * marks delivery. Consumers dedupe via inbox/processed records, so a queue
 * restart replays unprocessed events from durable DB state — queue loss can
 * never lose a business fact.
 */

export type OutboxEventStatus = 'pending' | 'delivered' | 'dead_letter';

export interface OutboxEvent<T = unknown> {
  readonly id: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly type: string;
  readonly payload: T;
  readonly occurredAt: Date;
  status: OutboxEventStatus;
  attempts: number;
  readonly maxAttempts: number;
  nextAttemptAt: Date | null;
  lastError: string | null;
}

export function createOutboxEvent<T>(input: {
  aggregateType: string;
  aggregateId: string;
  type: string;
  payload: T;
  maxAttempts?: number;
  now?: Date;
}): OutboxEvent<T> {
  const now = input.now ?? new Date();
  return {
    id: `ob_${now.getTime().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`,
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    type: input.type,
    payload: input.payload,
    occurredAt: now,
    status: 'pending',
    attempts: 0,
    maxAttempts: input.maxAttempts ?? 8,
    nextAttemptAt: now,
    lastError: null,
  };
}

/** Backoff: 5s, 15s, 45s, 2m, 5m … capped at 15 minutes. */
export function nextBackoff(attempt: number, now: Date): Date {
  const delaysMs = [5_000, 15_000, 45_000, 120_000, 300_000, 900_000];
  const delay = delaysMs[Math.min(Math.max(attempt - 1, 0), delaysMs.length - 1)] ?? 900_000;
  return new Date(now.getTime() + delay);
}

/** Mark a delivery attempt outcome. Exhausted attempts → dead_letter for ops review. */
export function recordDeliveryOutcome(
  event: OutboxEvent,
  outcome: 'delivered' | 'failed',
  error?: string,
  now: Date = new Date(),
): OutboxEvent {
  event.attempts += 1;
  if (outcome === 'delivered') {
    event.status = 'delivered';
    event.nextAttemptAt = null;
    event.lastError = null;
  } else {
    event.lastError = error ?? 'delivery_failed';
    if (event.attempts >= event.maxAttempts) {
      event.status = 'dead_letter';
      event.nextAttemptAt = null;
    } else {
      event.status = 'pending';
      event.nextAttemptAt = nextBackoff(event.attempts, now);
    }
  }
  return event;
}

/** Idempotent consumer inbox: first processing wins; replays are no-ops. */
export class Inbox {
  private readonly processed = new Set<string>();

  processOnce(key: string, handler: () => void): boolean {
    if (this.processed.has(key)) return false;
    handler();
    this.processed.add(key);
    return true;
  }

  hasProcessed(key: string): boolean {
    return this.processed.has(key);
  }
}
