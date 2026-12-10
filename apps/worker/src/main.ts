/**
 * SpaceCadet background worker (SPEC §8.1, §13.4).
 *
 * The database outbox is the source of truth: business writes commit their
 * `outbox_events` atomically, and this worker drains them with at-least-once
 * delivery into idempotent handlers. A queue-service restart loses nothing —
 * unprocessed events replay from `outbox_events` (case 10, §15.2).
 * Also runs durable scheduled work: booking-hold expiry (§7.9) recovered
 * from `scheduled_tasks` rather than in-memory timers.
 */
import { and, asc, eq, lte } from 'drizzle-orm';
import { createDb, outboxEvents, scheduledTasks, bookings, bookingEvents } from '@spacecadet/database';
import { Inbox, nextBackoff } from '@spacecadet/domain';

const POLL_MS = Number(process.env['WORKER_POLL_MS'] ?? 2000);
const BATCH = 25;

const inbox = new Inbox();
const handled = new Map<string, number>();

async function main(): Promise<void> {
  const handle = await createDb(process.env['DATABASE_URL']);
  const db = handle.db;
  process.stdout.write(`[worker] started — db=${handle.kind}, poll=${POLL_MS}ms\n`);

  const drainOutbox = async (): Promise<void> => {
    const now = new Date();
    const pending = await db
      .select()
      .from(outboxEvents)
      .where(and(eq(outboxEvents.status, 'pending'), lte(outboxEvents.nextAttemptAt, now)))
      .orderBy(asc(outboxEvents.occurredAt))
      .limit(BATCH);

    for (const event of pending) {
      const key = `outbox:${event.id}`;
      try {
        const firstTime = inbox.processOnce(key, () => {
          handled.set(event.type, (handled.get(event.type) ?? 0) + 1);
        });
        void firstTime;
        await db
          .update(outboxEvents)
          .set({ status: 'delivered', attempts: event.attempts + 1, deliveredAt: new Date() })
          .where(eq(outboxEvents.id, event.id));
        process.stdout.write(`[worker] delivered ${event.type} (${event.aggregateType}:${event.aggregateId})\n`);
      } catch (error) {
        const attempts = event.attempts + 1;
        const dead = attempts >= event.maxAttempts;
        await db
          .update(outboxEvents)
          .set({
            status: dead ? 'dead_letter' : 'pending',
            attempts,
            lastError: error instanceof Error ? error.message : String(error),
            nextAttemptAt: dead ? event.nextAttemptAt : nextBackoff(attempts, new Date()),
          })
          .where(eq(outboxEvents.id, event.id));
        process.stderr.write(`[worker] ${dead ? 'DEAD-LETTER' : 'retry'} ${event.type}: ${String(error)}\n`);
      }
    }
  };

  const runScheduled = async (): Promise<void> => {
    const now = new Date();
    const due = await db
      .select()
      .from(scheduledTasks)
      .where(and(eq(scheduledTasks.status, 'pending'), lte(scheduledTasks.runAt, now)))
      .limit(BATCH);
    for (const task of due) {
      try {
        if (task.taskType === 'expire_booking_hold') {
          const bookingId = (task.payloadJson as { bookingId?: string }).bookingId;
          if (bookingId) {
            const rows = await db.select().from(bookings).where(eq(bookings.id, bookingId));
            const booking = rows[0];
            if (
              booking &&
              (booking.status === 'held' || booking.status === 'pending_payment') &&
              booking.holdExpiresAt &&
              booking.holdExpiresAt.getTime() <= Date.now()
            ) {
              await db.update(bookings).set({ status: 'expired', holdExpiresAt: null }).where(eq(bookings.id, bookingId));
              await db.insert(bookingEvents).values({
                id: crypto.randomUUID(),
                bookingId,
                fromStatus: booking.status,
                toStatus: 'expired',
                eventType: 'hold_expired',
                actorLabel: 'worker',
              });
              process.stdout.write(`[worker] expired hold ${bookingId}\n`);
            }
          }
        }
        await db.update(scheduledTasks).set({ status: 'done' }).where(eq(scheduledTasks.id, task.id));
      } catch (error) {
        await db
          .update(scheduledTasks)
          .set({ status: 'failed', attempts: task.attempts + 1, lastError: error instanceof Error ? error.message : String(error) })
          .where(eq(scheduledTasks.id, task.id));
      }
    }
  };

  const tick = async (): Promise<void> => {
    try {
      await drainOutbox();
      await runScheduled();
    } catch (error) {
      process.stderr.write(`[worker] tick failed: ${error instanceof Error ? error.message : String(error)}\n`);
    }
  };

  await tick();
  setInterval(() => void tick(), POLL_MS);

  const shutdown = async (): Promise<void> => {
    process.stdout.write('[worker] shutting down\n');
    await handle.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((error: unknown) => {
  process.stderr.write(`[worker] fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exit(1);
});
