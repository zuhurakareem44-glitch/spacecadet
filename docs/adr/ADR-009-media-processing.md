# ADR-009 — Media processing / scanning provider

- **Status:** Open (controls mandatory)
- **Owner:** Engineering + security
- **Date opened:** 2026-12-10
- **SPEC ref:** §9.1–9.3, §20.2

## Mandatory controls (provider-independent)

Separate public/private R2 buckets; API-issued short-lived single-object presigned
URLs; completion verification; quarantine state; file-signature validation;
malware scanning where supported; EXIF/GPS stripping on public derivatives;
responsive derivatives; size/dimension/count budgets per listing.

## Interim implementation

Media domain records object key, checksum, processing state and retention class;
`apps/worker` performs signature checks and derivative planning. No private
evidence is ever placed in a public bucket or given a predictable URL (§9.1).

## Open

Scanning/transcoding vendor, video policy (not a launch blocker, §9.3), and
per-account abuse budgets.
