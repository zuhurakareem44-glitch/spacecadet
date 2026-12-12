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
| WP-01 | Product/domain validation | 🔶 model implemented; §26 questions still open for business | d158552 | Domain model in `packages/domain`; ADRs + §26 tracker below |
| WP-02 | Architecture decisions (ADRs) | ⛔ open by design — no ADR auto-resolved | d158552 | `docs/adr/` ADR-001…012 with interim, reversible implementations |
| WP-03 | Repository/infrastructure foundation | ✅ | d158552, later | pnpm + Turborepo monorepo (§14.6); CI (`.github/workflows/ci.yml`, gitleaks); Render blueprint with ADR-001 region placeholder |
| WP-04 | Identity/party/authorization | 🔶 dev adapter + full RBAC; IdP pending ADR-002 | 0f8ab67 | AuthService/AuthGuard/AuthorizationService; permission catalogue tests (case 7) |
| WP-05 | Asset/listing/catalogue | ✅ | d158552, 0f8ab67 | Typed detail tables FK→assets; listing lifecycle + price history; bulk-import schema |
| WP-06 | Discovery (search) | 🔶 Postgres-backed v2 (batched, sortable, category filters, suggestions); FTS/trigram indexes pending data volume | 0f8ab67, b7b2b42, 7c9fa83 | `/listings` + `/map/listings` + `/search/suggestions`; Preview-verified |
| WP-07 | CRM/deals | ✅ | 0f8ab67 | Enquiries/conversations/viewings; immutable negotiation offers; deal snapshots |
| WP-08 | Booking engine | ✅ | d158552, 0f8ab67 | Domain overlap guard + transactional row-lock hold; state machine; snapshot charges |
| WP-09 | Financial core | 🔶 sandbox adapter; real provider pending ADR-003 | d158552, 0f8ab67 | Money/ledger/webhook-dedupe/refund caps; balanced journal posting on capture |
| WP-10 | Trust/safety | 🔶 cases/evidence/decisions + moderation; SOP pending ADR-005 | 0f8ab67 | Precise outcome taxonomy; evidence access denied+logged (case 9 test) |
| WP-11 | Web experience | ✅ | b7b2b42, 8a40559 | Next.js SSR marketplace + /space + /seller + /ops; design tokens, EN/SW i18n, category filters, toasts/skeletons — Preview-verified |
| WP-12 | Android | 🔶 code + EAS profiles; device QA pending | 1437f3d, Enh-C | Expo Router (explore/detail/login/account) + saved/availability/report/sort/locale parity |
| WP-13 | Production readiness | 🔶 §15.2 cases proven in tests; §20 gates NOT claimable yet | — | 51 tests green; gates need legal/provider/pen-test/region evidence (see §4 below) |

Legend: ✅ verified · ⏳ underway · ⬜ not started · ⛔ blocked on decision/approval · 🔶 partial

## 1. SPEC traceability matrix

### §5 Core domain model — the non-negotiables

| SPEC rule | Where it lives | State |
|---|---|---|
| Asset ≠ Listing ≠ Offer ≠ Deal ≠ Booking ≠ Payment (distinct concepts) | `packages/database/src/schema/*`, `packages/domain` | ✅ |
| Typed detail tables FK → `assets`, one subtype row per asset; no polymorphic refs | `property/accommodation/land/vehicle/equipment_details` + invariant test | ✅ |
| Ownership/authority recorded on `asset_parties`, never inferred from listing creator | `asset_parties` + `represent` checks in listings API | ✅ |
| Ledger is append-only double-entry; journal balances per currency; corrections = reversals | `packages/domain/src/ledger.ts` + `journal_*` tables | ✅ |
| Money = integer minor units + ISO currency/exponent; never float | `packages/domain/src/money.ts` (bigint) | ✅ |
| Booking hold concurrency-safe; at most one active reservation per unit | Domain guard + `FOR UPDATE` asset-row lock in one tx | ✅ |
| Booking state machine validated server-side; every transition persisted as event | Domain `transitionBooking` + `booking_events` | ✅ |
| Verification badges state *what* was checked; generic "legally verified" prohibited | `VERIFICATION_OUTCOMES`, `PROHIBITED_BADGE_CLAIMS` | ✅ |
| No wallet/escrow/buyer-funds custody in v1 (PAY-013) | `assertNoCustodyModel`, `payouts` disabled, flag off | ✅ |

