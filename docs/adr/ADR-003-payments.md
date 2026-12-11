# ADR-003 — Payment providers and merchant model

- **Status:** Open
- **Owner:** Business + legal + finance operator
- **Date opened:** 2026-12-10
- **SPEC ref:** §6.8 (PAY-001…015), §10.5, §20.3

## Hard boundaries (not open for engineering improvisation)

- No wallet, escrow or stored-value custody of customer funds in v1 (PAY-013).
- Never collect full land/property/vehicle purchase prices for later release.
- Client redirect/success params are never proof of payment (PAY-005).
- Payouts stay disabled until legal + provider + operational clearance per country (PAY-014).

## Interim implementation

- Provider-agnostic domain core: payment intents ≠ attempts ≠ provider events,
  durable webhook inbox with `(provider, provider_event_id)` dedupe, idempotency
  keys, refunds capped by refundable balance, append-only double-entry ledger.
- API exposes a **sandbox adapter only** (deterministic fake provider) so booking
  and reconciliation flows are testable end-to-end without touching real money.

## Decision required

Country/method matrix (e.g. mobile money, cards), merchant of record, fee/refund/
settlement responsibilities, webhook signing scheme, sandbox credentials, and
reconciliation file formats — with written provider + legal approval.

## Update 2026-12-11 — adapter layer implemented (provider onboarding still open)

- `apps/api/src/payments/providers/`: `PaymentProvider` port (charge / refund /
  verifySignature / parseEvent), `SandboxPaymentProvider` (unchanged behavior,
  refuses to activate in production unless `PAYMENT_ALLOW_SANDBOX_IN_PRODUCTION=true`),
  `GenericCheckoutProvider` (inert stub: `isConfigured()` false until
  PAYMENT_API_BASE_URL/API_KEY/MERCHANT_REF/WEBHOOK_SECRET are platform secrets),
  and a registry selecting via `PAYMENT_PROVIDER` env (default `sandbox`).
- Intent creation resolves the active provider FIRST and fails loudly (503)
  when a real provider is selected but unconfigured — never silently falls
  back to sandbox. Charge attempts record `providerReference`; intents carry
  it for reconciliation. `GET /api/v1/payments/providers` reports status.
  `POST /api/v1/webhooks/generic_checkout` verifies + stores before applying,
  same dedupe/ledger pipeline.
- Tested: `apps/api/test/payments-providers.test.ts` (status honesty, loud
  failure on unconfigured provider, sandbox path unaffected after failure).
- **Onboarding checklist when ADR-003 closes:** sign processor agreement →
  set env secrets → implement `generic_checkout.charge/refund` against the
  provider API (per file TODOs) → sandbox-contract tests → reconciliation
  file import → finance runbook sign-off. No schema/core changes needed.
