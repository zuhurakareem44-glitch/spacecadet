# ADR-007 — Queue provider and delivery guarantees

- **Status:** Open (partially decided: DB outbox mandatory)
- **Owner:** Engineering
- **Date opened:** 2026-12-10
- **SPEC ref:** §7.9, §13.4, §15.2 case 10

## Decided now

Transactional outbox in PostgreSQL: business writes and `outbox_events` commit
atomically; consumers keep an idempotent inbox; retries use bounded backoff with a
dead-letter state. Redis/queue state is never the source of truth, and a delayed
job is never the only double-booking protection (§7.6).

## Open

Managed Redis-compatible queue choice (Render Key Value/Valkey candidate vs
alternatives), pricing at pilot scale, and DLQ alerting ownership.

## Interim implementation

`apps/worker` drains the outbox with at-least-once delivery + idempotent handlers.
Local dev runs without any queue service.
