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

## Update 2026-12-11 — single-vantage benchmark recorded (canary still required)

`scripts/region-benchmark.mjs` measured TLS+RTT from a Tanzanian network
(5 samples each, medians): Vercel edge 790ms · Render 624–921ms ·
Neon console 3443ms (min 961ms — high variance, likely far POP) ·
Cloudflare 1224ms · baseline anycast 709ms. **Caveat:** front-door/anycast
RTTs approximate edges, not compute-region latency; Neon console numbers in
particular do not locate the database region. ADR-001 remains Open until
canary API+DB pairs in the top-2 candidate regions are measured app-level
(search p95) from Mwanza/Dar/Kampala/Nairobi/Kigali. Do not create the
production Neon project on this data alone.
