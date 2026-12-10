# ADR-002 — Identity provider and login methods

- **Status:** Open
- **Owner:** Platform/engineering + security review
- **Date opened:** 2026-12-10
- **SPEC ref:** §3, §6.1 (ID-001…010), §20.4

## Context

The selected provider must support web + Android, OIDC/OAuth-compatible sessions,
account linking, recovery without knowledge-based questions, MFA for staff, and a
viable phone verification route in each launch country. SPEC forbids an ad hoc
password/OTP system without separate security review.

## Interim implementation (explicitly temporary)

- `apps/api` ships a **dev-only** token adapter guarded by
  `AUTH_DEV_ADAPTER_ENABLED`; it refuses to boot in `NODE_ENV=production`.
- Phone numbers are validated/normalized to E.164 in the domain core (`packages/domain`)
  — country calling code is never inferred from UI locale (ID-006).
- Authorization is fully server-side and provider-independent (permission catalogue,
  §3.3), so swapping the IdP later does not change domain rules.

## Decision required

Evaluate candidates against Tanzania phone-OTP delivery/cost, Android SDK quality,
session model (HTTP-only cookies/BFF for web; secure token storage on mobile),
staff MFA/step-up, and account-linking. Test in Tanzania first.
