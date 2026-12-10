# Architecture Decision Records

Per SPEC §21, each ADR records options, evidence, consequences, owner and date.
**No developer resolves an open ADR by choosing a provider ad hoc in code.**
Status values: `Proposed`, `Accepted`, `Deferred` (by SPEC), `Superseded`.

| ADR | Decision | Status |
|---|---|---|
| [ADR-001](./ADR-001-hosting-region.md) | Production hosting region | Open — benchmark required |
| [ADR-002](./ADR-002-identity-provider.md) | Identity provider & login methods | Open — test in Tanzania first |
| [ADR-003](./ADR-003-payments.md) | Payment providers & merchant model | Open — provider/legal review |
| [ADR-004](./ADR-004-fee-model.md) | Commission & subscription model | Open — business decision |
| [ADR-005](./ADR-005-verification-model.md) | Verification partner / SOP model | Open — ops/legal design |
| [ADR-006](./ADR-006-search.md) | Search implementation | Proposed: PostgreSQL first |
| [ADR-007](./ADR-007-queue.md) | Queue provider & delivery guarantees | Open — DB outbox mandatory |
| [ADR-008](./ADR-008-analytics.md) | Analytics platform | Open |
| [ADR-009](./ADR-009-media-processing.md) | Media processing / scanning provider | Open — controls mandatory |
| [ADR-010](./ADR-010-legal-entity.md) | Legal entity & country rollout | Open — professional advice |
| [ADR-011](./ADR-011-grouped-inventory.md) | Grouped / fleet inventory | Deferred — individual assets in v1 |
| [ADR-012](./ADR-012-ios.md) | iOS roadmap | Deferred — Android first |
