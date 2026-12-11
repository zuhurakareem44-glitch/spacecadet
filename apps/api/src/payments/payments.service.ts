/**
 * Payments (SPEC §6.8 PAY-001…015, financial boundary).
 *
 * - Intents ≠ attempts ≠ provider events (PAY-002).
 * - Webhooks land in the durable inbox FIRST, signature-checked, then
 *   processed idempotently: (provider_account, provider_event_id) unique —
 *   duplicate deliveries post exactly one financial effect (case 2).
 * - Captures post a BALANCED double-entry journal (PAY-009). Refunds post
 *   reversal-style entries and are capped by the refundable balance (case 5).
 * - Sandbox adapter only until ADR-003 provider/legal approval. No wallet,
 *   escrow or payout custody exists in v1 (PAY-013/014).
 */
import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  bookings,
  feeRules,
  journalEntries,
  journalLines,
  ledgerAccounts,
  paymentAttempts,
  paymentIntents,
  providerAccounts,
  providerEvents,
  refunds,
} from '@spacecadet/database';
import {
  assertTransition,
  PAYMENT_INTENT_TRANSITIONS,
  postJournalEntry,
  percentOf,
  REFUND_TRANSITIONS,
  reverseJournalEntry,
  type RefundStatus,
} from '@spacecadet/domain';
import { DB_HANDLE } from '../database/database.module.js';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';
import { getActiveProvider, PROVIDERS, sandboxProvider } from './providers/registry.js';
import { ProviderNotConfiguredError } from './providers/payment-provider.js';

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  sandboxSecret(): string {
    return sandboxProvider().secret();
  }

  /** Verify a sandbox webhook signature via the sandbox adapter (kept for
   *  the existing /webhooks/sandbox route + tests). */
  verifySignature(rawBody: string, signature: string | undefined): boolean {
    return sandboxProvider().verifySignature(rawBody, signature);
  }

  signForTest(rawBody: string): string {
    return sandboxProvider().signForTest(rawBody);
  }

  /** Resolve (or create) the provider_accounts row for a provider name. */
  async ensureProviderAccount(providerName: string): Promise<string> {
    const existing = await this.db
      .select()
      .from(providerAccounts)
      .where(eq(providerAccounts.provider, providerName));
    if (existing[0]) return existing[0].id;
    const meta = PROVIDERS[providerName];
    const id = randomUUID();
    await this.db.insert(providerAccounts).values({
      id,
      countryCode: 'TZ',
      provider: providerName,
      merchantRef: process.env['PAYMENT_MERCHANT_REF'] ?? `${providerName}-merchant`,
      methodsJson: providerName === 'sandbox' ? ['mobile_money', 'card'] : ['mobile_money', 'card'],
      isEnabled: meta?.isConfigured() ?? false,
    });
    return id;
  }

  /** @deprecated Use ensureProviderAccount(providerName). Kept for existing callers/tests. */
  async ensureSandboxProviderAccount(): Promise<string> {
    const existing = await this.db
      .select()
      .from(providerAccounts)
      .where(eq(providerAccounts.provider, 'sandbox'));
    if (existing[0]) return existing[0].id;
    const id = randomUUID();
    await this.db.insert(providerAccounts).values({
      id,
      countryCode: 'TZ',
      provider: 'sandbox',
      merchantRef: 'sandbox-merchant',
      methodsJson: ['mobile_money', 'card'],
      isEnabled: true,
    });
    return id;
  }

  async createPaymentIntent(
    principal: Principal,
    input: { bookingId: string; idempotencyKey: string },
  ) {
    const bookingRows = await this.db.select().from(bookings).where(eq(bookings.id, input.bookingId));
    const booking = bookingRows[0];
    if (!booking) throw errors.notFound('Booking');
    const existing = await this.db
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.idempotencyKey, input.idempotencyKey));
    if (existing[0]) return this.serializeIntent(existing[0]);

    // Resolve the active provider FIRST — a misconfigured real provider must
    // fail the checkout loudly (503), never silently fall back to sandbox
    // with real money expectations (ADR-003).
    let provider;
    try {
      provider = getActiveProvider();
    } catch (error) {
      if (error instanceof ProviderNotConfiguredError) {
        throw errors.unavailable(error.message);
      }
      throw error;
    }
    const providerAccountId = await this.ensureProviderAccount(provider.name);
    const id = randomUUID();
    await this.db.insert(paymentIntents).values({
      id,
      providerAccountId,
      bookingId: booking.id,
      purpose: 'booking_payment',
      amountMinor: booking.totalMinor,
      currency: booking.currency,
      refundedMinor: 0n,
      // Adapter submits immediately; confirmation still requires the
      // verified webhook (PAY-005) — status stays 'processing' until then.
      status: 'processing',
      idempotencyKey: input.idempotencyKey,
    });
    let chargeResult;
    try {
      chargeResult = await provider.charge({
        intentId: id,
        bookingId: booking.id,
        amountMinor: booking.totalMinor,
        currency: booking.currency as never,
        idempotencyKey: input.idempotencyKey,
      });
    } catch (error) {
      await this.db.update(paymentIntents).set({ status: 'failed' }).where(eq(paymentIntents.id, id));
      await this.db.insert(paymentAttempts).values({
        id: randomUUID(),
        paymentIntentId: id,
        status: 'failed',
        requestJson: { adapter: provider.name, bookingId: booking.id },
        responseJson: { error: error instanceof Error ? error.message : String(error) },
      });
      throw errors.unavailable('Payment provider could not start the checkout. No charge was made — please retry.');
    }
    await this.db
      .update(paymentIntents)
      .set({ providerReference: chargeResult.providerReference })
      .where(eq(paymentIntents.id, id));
    await this.db.insert(paymentAttempts).values({
      id: randomUUID(),
      paymentIntentId: id,
      status: 'sent_to_provider',
      providerReference: chargeResult.providerReference,
      requestJson: { adapter: provider.name, bookingId: booking.id },
      responseJson: {
        status: chargeResult.status,
        ...(chargeResult.checkoutUrl ? { checkoutUrl: chargeResult.checkoutUrl } : {}),
        ...(chargeResult.promptReference ? { promptReference: chargeResult.promptReference } : {}),
      },
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'payment.intent_created',
      resourceKind: 'payment_intent',
      resourceId: id,
      after: { amountMinor: booking.totalMinor.toString(), currency: booking.currency },
    });
    const row = await this.getIntentRow(id);
    return this.serializeIntent(row);
  }

  async getPaymentIntent(intentId: string) {
    return this.serializeIntent(await this.getIntentRow(intentId));
  }

  /**
   * Webhook ingress: store first (durable inbox), dedupe, then apply.
   * Returns { deduplicated } so ops can monitor duplicate deliveries.
   * Client redirect params are NEVER accepted as payment evidence (PAY-005) —
   * this endpoint only trusts signature-verified provider events.
   */
  async handleWebhook(input: {
    providerAccountId: string;
    providerEventId: string;
    eventType: string;
    payload: Record<string, unknown>;
    signatureValid: boolean;
  }): Promise<{ deduplicated: boolean; intentStatus?: string }> {
    if (!input.signatureValid) {
      throw errors.forbidden('Invalid webhook signature');
    }
    const duplicate = await this.db
      .select()
      .from(providerEvents)
      .where(
        and(
          eq(providerEvents.providerAccountId, input.providerAccountId),
          eq(providerEvents.providerEventId, input.providerEventId),
        ),
      );
    if (duplicate.length > 0) {
      return { deduplicated: true };
    }
    const eventId = randomUUID();
    await this.db.insert(providerEvents).values({
      id: eventId,
      providerAccountId: input.providerAccountId,
      providerEventId: input.providerEventId,
      eventType: input.eventType,
      rawPayloadJson: input.payload,
      signatureValid: true,
      status: 'received',
    });

    const intentId = typeof input.payload['paymentIntentId'] === 'string'
      ? (input.payload['paymentIntentId'] as string)
      : undefined;
    if (!intentId) {
      await this.db
        .update(providerEvents)
        .set({ status: 'failed_processing', processingError: 'missing paymentIntentId' })
        .where(eq(providerEvents.id, eventId));
      return { deduplicated: false };
    }
    const intent = await this.getIntentRow(intentId).catch(() => null);
    if (!intent) {
      await this.db
        .update(providerEvents)
        .set({ status: 'failed_processing', processingError: 'unknown intent' })
        .where(eq(providerEvents.id, eventId));
      return { deduplicated: false };
    }

    const target =
      input.eventType === 'payment.captured'
        ? 'captured'
        : input.eventType === 'payment.failed'
          ? 'failed'
          : input.eventType === 'payment.processing'
            ? 'processing'
            : input.eventType === 'payment.requires_action'
              ? 'requires_action'
              : null;
    if (!target) {
      await this.db.update(providerEvents).set({ status: 'processed' }).where(eq(providerEvents.id, eventId));
      return { deduplicated: false, intentStatus: intent.status };
    }

    const legal = PAYMENT_INTENT_TRANSITIONS[intent.status]?.includes(target as never) ?? false;
    if (!legal) {
      // Late/out-of-order (BKG-010): record for reconciliation, change nothing.
      await this.db.update(providerEvents).set({ status: 'processed' }).where(eq(providerEvents.id, eventId));
      return { deduplicated: false, intentStatus: intent.status };
    }

    await this.db.update(paymentIntents).set({ status: target }).where(eq(paymentIntents.id, intent.id));
    await this.db
      .update(paymentAttempts)
      .set({ status: target === 'captured' ? 'succeeded' : target === 'failed' ? 'failed' : 'pending' })
      .where(eq(paymentAttempts.paymentIntentId, intent.id));

    if (target === 'captured') {
      await this.postCaptureJournal(intent);
      // Confirm the booking server-side from the verified event (never client).
      if (intent.bookingId) {
        const bookingRows = await this.db.select().from(bookings).where(eq(bookings.id, intent.bookingId));
        const booking = bookingRows[0];
        if (booking && (booking.status === 'held' || booking.status === 'pending_payment')) {
          await this.db
            .update(bookings)
            .set({ status: 'confirmed', holdExpiresAt: null })
            .where(eq(bookings.id, booking.id));
        }
      }
    }
    await this.db
      .update(providerEvents)
      .set({ status: 'processed', processedAt: new Date() })
      .where(eq(providerEvents.id, eventId));
    return { deduplicated: false, intentStatus: target };
  }

  private async postCaptureJournal(intent: typeof paymentIntents.$inferSelect): Promise<void> {
    const currency = intent.currency.toLowerCase();
    const clearing = await this.ledgerAccountId(`provider_clearing_${currency}`);
    const revenue = await this.ledgerAccountId(`booking_revenue_${currency}`);
    const payable = await this.ledgerAccountId(`seller_payable_${currency}`);
    const feeAccount = await this.ledgerAccountId(`platform_fee_revenue_${currency}`);

    // Fee rule (ADR-004 default: 0 bps) — split is explicit, never folded in.
    const feeRows = await this.db.select().from(feeRules).where(eq(feeRules.countryCode, 'TZ'));
    const feeBps = feeRows[0]?.platformFeeBps ?? 0;
    const fee = percentOf({ minor: intent.amountMinor, currency: intent.currency as never }, feeBps);
    const sellerShare = intent.amountMinor - fee.minor;

    const entry = postJournalEntry({
      memo: `Payment captured for intent ${intent.id}`,
      sourceType: 'payment_captured',
      sourceId: intent.id,
      lines: [
        { account: 'clearing', side: 'debit', amount: { minor: intent.amountMinor, currency: intent.currency as never } },
        { account: 'revenue', side: 'credit', amount: { minor: sellerShare, currency: intent.currency as never } },
        ...(fee.minor > 0n
          ? [{ account: 'fee', side: 'credit' as const, amount: { minor: fee.minor, currency: intent.currency as never } }]
          : []),
      ],
    });
    const entryId = randomUUID();
    await this.db.insert(journalEntries).values({
      id: entryId,
      entryDate: entry.entryDate,
      memo: entry.memo,
      sourceType: 'payment_captured',
      sourceId: intent.id,
    });
    const accountIds: Record<string, string> = {
      clearing: clearing ?? '',
      revenue: revenue ?? '',
      fee: feeAccount ?? '',
    };
    void payable;
    for (const line of entry.lines) {
      await this.db.insert(journalLines).values({
        id: randomUUID(),
        journalEntryId: entryId,
        ledgerAccountId: accountIds[line.account] ?? '',
        side: line.side,
        amountMinor: line.amount.minor,
        currency: line.amount.currency,
      });
    }
  }

  async requestRefund(
    principal: Principal,
    input: { paymentIntentId: string; amountMinor: string; reason: string; idempotencyKey: string },
  ) {
    const intent = await this.getIntentRow(input.paymentIntentId);
    if (intent.status !== 'captured' && intent.status !== 'partially_refunded') {
      throw errors.conflict('NOT_CAPTURED', 'Refunds require a captured payment');
    }
    const existing = await this.db
      .select()
      .from(refunds)
      .where(eq(refunds.idempotencyKey, input.idempotencyKey));
    if (existing[0]) return this.serializeRefund(existing[0]);
    const amount = BigInt(input.amountMinor);
    const available = intent.amountMinor - intent.refundedMinor;
    if (amount <= 0n) throw errors.validation('Refund amount must be positive');
    if (amount > available) {
      throw errors.conflict(
        'REFUND_EXCEEDS_BALANCE',
        `Refund ${amount} exceeds refundable balance ${available}`,
      );
    }
    const id = randomUUID();
    await this.db.insert(refunds).values({
      id,
      paymentIntentId: intent.id,
      amountMinor: amount,
      currency: intent.currency,
      reason: input.reason,
      status: 'requested',
      idempotencyKey: input.idempotencyKey,
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'payment.refund_requested',
      resourceKind: 'refund',
      resourceId: id,
      after: { amountMinor: amount.toString(), currency: intent.currency },
    });
    const row = (await this.db.select().from(refunds).where(eq(refunds.id, id)))[0];
    return this.serializeRefund(row!);
  }

  async transitionRefund(principal: Principal, refundId: string, to: RefundStatus) {
    const rows = await this.db.select().from(refunds).where(eq(refunds.id, refundId));
    const refund = rows[0];
    if (!refund) throw errors.notFound('Refund');
    assertTransition('refund', REFUND_TRANSITIONS, refund.status, to);
    await this.db.update(refunds).set({ status: to, updatedAt: new Date() }).where(eq(refunds.id, refundId));
    if (to === 'succeeded') {
      const intent = await this.getIntentRow(refund.paymentIntentId);
      const newRefunded = intent.refundedMinor + refund.amountMinor;
      const nextStatus = newRefunded >= intent.amountMinor ? 'refunded' : 'partially_refunded';
      await this.db
        .update(paymentIntents)
        .set({ refundedMinor: newRefunded, status: nextStatus })
        .where(eq(paymentIntents.id, intent.id));
      await this.postRefundJournal(intent, refund);
    }
    void this.audit.record({
      actorUserId: principal.userId,
      action: `payment.refund_${to}`,
      resourceKind: 'refund',
      resourceId: refundId,
    });
    const row = (await this.db.select().from(refunds).where(eq(refunds.id, refundId)))[0];
    return this.serializeRefund(row!);
  }

  private async postRefundJournal(
    intent: typeof paymentIntents.$inferSelect,
    refund: typeof refunds.$inferSelect,
  ): Promise<void> {
    const currency = intent.currency.toLowerCase();
    const clearing = await this.ledgerAccountId(`provider_clearing_${currency}`);
    const revenue = await this.ledgerAccountId(`booking_revenue_${currency}`);
    const entry = postJournalEntry({
      memo: `Refund succeeded for intent ${intent.id}`,
      sourceType: 'refund_succeeded',
      sourceId: refund.id,
      lines: [
        { account: 'revenue', side: 'debit', amount: { minor: refund.amountMinor, currency: intent.currency as never } },
        { account: 'clearing', side: 'credit', amount: { minor: refund.amountMinor, currency: intent.currency as never } },
      ],
    });
    void reverseJournalEntry;
    const entryId = randomUUID();
    await this.db.insert(journalEntries).values({
      id: entryId,
      entryDate: entry.entryDate,
      memo: entry.memo,
      sourceType: 'refund_succeeded',
      sourceId: refund.id,
    });
    const ids: Record<string, string> = { clearing: clearing ?? '', revenue: revenue ?? '' };
    for (const line of entry.lines) {
      await this.db.insert(journalLines).values({
        id: randomUUID(),
        journalEntryId: entryId,
        ledgerAccountId: ids[line.account] ?? '',
        side: line.side,
        amountMinor: line.amount.minor,
        currency: line.amount.currency,
      });
    }
  }

  async listJournalEntries(limit = 50) {
    const entries = await this.db.select().from(journalEntries).orderBy(desc(journalEntries.createdAt)).limit(limit);
    const detailed = [];
    for (const entry of entries) {
      const lines = await this.db.select().from(journalLines).where(eq(journalLines.journalEntryId, entry.id));
      detailed.push({
        ...entry,
        lines: lines.map((l) => ({ side: l.side, amountMinor: l.amountMinor.toString(), currency: l.currency })),
      });
    }
    return detailed;
  }

  private async ledgerAccountId(code: string): Promise<string | null> {
    const rows = await this.db.select().from(ledgerAccounts).where(eq(ledgerAccounts.code, code));
    return rows[0]?.id ?? null;
  }

  private async getIntentRow(intentId: string) {
    const rows = await this.db.select().from(paymentIntents).where(eq(paymentIntents.id, intentId));
    const row = rows[0];
    if (!row) throw errors.notFound('Payment intent');
    return row;
  }

  private serializeIntent(row: typeof paymentIntents.$inferSelect) {
    return {
      id: row.id,
      bookingId: row.bookingId,
      purpose: row.purpose,
      amountMinor: row.amountMinor.toString(),
      currency: row.currency,
      refundedMinor: row.refundedMinor.toString(),
      refundableMinor: (row.amountMinor - row.refundedMinor).toString(),
      status: row.status,
      providerReference: row.providerReference ?? null,
      idempotencyKey: row.idempotencyKey,
    };
  }

  private serializeRefund(row: typeof refunds.$inferSelect) {
    return {
      id: row.id,
      paymentIntentId: row.paymentIntentId,
      amountMinor: row.amountMinor.toString(),
      currency: row.currency,
      reason: row.reason,
      status: row.status,
      idempotencyKey: row.idempotencyKey,
    };
  }
}