### §6 Functional requirements (IDs)

| Area | IDs | State / notes |
|---|---|---|
| Identity (ID-001…010) | Dev adapter only; IdP pending ADR-002; phone numbers E.164 validated in domain | 🔶 |
| Discovery (MKT-001…010) | Public browse without login; price-unit-aware filters; no fake availability | ⬜ |
| Listings (LST-001…012) | Draft→submit→review→publish lifecycle; price history versioned | ✅ lifecycle + admin queue (2026-12-13 fix batch: submit→under_review lands in staff queue; seller self-publish from queue 403) |
| CRM (CRM-001…010) | Enquiry → conversation/participants → viewings; contact disclosure by policy; anti-spam limits | ✅ + mobile messaging parity (2026-12-13: inbox/thread in APK, same contract as web) |
| Deals (DEAL-001…008) | Negotiation offers immutable; acceptance snapshots terms; deal ≠ payment/transfer proof | ⬜ |
| Bookings (BKG-001…010) | Managed-booking offers only; holds with expiry; terminal states explicit; customer/seller cancel (ownership-derived) | ✅ cancel end-to-end (2026-12-13: API + web /space & /seller + APK Activity) |
| Payments (PAY-001…015) | Intents ≠ attempts ≠ provider events; webhook dedupe by provider+event id; refunds capped; sandbox adapter | ⏳ domain core |
| Trust (TRU-001…010) | Identity/authority/asset/inspection distinct; evidence private + access-logged | ⬜ |
| Reviews | Only after qualifying completed booking/deal | ⬜ |
| Notifications | From persisted events/outbox, never request memory | 🔶 APK permission ask + consent shipped (2026-12-13); delivery pending ADR-002 push credentials |
| Ops (OPS-001…010) | RBAC-guarded admin; every privileged action audited; no impersonation in v1 | ✅ listing approval queue (2026-12-13: /ops/listing-reviews + publish/reject; staff listing.publish grant added) |

> **2026-12-13 fix batch** (`docs/session-2026-12-13-fix-batch.md`): 404
> poster on related listings (absolute cover URLs on every payload via
> `apps/api/src/common/media.ts`), cancel bookings (ownership-derived
> side, web + APK UI), admin approval queue, APK onboarding/permissions/
> tabs/skeletons/messaging/recommendations/price-sort. Regression suites:
> `media-covers` (9), `booking-cancel` API (5) + domain (18),
> `admin-listing-reviews` (5), web `appDownload` lockstep (4), mobile
> `api-contracts` (10); full API suite 92/92 green.

### §15.2 Mandatory transaction tests

