# ADR-011 — Grouped / fleet inventory

- **Status:** Deferred by SPEC
- **Date opened:** 2026-12-10
- **SPEC ref:** §5.4, §21

## Decision (from SPEC)

V1 models every bookable unit as an individual asset. A dealer with 100 cars imports
100 assets; a manager with 500 apartments imports 500 unit assets under buildings.
Pooled anonymous inventory, grouped ads and automatic unit assignment are future
capabilities requiring a dedicated domain design.

## Consequence

Bulk import/export is a first-class seller capability (LST-009); no `quantity` field
pretending to represent independent assets is introduced.
