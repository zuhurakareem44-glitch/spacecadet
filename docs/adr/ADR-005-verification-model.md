# ADR-005 — Verification partner / SOP model

- **Status:** Open
- **Owner:** Operations + legal
- **Date opened:** 2026-12-10
- **SPEC ref:** §6.9 (TRU-001…010), §26 Q3

## Context

Who checks identity, seller authority, land evidence and physical inspection —
and to what published standard — must be designed before any badge ships. A generic
"legally verified" badge is prohibited (TRU-004).

## Interim implementation

- Precise outcome taxonomy enforced in the domain core:
  `identity_checked`, `organization_checked`, `seller_authority_reviewed`,
  `location_visited`, `document_reviewed`, `inspection_completed`.
- `verification_cases` / `verification_evidence` / `verification_access_logs`
  schema exists; evidence storage is private-only with access auditing (§6.9, §9.1).
- UI copy must state what was checked, by whom and when (TRU-008).

## Decision required

Reviewer qualifications, per-country/category checklists, evidence requirements,
validity periods, appeal/revocation process, and inspector network model.