| # | Case | Covering test |
|---|---|---|
| 1 | Two overlapping booking holds → at most one succeeds | Domain `booking.test.ts` + API integration `case 1` ✅ |
| 2 | Same webhook delivered repeatedly → one financial effect | Domain `payments.test.ts` + API `case 3+2` (dedupe flag) ✅ |
| 3 | Payment succeeds, client times out → reconciled final state | API idempotent intent retry returns same intent ✅ |
| 4 | Payment fails after hold → hold released per policy | Domain `releaseHoldOnPaymentFailure` + hold expiry ✅ |
| 5 | Repeated/partial refund → refundable balance never exceeded | Domain + API `case 5` (`REFUND_EXCEEDS_BALANCE`) ✅ |
| 6 | Price edited after booking → booking keeps snapshot | Domain snapshot test + API total assertion ✅ |
| 7 | Employee leaves org → access revoked, other orgs unaffected | Domain permissions test ✅ |
| 8 | Listing hidden by moderation → no booking can complete | API `case 8` (`LISTING_NOT_PUBLISHED`) ✅ |
| 9 | Unauthorized access to private land document → denied + logged | API `case 9` (403 + access-log row) ✅ |
| 10 | Queue restarts → unprocessed events replayed from outbox | Domain outbox/inbox test + worker drain (`apps/worker`) ✅ |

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
| 2026-12-10 | SPEC.md read in full. Recon: Node 24, pnpm 10, git present; no git repo yet; Docker absent (local DB via PGlite for dev/test, Neon for staging/prod). CLI auth found under wrong accounts — fresh browser flows started for zuhurakareem44@gmail.com; **no deploys/pushes made with other accounts**. Monorepo foundation (SPEC §14.6) scaffolded. | d158552 |
| 2026-12-10 | Domain core (money/ledger/state machines/booking/payments/outbox/permissions/phone) + 79-table Drizzle schema + reviewed migration + Mwanza/Tanzania seed; FK/check/uniqueness invariants proven on embedded Postgres. | d158552 |
| 2026-12-10 | NestJS modular monolith `/api/v1` (identity dev adapter, parties, assets, listings/offers, discovery, CRM, deals, bookings with row-lock holds, sandbox payments + balanced journal, verification, reviews, ops) + OpenAPI; 10 HTTP integration tests covering §15.2 cases over the real app. | 0f8ab67 |
| 2026-12-10 | Next.js 16 web/PWA: SSR homepage/search/detail with SEO metadata, My SpaceCadet workspace, Operations console. Verified end-to-end in Bubbly Preview (search → listing → sign-in → hold+pay → workspace; admin ops queue + audit trail). | b7b2b42 |
| 2026-12-11 | Expo Android app (explore/detail/login/account, SecureStore sessions, offline-honest errors) + EAS profiles (dev/preview APK/production AAB); background worker (outbox drain + hold expiry); CI workflow; Render blueprint; runbooks + threat model. Gates: `pnpm typecheck` ✅, `pnpm lint` ✅ (8/8 tasks), `pnpm test` ✅ 51 tests, web production build ✅. | 1437f3d |
| 2026-12-11 | **Enhancement Directive pass.** Audit found: error filter leaked driver text, seller never joined conversations, booking/deal/verification reads were IDOR-exposed, search was in-memory with N+1s and no sorts/filters. Increment A: security headers + sanitized errors, participant/ownership checks, search v2 (batched, sortable, category detail filters, suggestions), saved/recents, reports queue, media upload-intents, availability endpoint, seller stats; migration 0001; 21 API tests. | 7c9fa83 |
| 2026-12-11 | Increment B: design tokens, EN/SW i18n (cookie-persisted, SSR-safe), SearchBar w/ suggestions, category-aware filters + sorting, gallery/spec chips/save/report/availability booking on detail, seller wizard + dashboard, customer workspace rebuild, ops reports queue, toasts/skeletons, a11y (44px targets, focus rings, reduced motion). Preview-verified incl. Kiswahili rendering. | 8a40559 |
| 2026-12-11 | Increment C: mobile parity (sort, EN/SW toggle persisted in SecureStore, availability check, save/report, saved section, a11y labels/live regions) + ENHANCEMENT-REPORT.md. | 214c3ba |
| 2026-12-11 | Unblocking pass: all 4 CLIs authenticated as Zuhura (GitHub `zuhurakareem44-glitch`, Neon + Render `zuhurakareem44@gmail.com`, Vercel `zuhurakareem44-2404`). Payments provider adapters (sandbox + config-gated generic checkout, loud failure when unconfigured). Production OIDC/JWKS verifier behind env config (dev adapter gated). **Measured runs:** live security suite 28/28 PASS (found+fixed 413 mapping); load test PASS (300/300 search p95≈338ms embedded PG; 20-way hold contention → exactly 1 winner; 20/20 spread); restore drill PASS (dump→fresh DB→counts/FK/CHECK verified); region benchmark single-vantage recorded (canary still required for ADR-001). | this commit |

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
