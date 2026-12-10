# SpaceCadet — MVP Enhancement & Product Maturity Report

*Companion to SPEC.md and PROGRESS.md. Per Directive §19: what was inspected,
what was already strong, what was broken, what changed, how it was proven,
and what honestly remains.*

**Date:** 2026-12-11 · **Baseline:** `1437f3d` · **Enhancement commits:** `7c9fa83` (A), `8a40559` (B), this commit (C/D)

---

## 1. What was inspected

Full repository audit before changes: `SPEC.md` (all 29 sections), domain core,
Drizzle schema + migration, every API module (auth, parties, assets, listings,
discovery, CRM, deals, bookings, payments, verification, reviews, ops, demo),
web app (all pages + components), Expo mobile app, worker, CI, Render blueprint.
Baseline gates run first: **typecheck clean, 51/51 tests green**, app booted and
exercised in Bubbly Preview (desktop + mobile viewports).

## 2. What was already working well (preserved)

- **Domain core is genuinely strong:** bigint money, balanced double-entry ledger
  with reversals, booking overlap guard, webhook dedupe, refund caps, outbox
  pattern — all unit-tested (34 tests).
- **Schema discipline:** Asset ≠ Listing ≠ Offer ≠ Deal ≠ Booking ≠ Payment,
  typed detail tables with real FKs, check constraints, Mwanza/Tanzania seed.
- **API surface:** modular monolith with RBAC catalogue, audit service, OpenAPI,
  transactional booking holds with asset-row locking.
- **Web SSR marketplace** with live data, workspaces, ops console; **Expo app**
  with SecureStore sessions and offline-honest errors.
- **Discipline:** commits per work package, PROGRESS.md traceability, ADRs.

## 3. Problems discovered (audit findings, by severity)

### Critical (security / data integrity)
1. **Error filter leaked internals** — unknown errors (including raw SQL/driver
   text) were echoed to clients. Violates Directive §9/§13.
2. **Sellers never joined conversations** — `createEnquiry` only added the
   customer as participant; sellers could never read/reply. A core journey was
   silently broken despite passing shallow tests.
3. **IDOR reads:** `GET /bookings/:id`, `GET /deals/:id`,
   `GET /verification/cases/:id` (+ queue list) had no ownership checks.
4. **Public listing detail exposed every status** (drafts, rejected content,
   moderation details) to anonymous visitors.
5. **No security headers / body limits** on the API.

### Broken / weak core functionality
6. **Search was the weakest feature:** full-table fetch, per-row N+1 content
   queries, in-memory keyword filter, **no sorting**, no category filters,
   pagination applied after loading everything mutable.
7. **No availability endpoint** — the booking UI picked dates blind.
8. **Reports/saved/recents:** schema existed; saved had no list endpoint wired to
   web, reports had no API at all, recents didn't exist.
9. **Media flow (§9.2) unbuilt** — no upload-intent/quarantine path.
10. **No seller dashboard surface** (stats/listings) despite §4.4/§18.4.

### UX / polish gaps
11. No design tokens (ad-hoc hex values), no loading skeletons, no toasts,
    no search suggestions, no EN/SW despite SPEC §10.4, no save/report on detail,
    no related listings, no gallery, generic filter set across all categories.
12. Mobile lacked sort, saved, availability, report, and localization.

## 4. What was improved — Increment A: API (`7c9fa83`)

- **Error sanitization:** unknown errors → generic 500 with correlationId;
  internals logged server-side only. Test asserts no SQL text leaks.
- **Security headers** (`nosniff`, `DENY` framing, referrer/permissions policy)
  + 1MB JSON body cap.
- **Conversation fix:** seller party + its active members join every enquiry
  conversation; participant checks accept party-level membership.
- **Ownership-checked reads** for bookings, deals, verification cases
  (strangers get 404 — existence not disclosed); verification queue staff-gated.
- **Public tombstone:** non-published listings return `restricted: true` with
  empty offers/media to anonymous callers; owners/staff see full records.
- **Search v2:** batched queries (no N+1), SQL-side keyword filter, sorting
  (relevance/newest/price↑↓/oldest), category detail filters against typed
  tables (bedrooms/bathrooms/furnished/guests, land area, vehicle make/year/
  transmission, condition), locality filter, cover-media batching, and
  `GET /search/suggestions`.
- **New endpoints:** saved list, recently-viewed (record+list), related
  listings, listing reports + ops reports queue with audited actions,
  media upload-intents + completion→quarantine, offer availability,
  seller mine-listings + stats.
- **Migration 0001:** `listing_views` table + media processing columns (additive).

## 5. What was improved — Increment B: Web (`8a40559`)

- **Design tokens** in `globals.css` (palette, radii, badge system, 44px touch
  targets, visible focus rings, reduced-motion support) + reusable components:
  Header (EN/SW toggle, sell CTA), SearchBar (debounced suggestions, Esc/outside
  close), Toast system, skeleton/empty/error states, SaveButton, ReportDialog
  (native `<dialog>`), Gallery (thumbnails, lazy).
- **i18n EN/SW:** typed dictionary, cookie-persisted locale read server-side,
  localized categories/home/search/detail/workspaces. Country/currency never
  inferred from locale (§10.4).
- **Search page:** category-aware filter sets (§3.3 — vehicles show make/year/
  transmission; land shows area + honest document-status wording), sorting,
  list/map toggle over the same eligible set, useful empty states.
- **Listing detail:** gallery, spec chips from typed details, save/report,
  availability-aware booking (reserved ranges shown, overlap pre-check with
  server still authoritative), verification panel that states limits
  ("identity ≠ ownership"), related listings, restricted tombstone UI.
