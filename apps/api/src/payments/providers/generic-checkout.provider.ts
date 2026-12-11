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

  private baseUrl(): string {
    return (process.env['PAYMENT_API_BASE_URL'] ?? '').replace(/\/+$/, '');
  }

  private timeoutMs(): number {
    const raw = Number(process.env['PAYMENT_TIMEOUT_MS'] ?? '3000');
    return Number.isFinite(raw) && raw > 0 ? raw : 3000;
  }

  private async postWithSingleRetry(
    path: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
  ): Promise<Record<string, unknown>> {
    const url = `${this.baseUrl()}${path}`;
    const apiKey = process.env['PAYMENT_API_KEY'] ?? '';
    const merchantRef = process.env['PAYMENT_MERCHANT_REF'] ?? '';
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs());
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
            ...(merchantRef ? { 'X-Merchant-Ref': merchantRef } : {}),
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timer);
        const text = await response.text().catch(() => '');
        let parsed: unknown = null;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          parsed = null;
        }
        const body =
          parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {};
        if (!response.ok) {
          throw new Error(
            `Payment provider request failed with HTTP ${response.status}: ${text.slice(0, 200)}`,
          );
        }
        return body;
      } catch (err) {
        clearTimeout(timer);
        // HTTP-status failures are never retried; only network/timeout
        // errors (fetch rejections, aborts) get exactly one retry.
        if (err instanceof Error && /^Payment provider request failed with HTTP /.test(err.message)) {
          throw err;
        }
        lastError = err;
        if (attempt === 1) throw err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Payment provider request failed');
  }

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    this.assertConfigured();
    const publicBase = (process.env['PUBLIC_API_BASE_URL'] ?? '').replace(/\/+$/, '');
    const callbackUrl = publicBase ? `${publicBase}/webhooks/generic_checkout` : '/webhooks/generic_checkout';
    const body = await this.postWithSingleRetry(
      '/charges',
      {
        amountMinor: request.amountMinor.toString(),
        currency: request.currency,
        reference: request.intentId,
        idempotencyKey: request.idempotencyKey,
        callbackUrl,
        ...(request.bookingId ? { bookingId: request.bookingId } : {}),
        ...(request.method ? { method: request.method } : {}),
        ...(request.metadata ? { metadata: request.metadata } : {}),
      },
      request.idempotencyKey,
    );
    const providerReference =
      (typeof body['id'] === 'string' && body['id']) ||
      (typeof body['reference'] === 'string' && body['reference']) ||
      (typeof body['providerReference'] === 'string' && body['providerReference']) ||
      '';
    if (!providerReference) {
      throw new Error('Generic checkout provider returned a malformed response (missing reference)');
    }
    const checkoutUrl =
      (typeof body['checkoutUrl'] === 'string' && body['checkoutUrl']) ||
      (typeof body['redirectUrl'] === 'string' && body['redirectUrl']) ||
      undefined;
    const promptReference =
      (typeof body['promptReference'] === 'string' && body['promptReference']) || undefined;
    const rawStatus = typeof body['status'] === 'string' ? (body['status'] as string).toLowerCase() : '';
    let status: ChargeResult['status'];
    if (rawStatus === 'succeeded' || rawStatus === 'paid' || rawStatus === 'captured' || rawStatus === 'completed' || rawStatus === 'success') {
      status = 'captured';
    } else if (rawStatus === 'failed' || rawStatus === 'error' || rawStatus === 'declined') {
      status = 'failed';
    } else if (rawStatus === 'requires_action' || rawStatus === 'pending_action' || rawStatus === 'redirect') {
      status = 'requires_action';
    } else {
      status = checkoutUrl ? 'requires_action' : 'processing';
    }
    return {
      providerReference,
      status,
      ...(checkoutUrl ? { checkoutUrl } : {}),
      ...(promptReference ? { promptReference } : {}),
    };
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    this.assertConfigured();
    const body = await this.postWithSingleRetry(
      '/refunds',
      {
        paymentReference: request.providerReference ?? request.intentId,
        providerReference: request.providerReference ?? undefined,
        intentId: request.intentId,
        amountMinor: request.amountMinor.toString(),
        currency: request.currency,
        reason: request.reason,
        idempotencyKey: request.idempotencyKey,
      },
      request.idempotencyKey,
    );
    const providerReference =
      (typeof body['id'] === 'string' && body['id']) ||
      (typeof body['reference'] === 'string' && body['reference']) ||
      (typeof body['providerReference'] === 'string' && body['providerReference']) ||
      '';
    if (!providerReference) {
      throw new Error('Generic checkout provider returned a malformed response (missing reference)');
    }
    const rawStatus = typeof body['status'] === 'string' ? (body['status'] as string).toLowerCase() : '';
    const status: RefundResult['status'] =
      rawStatus === 'succeeded' || rawStatus === 'success' || rawStatus === 'completed' || rawStatus === 'refunded'
        ? 'succeeded'
        : rawStatus === 'failed' || rawStatus === 'error' || rawStatus === 'declined'
          ? 'failed'
          : 'processing';
    return { providerReference, status };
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
