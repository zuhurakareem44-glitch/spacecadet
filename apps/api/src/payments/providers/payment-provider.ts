/**
 * Payment provider port (SPEC §6.8 PAY-001, ADR-003).
 *
 * The financial core (intents, webhook inbox, ledger, refunds) is
 * provider-agnostic; concrete processors plug in behind this interface.
 * Adapters MUST implement verifySignature over the RAW webhook body —
 * client redirects are never evidence (PAY-005).
 */
import type { CurrencyCode } from '@spacecadet/domain';

export interface ChargeRequest {
  intentId: string;
  bookingId: string | null;
  amountMinor: bigint;
  currency: CurrencyCode;
  idempotencyKey: string;
  /** e.g. mobile_money | card — provider-specific method selection. */
  method?: string;
  metadata?: Record<string, unknown>;
}

export interface ChargeResult {
  providerReference: string;
  status: 'processing' | 'requires_action' | 'captured' | 'failed';
  /** Redirect/checkout URL when the provider requires a hosted page. */
  checkoutUrl?: string;
  /** USSD push prompt id for mobile-money flows. */
  promptReference?: string;
}

export interface RefundRequest {
  intentId: string;
  providerReference: string | null;
  amountMinor: bigint;
  currency: CurrencyCode;
  reason: string;
  idempotencyKey: string;
}

export interface RefundResult {
  providerReference: string;
  status: 'processing' | 'succeeded' | 'failed';
}

export interface NormalizedProviderEvent {
  /** Provider's own event id (dedupe key with provider account). */
  providerEventId: string;
  type: 'payment.captured' | 'payment.failed' | 'payment.processing' | 'payment.requires_action' | 'refund.succeeded' | 'refund.failed' | string;
  paymentIntentId?: string;
  providerReference?: string;
  amountMinor?: bigint;
  currency?: CurrencyCode;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  /** Stable machine name stored on provider_accounts.provider. */
  readonly name: string;
  readonly displayName: string;
  /** True when credentials/config are present and provider is selectable. */
  isConfigured(): boolean;
  /** Human-readable missing-config list for ops errors (never secrets). */
  missingConfig(): string[];
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(request: RefundRequest): Promise<RefundResult>;
  /** Verify the webhook signature against the exact raw body bytes. */
  verifySignature(rawBody: string, signatureHeader: string | undefined): boolean;
  /** Parse + normalize a verified provider payload. */
  parseEvent(payload: Record<string, unknown>): NormalizedProviderEvent;
}

/** Thrown when a real provider is selected but not onboarded (ADR-003 open). */
export class ProviderNotConfiguredError extends Error {
  readonly code = 'PROVIDER_NOT_CONFIGURED';
  constructor(readonly provider: string, readonly missing: string[]) {
    super(
      `Payment provider "${provider}" is not configured (missing: ${missing.join(', ')}). ` +
      'Onboarding requires provider + legal approval per ADR-003; the sandbox adapter remains available for testing.',
    );
    this.name = 'ProviderNotConfiguredError';
  }
}

export class ProviderSignatureError extends Error {
  readonly code = 'INVALID_WEBHOOK_SIGNATURE';
  constructor(provider: string) {
    super(`Invalid webhook signature for provider "${provider}"`);
    this.name = 'ProviderSignatureError';
  }
}