- **Seller journey:** `/sell` explainer + `/sell/new` guided wizard
  (asset → offer → media intent → submit) and `/seller` dashboard with stats
  and lifecycle actions. **Customer workspace** rebuilt with saved/recent
  sections. **Ops** gained a reports queue (review/dismiss/hide, audited).
- **Accessibility:** labels on every input, described hints, focus-visible
  styles, semantic landmarks, skip link, live regions via toasts.

## 6. What was improved — Increment C: Mobile (this commit)

- Explore: EN/SW toggle (SecureStore-persisted), sort chips (newest/price),
  localized empty/error states with retry, a11y labels/states.
- Detail: save toggle, report (native Alert), availability ranges displayed,
  view recording, localized copy, live-region feedback.
- Account: saved-listings section, localized bookings/sign-out.
- Mobile API client: availability, save/unsave, saved, report, recordView.

## 7. Security improvements (summary)

Sanitized errors · security headers + body caps · participant & ownership
authorization on every sensitive read (Scenario G now tested) · public
tombstone for non-published listings · seller-party conversation membership ·
upload-intent quarantine with type/size validation · ops reports audited ·
verification queue gated. No existing control was weakened; the dev auth
adapter remains disabled in production builds.

## 8. Performance improvements

Search rewritten from load-all+N+1 to batched queries with SQL-side filtering
and post-sort pagination; media covers batched; suggestions debounced (180ms);
images lazy-loaded; no private data cached. **Not yet measured** under load —
p95 targets (§13.1) need a staging benchmark (see §11).

## 9. Database changes

- Migration `0001_supreme_vin_gonzales`: additive `listing_views` table +
  `listing_media.processing_state/uploaded_by/declared_*` columns. No
  destructive changes; existing data unaffected; rollback = drop new table/cols.

## 10. Tests executed

| Suite | Before | After |
|---|---|---|
| Domain unit | 34 ✅ | 34 ✅ |
| DB invariants (embedded Postgres) | 5 ✅ | 5 ✅ |
| API HTTP integration | 10 ✅ | **21 ✅** (search v2, suggestions, availability, save/recents, report, media-intent refusal, IDOR 404, error-sanitization) |
| Mobile unit | 2 ✅ | 2 ✅ |
| Web lint/typecheck | ✅ | ✅ (fixed `next lint` removal → ESLint; resolved setState-in-effect properly) |
| Bubbly Preview (manual E2E) | homepage/search/booking | + SW rendering, vehicle filters, detail gallery/chips/save/report, availability, seller/ops surfaces |

Scenarios mapped: A (register→search→book→status) ✅ via API+Preview;
B (seller creates→submits→publishes) ✅ API + wizard UI (photo upload itself is
storage-adapter pending, §11); C (land enquiry+viewing) ✅ API;
D (double-booking conflict) ✅; E (admin review/report/audit) ✅;
F (duplicate webhook) ✅; G (stranger denied) ✅ new tests;
H (slow-mobile) 🔶 responsive verified; true throttled-network QA pending.

## 11. Implemented vs partial vs blocked

**Implemented & tested:** error sanitization, headers, conversation fix,
IDOR checks, tombstone, search v2 + suggestions, availability, saved/recents,
reports (file + ops queue), media intents, seller stats/dashboard, i18n EN/SW,
design system, toasts/skeletons, mobile parity features above.

**Implemented, lightly tested:** seller wizard media step (intent issued;
direct-to-R2 upload needs storage adapter), mobile screens (typecheck + unit
tests; no device run), gallery (no seeded approved media yet).

**Partially implemented:** search ranking is heuristic (title-first, then
recency) — no FTS/trigram indexes yet (ADR-006, lands with data volume);
notifications are in-app only (email/SMS/push providers pending ADR-008);
media processing worker handles signature checks, scanning vendor pending
(ADR-009); i18n covers web/mobile UI strings, seller-generated content stays
in the seller's language by design (§10.4).

**Blocked on external decisions (unchanged, by SPEC design):**
ADR-001 region benchmark · ADR-002 production IdP (dev adapter is interim) ·
ADR-003 real payment provider + merchant model (sandbox only; **no real money
moves**) · ADR-004 fee model (0 bps) · ADR-005 verification SOPs ·
ADR-007 queue vendor (DB outbox works regardless) · ADR-010 legal entity.

## 12. Deployment steps still required

1. Approve Render + Vercel CLI sign-ins (Neon + GitHub done).
2. Accept ADR-001 (region benchmark from EA networks) → provision Neon →
   set `DATABASE_URL`/`DIRECT_URL` as platform secrets.
3. Push: GitHub repo exists (`zuhurakareem44-glitch/spacecadet`); Render
   blueprint in `infrastructure/render/render.yaml` (replace region placeholder).
4. Vercel: connect repo, set `NEXT_PUBLIC_API_BASE_URL`, pin function region
   near the API (ADR-001). EAS: build preview APK for device QA.

## 13. Risks needing human review

- **Legal/financial:** payment collection model + land/property advertising
  rules need TZ counsel before production enablement (§10.5). Nothing here
  claims compliance.
- **Auth:** production IdP choice affects fraud/OTP economics in TZ (§6.1).
- **Trust claims in copy:** verification wording reviewed against TRU-003/004;
  ops SOPs (ADR-005) must ratify before badges ship publicly.
- **Performance:** search/list p95 under real Mwanza network conditions is
  unmeasured; budget for a load test before launch (§20.5).
- **Pen test + restore drill** (§20.4) remain launch gates — not yet performed.

*Bottom line: the foundation was sound; the enhancement pass fixed a broken
seller loop, closed IDOR/error-leak holes, rebuilt discovery properly, and
made the product feel coherent — without inventing payments, identities, or
legal claims that the business hasn't approved yet.*
