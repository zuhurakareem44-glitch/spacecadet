# ADR-001 — Production hosting region

- **Status:** Open
- **Owner:** Platform/engineering lead
- **Date opened:** 2026-12-10
- **SPEC ref:** §8.2, §14.2, §20.5

## Context

End-user latency from East Africa, API↔DB locality and provider region availability
determine abandonment and failed uploads. Neon project region is effectively
irreversible without migration. Frankfurt was an initial suggestion only — SPEC
explicitly forbids committing to it without measurement.

## Options

Candidate combinations of (Vercel compute region, Render region, Neon region,
R2 location) from currently available provider regions.

## Decision required

Benchmark from representative networks in Tanzania, Kenya, Uganda and Rwanda:
DNS/TLS/connect, browser→API, API→DB, search latency, R2 upload, mobile latency.
Keep API and database close; pin Vercel dynamic functions near API/data region.

## Consequences (interim, reversible)

- Local dev and tests are region-agnostic (PGlite/Neon branch).
- **No production Neon project is created until this ADR is Accepted.**
- Render blueprint (`infrastructure/render/render.yaml`) uses a placeholder region
  that must be replaced by the accepted decision before first deploy.
