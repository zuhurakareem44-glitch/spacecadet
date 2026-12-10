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
