# ADR-006 — Search implementation

- **Status:** Proposed
- **Owner:** Engineering
- **Date opened:** 2026-12-10
- **SPEC ref:** §6.2, §11, §13.1

## Proposal

Launch on PostgreSQL: full-text search (`tsvector`), `pg_trgm` for fuzzy matching,
and PostGIS geography for distance/bounding-box filters where the Neon plan supports
it (verified at provisioning time, per ADR-001). A dedicated search engine is a later
optimization driven by measured p95/search-zero-result metrics.

## Rationale

SPEC §6.2 mandates Postgres-first; a separate engine adds sync/consistency risk
before the marketplace has liquidity. Provider changes must not alter domain model
or public API semantics — the search module hides the implementation behind
`GET /listings` filters.

## Consequences

- Seeded reference data and indexes are designed for FTS/trigram from day one.
- Ranking is explainable and versioned (§11.2); paid promotion is labelled and
  never masquerades as verification.
