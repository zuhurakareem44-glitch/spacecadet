# ADR-008 — Analytics platform

- **Status:** Open
- **Owner:** Product + engineering
- **Date opened:** 2026-12-10
- **SPEC ref:** §2.3, §17

## Decided now

Event schema is fixed (SPEC §17 core events) and emitted through a provider-neutral
`analytics` port; payloads exclude message content, identity numbers, phone numbers
and precise personal location. No analytics SDK is bundled until this ADR accepts one.

## Open

Platform choice, self-hosted vs SaaS, retention, and aggregation/de-identification
pipeline. Success measures in §2.3 are the acceptance yardstick.
