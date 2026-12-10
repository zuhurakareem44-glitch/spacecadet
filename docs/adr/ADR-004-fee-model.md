# ADR-004 — Commission and subscription model

- **Status:** Open
- **Owner:** Business
- **Date opened:** 2026-12-10
- **SPEC ref:** §6.8 (PAY-008), §26 Q4

## Context

Whether SpaceCadet charges listing fees, subscriptions, booking commissions,
success fees, or a combination — and what is included in the pilot — is a business
decision (SPEC §26). It determines fee rules, invoicing and ledger treatment.

## Interim implementation

- Versioned `fee_rules` table exists in the schema; a single explicit rule row
  (default: zero platform fee, itemized) is seeded.
- Booking charges snapshot fees/taxes/deposits as separate lines (BKG-003/BKG-008);
  nothing is folded invisibly into a headline price (§10.3).

## Decision required

Revenue model per category/country, who is charged, when revenue is recognized,
and how refunds/chargebacks split fees between platform and seller.
