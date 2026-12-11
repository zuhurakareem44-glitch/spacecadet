/**
 * Sandbox payment adapter (dev/staging only).
 *
 * Deterministic fake processor so booking + reconciliation flows are fully
 * testable end-to-end without touching real money. Signature scheme:
 * HMAC-SHA256 over the raw JSON body with PAYMENT_SANDBOX_SECRET.
 * The endpoint refuses to activate in production unless explicitly opted in
 * via PAYMENT_ALLOW_SANDBOX_IN_PRODUCTION=true (staging previews).
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  ChargeRequest,
  ChargeResult,
  NormalizedProviderEvent,
  PaymentProvider,
  RefundRequest,
  RefundResult,
} from './payment-provider.js';

const DEFAULT_SECRET = 'spacecadet-sandbox-webhook-secret';

export class SandboxPaymentProvider implements PaymentProvider {
  readonly name = 'sandbox';
  readonly displayName = 'SpaceCadet Sandbox (test processor)';

  secret(): string {
    return process.env['PAYMENT_SANDBOX_SECRET'] ?? DEFAULT_SECRET;
  }

  isConfigured(): boolean {
    if (process.env['NODE_ENV'] === 'production' && process.env['PAYMENT_ALLOW_SANDBOX_IN_PRODUCTION'] !== 'true') {
      return false;
    }
    return true;
  }

  missingConfig(): string[] {
    return this.isConfigured() ? [] : ['PAYMENT_ALLOW_SANDBOX_IN_PRODUCTION (sandbox is disabled in production by default)'];
  }

  async charge(_request: ChargeRequest): Promise<ChargeResult> {
    return {
      providerReference: `sbx_${randomUUID()}`,
      status: 'processing',
    };
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    return {
      providerReference: `sbxr_${randomUUID()}`,
      status: request.amountMinor > 0n ? 'processing' : 'failed',
    };
  }

  verifySignature(rawBody: string, signatureHeader: string | undefined): boolean {
    if (!signatureHeader) return false;
    const expected = createHmac('sha256', this.secret()).update(rawBody).digest('hex');
    const a = Buffer.from(signatureHeader);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Test helper: sign a sandbox webhook payload exactly as a fake provider would. */
  signForTest(rawBody: string): string {
    return createHmac('sha256', this.secret()).update(rawBody).digest('hex');
  }

  parseEvent(payload: Record<string, unknown>): NormalizedProviderEvent {
    const id = typeof payload['id'] === 'string' ? (payload['id'] as string) : '';
    const type = typeof payload['type'] === 'string' ? (payload['type'] as string) : 'unknown';
    return {
      providerEventId: id,
      type,
      paymentIntentId: typeof payload['paymentIntentId'] === 'string' ? (payload['paymentIntentId'] as string) : undefined,
      providerReference: typeof payload['providerReference'] === 'string' ? (payload['providerReference'] as string) : undefined,
      raw: payload,
    };
  }
}
