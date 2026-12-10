# SpaceCadet — Progress against SPEC.md

> **How to read this file.** This is the living audit trail from SPEC.md §29's rule
> ("validate the models before building pages") to a launchable platform. Every row
> maps a SPEC requirement to the work package that implements it, the git commit(s)
> that landed it, and the evidence (tests/builds) that proves it. A row is only
> marked ✅ when code exists AND its check passes. Anything blocked on a human
> decision (ADRs, legal, provider approval) is marked ⛔ with the owner. This file
> is updated in the same commit as the work it describes — never retroactively.

**Baseline:** SPEC.md v1.0 (10 Dec 2026) · **Launch market:** Mwanza, Tanzania · **Currencies:** TZS first
**Account rule:** all services (GitHub, Neon, Render, Vercel, EAS, R2) authenticate as
`zuhurakareem44@gmail.com` only. No deploy, push or provisioning under any other account.

---

## 0. Status board

| WP | Work package (SPEC §25) | State | Commit(s) | Evidence |
|---|---|---|---|---|
| WP-01 | Product/domain validation | ⏳ in progress | — | Domain model reviewed against SPEC §5; open questions §26 tracked below |
| WP-02 | Architecture decisions (ADRs) | ⏳ drafted, decisions open | — | `docs/adr/` ADR-001…012; none auto-resolved in code |
| WP-03 | Repository/infrastructure foundation | ⏳ in progress | — | pnpm + Turborepo monorepo per §14.6; CI workflow; Render blueprint sketched |
| WP-04 | Identity/party/authorization | ⬜ not started | — | Dev auth adapter behind env flag; production IdP blocked on ADR-002 |
| WP-05 | Asset/listing/catalogue | ⬜ not started | — | Schema drafted in `packages/database`; API in WP-06 step |
| WP-06 | Discovery (search) | ⬜ not started | — | Postgres FTS + trigram per §6.2; PostGIS optional |
| WP-07 | CRM/deals | ⬜ | — | |
| WP-08 | Booking engine | ⬜ | — | State machine + concurrency guard in domain core |
| WP-09 | Financial core | ⬜ | — | Money, ledger, webhook inbox, refunds (domain core) |
| WP-10 | Trust/safety | ⬜ | — | |
| WP-11 | Web experience | ⬜ | — | Next.js public marketplace + workspaces |
| WP-12 | Android | ⬜ | — | Expo app + EAS profiles |
| WP-13 | Production readiness | ⬜ | — | §15.2 mandatory tests; §20 launch gates |

Legend: ✅ verified · ⏳ underway · ⬜ not started · ⛔ blocked on decision/approval · 🔶 partial

## 1. SPEC traceability matrix

### §5 Core domain model — the non-negotiables

| SPEC rule | Where it lives | State |
|---|---|---|
| Asset ≠ Listing ≠ Offer ≠ Deal ≠ Booking ≠ Payment (distinct concepts) | `packages/database/src/schema/*`, `packages/domain` | ⏳ |
| Typed detail tables FK → `assets`, one subtype row per asset; no polymorphic refs | Schema design in WP-05 | ⬜ |
| Ownership/authority recorded on `asset_parties`, never inferred from listing creator | Schema + API authorization | ⬜ |
| Ledger is append-only double-entry; journal balances per currency; corrections = reversals | `packages/domain/src/ledger.ts` + schema | ⏳ |
| Money = integer minor units + ISO currency/exponent; never float | `packages/domain/src/money.ts` | ⏳ |
| Booking hold concurrency-safe; at most one active reservation per unit | Domain overlap guard + DB transaction lock | ⏳ |
| Booking state machine validated server-side; every transition persisted as event | `packages/domain/src/state-machines.ts` | ⏳ |
| Verification badges state *what* was checked; generic "legally verified" prohibited | Trust enums in domain + schema (§6.9) | ⏳ |
| No wallet/escrow/buyer-funds custody in v1 (PAY-013) | Domain refuses payout/wallet ops | ⏳ |

### §6 Functional requirements (IDs)

| Area | IDs | State / notes |
|---|---|---|
| Identity (ID-001…010) | Dev adapter only; IdP pending ADR-002; phone numbers E.164 validated in domain | 🔶 |
| Discovery (MKT-001…010) | Public browse without login; price-unit-aware filters; no fake availability | ⬜ |
| Listings (LST-001…012) | Draft→submit→review→publish lifecycle; price history versioned | ⬜ |
| CRM (CRM-001…010) | Enquiry → conversation/participants → viewings; contact disclosure by policy; anti-spam limits | ⬜ |
| Deals (DEAL-001…008) | Negotiation offers immutable; acceptance snapshots terms; deal ≠ payment/transfer proof | ⬜ |
| Bookings (BKG-001…010) | Managed-booking offers only; holds with expiry; terminal states explicit | ⏳ domain core |
| Payments (PAY-001…015) | Intents ≠ attempts ≠ provider events; webhook dedupe by provider+event id; refunds capped; sandbox adapter | ⏳ domain core |
| Trust (TRU-001…010) | Identity/authority/asset/inspection distinct; evidence private + access-logged | ⬜ |
| Reviews | Only after qualifying completed booking/deal | ⬜ |
| Notifications | From persisted events/outbox, never request memory | ⬜ |
| Ops (OPS-001…010) | RBAC-guarded admin; every privileged action audited; no impersonation in v1 | ⬜ |

