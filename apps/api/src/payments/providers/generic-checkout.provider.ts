/**
 * Generic real-provider stub (ADR-003 pending).
 *
 * This is the onboarding shape for a licensed Tanzanian payment processor
 * (mobile-money and/or card aggregator). It is deliberately inert:
 * - isConfigured() is false until ALL credential env vars are present;
 * - charge()/refund() throw ProviderNotConfiguredError otherwise;
 * - signature verification uses HMAC-SHA256 over the raw body with
 *   PAYMENT_WEBHOOK_SECRET — most processors support an equivalent scheme;
 *   adapt verifySignature/parseEvent to the chosen provider's docs and add
 *   provider-specific signing (some use timestamp+body concatenation).
 *
 * To go live (after ADR-003 approval + legal review):
 *  1. Set PAYMENT_PROVIDER=generic_checkout and the PAYMENT_* env vars below
 *     as platform secrets (never in git).
 *  2. Implement charge() against the provider API (create transaction,
 *     return checkoutUrl/promptReference) with timeouts + idempotency keys.
 *  3. Map provider event types in parseEvent; keep our dedupe + ledger core.
 *  4. Run sandbox-contract tests against the provider's sandbox endpoints.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  ProviderNotConfiguredError,
  type ChargeRequest,
  type ChargeResult,
  type NormalizedProviderEvent,
  type PaymentProvider,
  type RefundRequest,
  type RefundResult,
} from './payment-provider.js';

const REQUIRED_ENV = [
  'PAYMENT_API_BASE_URL',
  'PAYMENT_API_KEY',
  'PAYMENT_MERCHANT_REF',
  'PAYMENT_WEBHOOK_SECRET',
] as const;

export class GenericCheckoutProvider implements PaymentProvider {
  readonly name = 'generic_checkout';
  readonly displayName = 'Licensed payment processor (pending ADR-003 onboarding)';

  missingConfig(): string[] {
    return REQUIRED_ENV.filter((k) => !process.env[k]);
  }

  isConfigured(): boolean {
    return this.missingConfig().length === 0;
  }

  private assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(this.name, this.missingConfig());
    }
  }

  async charge(_request: ChargeRequest): Promise<ChargeResult> {
    this.assertConfigured();
    // TODO(ADR-003): POST to PAYMENT_API_BASE_URL with PAYMENT_API_KEY,
    // Idempotency-Key header, amount in minor units, callback URL pointing
    // at POST /api/v1/webhooks/generic_checkout. Return checkoutUrl or
    // promptReference per provider response. Bounded timeout (3s) + 1 retry
    // on network errors only — never retry a charge blindly.
    throw new Error('GenericCheckoutProvider.charge is not implemented until ADR-003 provider selection');
  }

  async refund(_request: RefundRequest): Promise<RefundResult> {
    this.assertConfigured();
    throw new Error('GenericCheckoutProvider.refund is not implemented until ADR-003 provider selection');
  }

  verifySignature(rawBody: string, signatureHeader: string | undefined): boolean {
    const secret = process.env['PAYMENT_WEBHOOK_SECRET'];
    if (!secret || !signatureHeader) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(signatureHeader);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  parseEvent(payload: Record<string, unknown>): NormalizedProviderEvent {
    // Generic shape: { id, type, paymentIntentId?, providerReference?, amount?, currency? }
    // Map the chosen provider's event names to our normalized types here.
    const type = typeof payload['type'] === 'string' ? (payload['type'] as string) : 'unknown';
    const normalized =
      type === 'payment.captured' || type === 'charge.succeeded' || type === 'transaction.success'
        ? 'payment.captured'
        : type === 'payment.failed' || type === 'charge.failed'
          ? 'payment.failed'
          : type === 'payment.processing'
            ? 'payment.processing'
            : type === 'refund.succeeded'
              ? 'refund.succeeded'
              : type;
    return {
      providerEventId: typeof payload['id'] === 'string' ? (payload['id'] as string) : '',
      type: normalized,
      paymentIntentId: typeof payload['paymentIntentId'] === 'string' ? (payload['paymentIntentId'] as string) : undefined,
      providerReference: typeof payload['providerReference'] === 'string' ? (payload['providerReference'] as string) : undefined,
      raw: payload,
    };
  }
}
