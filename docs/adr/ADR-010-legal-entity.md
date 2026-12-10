# ADR-010 — Legal entity and country rollout

- **Status:** Open
- **Owner:** Business + country counsel
- **Date opened:** 2026-12-10
- **SPEC ref:** §10.1, §10.5, §20.2

## Context

Contracting party, data controller, tax treatment and payment responsibility vary
by country. No country is marketed as live until its legal, payment, support,
trust and operational gates pass (§10.2).

## Interim implementation

- Country activation is data-driven (`countries`, `country_policy_versions`,
  feature flags) — adding a row never equals activation.
- Tanzania is modelled as the launch configuration; Kenya/Uganda/Rwanda structures
  exist but stay inactive.
- SPEC text is never presented as legal compliance (§10.5).

## Decision required

Entity structure, data-controller mapping, per-country counsel sign-off checklist (§10.5).
