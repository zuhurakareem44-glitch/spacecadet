# Session 2026-12-13 — Bug-fix batch (poster 404, cancel bookings, admin approvals, APK completeness)

Reported issues, root causes (each reproduced before fixing), fixes, and the
evidence. Commits are batched per concern (see below); this doc lands with the
code it describes, per the repo rule in `PROGRESS.md`.

## 1. "404 image poster for a recommended listing inside a listing"

**Reproduction (live, before fix):** `GET /listings/:id/related` on the
production API returned listing objects with **no `coverObjectKey`** — only a
`media[]` array whose keys are web-relative paths
(`/catalogue/.../01-cover.jpg`). Any client resolving those keys against the
API origin got **404** (verified: web origin 200, API origin 404). Detail and
saved payloads had the same missing/gap shape; only search emitted
`coverObjectKey`, and even there it was a relative path.

**Root cause:** two cover contracts existed. Discovery search computed a
cover; listing detail/related/saved did not. Clients each had to guess the
origin (web vs API) — the mobile client guessed right for search and wrong
for everything else.

**Fix:** one server-side resolver — `apps/api/src/common/media.ts`
(`resolveMediaUrl` / `pickCoverUrl`):
- `/catalogue/*` keys resolve to the **web** origin
  (`WEB_PUBLIC_BASE_URL`, default the Vercel production alias);
- other keys resolve to `PUBLIC_MEDIA_BASE_URL` (object storage) when set,
  else the web origin; absolute URLs pass through; whitespace trimmed,
  slashes normalised;
- `coverObjectKey` (absolute, loadable) is now emitted on **every** listing
  payload: search, detail, related, saved, mine;
- every `media[]` row also carries a resolved absolute `url`.
Web `ListingCard`/`Gallery` consume `coverObjectKey`/`url` directly (key
fallback retained for older payloads).

**Evidence:** `apps/api/test/media-covers.integration.test.ts` (9 tests) —
fails against the old payloads (relative/missing), passes now. Live probes
re-run after deploy.

## 2. "A way to cancel bookings"

**Reproduction:** the endpoint existed (`POST /bookings/:id/cancel`) but no
UI on web or APK called it, and the service trusted a client-supplied
`by: 'customer'|'seller'` — any signed-in user could cancel a stranger's
booking as "the seller".

**Fix:**
- Server derives the side from ownership (customer / active seller-party /
  staff); strangers get the same 404 as booking reads (existence not
  disclosed); a contradictory `by` is rejected 400. Cancellable states stay
  enforced by the domain state machine.
- Web: Cancel booking (with confirm) on My SpaceCadet (`/space`) and on the
  seller dashboard (`/seller`, seller bookings list added).
- APK: Cancel booking (with confirm) on the new Activity tab.

**Evidence:** `apps/api/test/booking-cancel.integration.test.ts` (5 tests),
`packages/domain/src/booking-cancel.test.ts` (18 tests),
`apps/mobile/lib/api-contracts.test.ts` (cancel contract).

## 3. "New listings don't reach admin so they can be approved"

**Root cause (three breaks in one chain):**
1. `submit()` left listings in `submitted`; nothing listed them for staff
   and there was no approve endpoint — ops could only hide published ones.
2. The staff permission catalogue had `listing.moderate` but **no
   `listing.publish` grant for any staff role**, so even a hand-built
   approve call would 403.
3. The seller dashboard offered self-service "Publish" from
   submitted/under_review, bypassing review.

**Fix:**
- `submit()` now lands in the review queue (`submitted → under_review`)
  immediately.
- `GET /ops/listing-reviews` (staff: `moderation.review`) lists the queue,
  oldest first; `POST /ops/listings/:id/publish` (staff: `listing.publish`)
  approves + publishes; `POST /ops/listings/:id/reject` returns to draft
  with a reason. All audited via the existing transition audit path.