### §15.2 Mandatory transaction tests

| # | Case | Covering test |
|---|---|---|
| 1 | Two overlapping booking holds → at most one succeeds | `packages/domain` + DB integration (forthcoming) |
| 2 | Same webhook delivered repeatedly → one financial effect | Domain webhook inbox dedupe test |
| 3 | Payment succeeds, client times out → reconciled final state | Payment intent state machine test |
| 4 | Payment fails after hold → hold released per policy | Booking hold-expiry/release test |
| 5 | Repeated/partial refund → refundable balance never exceeded | Refund guard test |
| 6 | Price edited after booking → booking keeps snapshot | Snapshot test |
| 7 | Employee leaves org → access revoked, other orgs unaffected | RBAC/permission catalogue test |
| 8 | Listing hidden by moderation → no booking can complete | Listing visibility guard test |
| 9 | Unauthorized access to private land document → denied + logged | Evidence access-log test |
| 10 | Queue restarts → unprocessed events replayed from outbox | Outbox replay test |

## 2. ADRs (SPEC §21) — status

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | Production hosting region | ⛔ Open — benchmark from EA networks required before Neon project creation |
| ADR-002 | Identity provider & login methods | ⛔ Open — Tanzania phone-OTP coverage must be tested first |
| ADR-003 | Payment providers & merchant model | ⛔ Open — provider + legal review; sandbox adapter only until then |
| ADR-004 | Commission/subscription model | ⛔ Open — business decision |
| ADR-005 | Verification partner/SOP model | ⛔ Open — ops/legal design |
| ADR-006 | Search implementation | 🔶 Proposed: PostgreSQL FTS/PostGIS first, validate with load tests |
| ADR-007 | Queue provider | ⛔ Open — DB outbox mandatory regardless |
| ADR-008 | Analytics platform | ⛔ Open |
| ADR-009 | Media processing/scanning | ⛔ Open — controls mandatory (§9.2) |
| ADR-010 | Legal entity & country rollout | ⛔ Open — professional advice required |
| ADR-011 | Grouped/fleet inventory | ✅ Deferred by SPEC — individual assets in v1 |
| ADR-012 | iOS roadmap | ✅ Deferred by SPEC — Android first |

No open ADR is silently resolved by provider choice in application code.

## 3. Open product questions (SPEC §26)

1. Mwanza pilot accommodation supply types + calendar owner — ⛔ business
2. Car rental: self-drive / chauffeur / both + insurance evidence — ⛔ business
3. Who may publish land/property listings + authority evidence — ⛔ business/legal
4. Fee model (listing vs commission vs success fee) — ⛔ business (ADR-004)
5. Contact disclosure timing (immediate / post-login / post-conversation) — ⛔ product
6. Cancellation/refund policy per category — ⛔ product/legal
7. Support hours / incident response capacity — ⛔ ops
8. 2nd/3rd countries after Tanzania — ⛔ business
9. English/Kiswahili simultaneous or staged — ⬜ default: EN + SW strings from day one
10. Visible-at-launch vs feature-flagged categories — ⬜ all modelled; flags gate activation

## 4. Launch gates (SPEC §20) — honest status

None of the §20 gates can be claimed yet. They are tracked here and only ticked with
evidence. Product/domain (§20.1), trust/legal (§20.2), payments (§20.3), security
(§20.4) and performance/deployment (§20.5) gates remain open until WP-13 evidence exists.

## 5. Session log

| Date | What happened | Commit |
|---|---|---|
| 2026-12-10 | SPEC.md read in full. Recon: Node 24, pnpm 10, git present; no git repo yet; Docker absent (local DB via PGlite for dev/test, Neon for staging/prod). CLI auth found under wrong accounts — fresh browser flows started for zuhurakareem44@gmail.com; **no deploys/pushes made with other accounts**. Monorepo foundation (SPEC §14.6) scaffolded. | pending |

## 6. How to run (once installed)

```bash
pnpm install
pnpm --filter @spacecadet/domain test      # domain core (money, ledger, state machines)
pnpm typecheck && pnpm lint && pnpm test   # full gates
pnpm api:dev                               # NestJS API on :4000 (OpenAPI at /api/v1/docs)
pnpm web:dev                               # Next.js on :3000
```

Local dev needs no Neon account: without `DATABASE_URL` the API boots an ephemeral
in-process Postgres (PGlite) and seeds the Tanzania/Mwanza reference data. Production
always requires a real `DATABASE_URL`; the ephemeral mode is refused when
`NODE_ENV=production`.
