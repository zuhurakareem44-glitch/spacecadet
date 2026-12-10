# SpaceCadet threat model (SPEC §12, §24)

Summary of controls implemented in code; gaps map to open ADRs — never silently closed.

## Assets & trust boundaries
- Money state: `payment_intents`, `refunds`, journal. Boundary: provider webhooks are **untrusted until signature-verified**; client redirects are never evidence (PAY-005).
- Inventory: booking holds. Boundary: concurrent holds cross the DB transaction lock on the asset row; the API re-checks listing visibility on every hold (case 8).
- Private evidence: R2 private bucket. Boundary: presigned short-lived URLs only after server authorization; every access logged (case 9).
- Tenant data: organization-owned rows. Boundary: permission catalogue checks on the API for every resource (§3.2); UI hiding is not security.

## Implemented controls
| Control | SPEC | Where |
|---|---|---|
| Integer minor-unit money, balanced double-entry ledger, reversals | PAY-009/010 | `packages/domain` money/ledger + DB checks |
| Webhook inbox dedupe `(provider_account, event_id)` | PAY-003/004 | `provider_events` unique key |
| Refund cap by refundable balance + idempotency keys | PAY-006/007 | domain + API |
| Booking state machine validated server-side | BKG-006 | domain state-machines + events table |
| RBAC catalogue (org + staff separate) | §3.3 | domain permissions, API guards |
| Audit log for privileged actions | OPS-008 | `audit_logs` + AuthorizationService |
| Rate limits on auth endpoints | ID-009 | AuthController limiter (replace with shared store at scale) |
| E.164 phone normalization | ID-006 | domain phone |
| Precise verification claims only | TRU-003/004 | domain taxonomy + decision enum |
| CI secret scanning | §12.1 | gitleaks in `.github/workflows/ci.yml` |
| Sanitized client errors (no SQL/driver/stack leakage) | §13.3, Directive §9/§13 | `ApiExceptionFilter` — internals logged server-side by correlationId |
| Security headers + 1MB body cap | §12.1 | `main.ts` (nosniff, DENY framing, referrer/permissions policy) |
| Ownership-checked reads (booking/deal/verification 404s for strangers) | §3.2, Scenario G | `getBookingForPrincipal`, `getDealForPrincipal`, `getCaseForPrincipal` |
| Public listing tombstone (non-published never fully exposed) | MKT-007 | `getListingBySlugOrId` |
| Upload-intent quarantine (§9.2) | §9.2 | media intents → `quarantined` pending worker validation |

## Known gaps (tracked, not hidden)
- **ADR-002**: production IdP (OIDC, MFA, phone OTP) not yet selected — dev adapter is disabled in production builds. MFA enforcement lands with the IdP.
- **ADR-003**: real payment provider/signature scheme pending legal approval — sandbox adapter only.
- **ADR-009**: media scanning/transcoding vendor pending; quarantine state exists, worker performs signature checks.
- Penetration test (§20.4) is a launch gate, not yet performed.