- `moderator` and `platform_administrator` staff roles gained
  `listing.publish` in `packages/domain/src/permissions.ts` (domain rebuilt
  — the API consumes `dist`, a stale build was why the first test run
  still 403'd).
- Seller self-publish from the queue → 403 "awaiting admin approval";
  seller dashboard shows an "Awaiting admin approval" badge instead of a
  Publish button; ops workspace gained a "Listing approvals" section with
  Approve & publish / Reject.

**Evidence:** `apps/api/test/admin-listing-reviews.integration.test.ts`
(5 tests). One pre-existing assertion in
`auth-upgrade.integration.test.ts` updated to the new queue contract
(403 + "awaiting admin approval" instead of the old 409 state-machine
fallthrough).

## 4. APK: onboarding, permissions, tabs, skeletons, messaging, recommendations, search sort

| Report | Was | Now |
|---|---|---|
| Proper onboarding | none — app opened straight into Explore | `app/onboarding.tsx`: 3 value pages + permission page, shown once (SecureStore flag, `lib/prefs.ts`), gated in `app/_layout.tsx` |
| Permissions on first launch | `android.permissions` = INTERNET only; no ask ever | `POST_NOTIFICATIONS` declared (`app.json`), `expo-notifications` plugin added; permission asked **in context** on the last onboarding page with Allow / Not now; remembered consent; also toggleable in Profile |
| Saved/Activity always open settings | BottomNav: saved, activity **and** profile all `router.push('/account')` | Real routes: `/saved` (list + unsave), `/activity` (bookings + cancel + recently viewed), `/account` = Profile only. Active-tab state derives from the real pathname |
| Messaging missing completely | no route, no API calls | `/messages` inbox + `/messages/[id]` thread: same `/conversations` contract as web — poll 4s, optimistic send with `clientMessageId`, mark-read, typing ping, blocked-state honesty. BottomNav gained a Messages tab with live unread badge |
| Proper skeletons | bare `ActivityIndicator` everywhere | `lib/Skeletons.tsx`: feed/detail/row/conversation/thread skeletons mirroring real cards, reduced-motion aware |
| Recommendations inside listings | absent | Detail fetches `GET /listings/:id/related` → "You may also like" rail; Explore gained a "Recommended for you" rail |
| Top section padding (newest) | hero crowded the search panel | hero `paddingBottom` + margin increased (`spacing.2xl`) |
| Price up/down buttons in search | sort chips existed but were buried | Explicit Newest / Price ↑ / Price ↓ buttons in the search section (toggle behaviour), EN/SW |

Detail also gained: full photo gallery over all approved media (was a
single cover), and enquiry now opens the created conversation in Messages
(previously promised a reply location that didn't exist in the app).

## 5. Tests (all new suites green)

| Suite | Tests | Covers |
|---|---|---|
| `apps/api/test/media-covers.integration.test.ts` | 9 | resolver unit + cover contract on search/detail/related/saved |
| `apps/api/test/booking-cancel.integration.test.ts` | 5 | customer cancel, wrong-side 400, stranger 404, double-cancel 409 |
| `apps/api/test/admin-listing-reviews.integration.test.ts` | 5 | queue visibility, seller 403, staff approve/reject, non-staff 403/401 |
| `packages/domain/src/booking-cancel.test.ts` | 18 | cancellable/terminal state matrix |
| `apps/web/lib/appDownload.test.ts` | 4 | APK download URL ↔ version lockstep |
| `apps/mobile/lib/api-contracts.test.ts` | 10 | mediaUri, price sorts, related, cancel, messaging surface |

Existing suites unchanged and green: API 92/92 (after the one contract
assertion update above), domain, web, mobile.

## 6. Commit batches (discipline for this fix)

1. `fix(api): absolute cover URLs on every listing payload` —
   `common/media.ts`, listings/discovery services, web card/gallery use.
2. `fix(bookings): ownership-derived cancel + UI on web and APK` —
   bookings service/controller, web `/space` + `/seller`, mobile Activity.
3. `fix(ops): admin listing approval queue end-to-end` — submit→queue,
   staff publish/reject endpoints + permission grant, ops UI, seller badge.
4. `feat(mobile): onboarding, permissions, tabs, messaging, skeletons,
   recommendations` — the APK batch (version 0.1.6).
5. `test: regression suites for the 2026-12-13 fix batch` — the suites
   above + docs (this file, PROGRESS.md rows).

## 7. Deliberately not done / honest limits

- **Push notifications are permission-only** in this batch: the consent ask
  and toggle ship now; actual APNs/FCM delivery needs the production push
  credentials decision (ADR-002 IdP). The app does not pretend otherwise.
- Uploaded (non-catalogue) media still needs object storage
  (`PUBLIC_MEDIA_BASE_URL`) to be displayable — unchanged behaviour, now
  resolved through the same single resolver.
- The web `ListingCard` still reads `coverObjectKey` defensively via cast;
  typed properly in the API client interfaces in this batch.

## 8. Release

- Mobile `0.1.3 → 0.1.6` (semver bump for the feature batch), 
  `apps/web/lib/appDownload.ts` bumped in lockstep.
- APK built by `.github/workflows/release-apk.yml` on tag `v0.1.6`;
  the site's `/download` button resolves
  `.../releases/download/v0.1.6/spacecadet-v0.1.6-arm64.apk` from the one
  config file. Verified live after the release publishes.
