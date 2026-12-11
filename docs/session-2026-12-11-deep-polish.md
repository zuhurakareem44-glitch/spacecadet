# Session notes: deep product polish (2026-12-11)

Scope: header/navigation fixes, lighter contrast, organization creation and
listing linkage end to end, category-specific seller specifications, copy
cleanup, premium footer, motion system, Android parity, tests and
documentation. The work builds on the design-transformation session that
preceded it (shared tokens in `apps/web/app/globals.css` and
`apps/mobile/lib/theme.ts`).

## 1. Header overflow, root causes and fixes

Audit of `apps/web/components/Header.tsx` found three compounding causes:

- The centre category nav was `mx-auto hidden lg:flex` with no `min-w-0` or
  `flex-1`, so at laptop widths it competed with the right cluster for
  space and could push it past the viewport edge.
- The account button showed the user's first name with `max-w-24`, but the
  parent flex row had no `min-w-0`/`shrink-0` discipline, so on phones the
  wordmark and the language toggle squeezed each other.
- The account dropdown could open but never closed on outside click,
  Escape, resize, or navigation.

Fixes applied:

- Centre nav is now `min-w-0 flex-1 justify-center` with tighter padding at
  `lg` and normal padding at `xl`.
- The right cluster is `shrink-0`; the avatar button is capped at
  `max-w-[9.5rem]` (11rem from `sm`) with truncation.
- On phones (<640px) the header shows the logo mark only; the full
  wordmark returns from `sm` up. Verified by element coordinates at 390px:
  home link x=12 w=34, language toggle x=152, avatar ends at x=361 inside a
  390px viewport.
- The dropdown is right-aligned to its trigger, clamped to
  `calc(100vw - 1.5rem)`, closes on outside click, Escape (returning focus
  to the trigger), resize, and route change, and carries `role="menu"` /
  `aria-haspopup` / `aria-expanded` semantics.
- Route-change closing uses React's render-time state adjustment instead
  of an effect, which also keeps the ESLint `set-state-in-effect` rule
  quiet.

## 2. Lighter visual contrast

- Page background moved from `neutral-25` to white; separation now comes
  from hairline borders and whitespace.
- Cards lost their default shadow (border only); hover uses `shadow-sm`
  and a 1px lift instead of the previous `shadow-md` plus 2px lift.
- Inputs use `neutral-200` borders at rest, darkening on hover, with the
  blue focus ring reserved for `:focus-visible`.
- Icon buttons dropped from `shadow-sm` to `shadow-xs` at rest.
- Footer sits on `neutral-50` so it reads as a quiet closing band rather
  than another white card.

## 3. Organization creation and listing linkage

Root causes found in the API layer:

1. `AuthService` resolved principal memberships only from an in-memory
   `membershipStore`. Organizations created through `POST /organizations`
   wrote `party_memberships` rows that were never read back into the
   principal, so a newly created organization could not be selected for
   asset/listing creation until the process restarted.
2. There was no individual party per user, so a seller without an
   organization had nothing valid to list as, even though the brief
   requires individual listing to keep working.
3. The web form read memberships from `/auth/me` and displayed truncated
   UUIDs as names, and offered no way to create an organization.

Changes:

- `apps/api/src/auth/auth.service.ts`: persisted memberships are loaded
  from `party_memberships` on every principal resolution and merged with
  in-memory grants. `ensurePersonalParty()` lazily creates (once per user)
  an individual party plus an owner membership, cached in-process; if the
  embedded dev database has no migrations applied it falls back to an
  in-memory id so dev tests keep working.
- `apps/api/src/parties/*`: new `GET /organizations/me/personal` endpoint;
  `GET /organizations` now returns names for every active membership,
  including the personal party.
- `apps/web/lib/api.ts`: `myOrganizations`, `personalParty`,
  `createOrganization`, `createAsset` clients.
- `apps/web/components/OrganizationForm.tsx`: inline create form. It is a
  `div`, not a `<form>`, because it is embedded inside the listing form
  and nested forms are invalid HTML (this caused a hydration error during
  verification and was fixed). On success the new party is appended to
  the list immediately and pre-selected, no logout or refresh required.
- `apps/web/app/sell/new/page.tsx`: step 0 is now a radio-card party
  picker (personal account or any organization) with the inline org form.
- `apps/web/app/seller/page.tsx`: a "You are listing as" section listing
  represented parties, with the same inline create form.
- `apps/mobile/app/account.tsx`: matching parties section and inline
  organization creation with 52dp controls; API additions in
  `apps/mobile/lib/api.ts`.
- `apps/api/src/listings/listings.service.ts`: `getListing` now includes a
  `seller` summary (id, kind, displayName, countryCode) resolved from the
  represented party. The public detail page renders a "Listed by" block
  with an Organization badge for organizations. No contact details are
  exposed; sharing stays consent-gated through enquiries.

Permission enforcement is unchanged and server-side: asset creation and
listing creation both require an active membership in the represented
party, and listing/offer mutations require the domain permission
catalogue entries.

## 4. Category-specific specifications

One catalogue (`apps/web/lib/listingSpecs.ts`) now drives the seller form,
the API payload, validation, and the public specification sheet:

- Stays (20 fields), residential property (15), commercial property (12),
  land (13, with areaValue + unit and server-side normalization to sqm),
  vehicles (17), equipment (13), other (1).
- Required fields are marked; optional fields sit behind an "Add more
  details" disclosure; tag fields (amenities, utilities, security) are
  toggle pills; numbers carry units (sqm, km, cc, nights).
- Validation runs on the client before any draft is created and again on
  the server: `apps/api/src/assets/assets.controller.ts` defines a zod
  schema per asset type. Two bugs were found and fixed here:
  - The schemas were joined in a `z.union`, and zod strips unknown keys by
    default, so the first matching variant silently dropped every other
    type's fields. All five schemas are now `.passthrough()`, and the
    service picks only the columns for the asset type.
  - The parking tri-state (`yes/no/not_sure`) is converted to the boolean
    column server-side.
- Persistence: typed detail tables gained columns (migration
  `packages/database/migrations/0002_asset_specs.sql`, journal entry idx
  2). The embedded dev database applies all `*.sql` files in order, and
  the production migrator (`packages/database/src/migrate.ts`) applies
  the journal in order. No destructive changes; all new columns nullable
  or defaulted.
- Public display: `specRows()` renders labelled rows under "Specifications
  from the seller" with an explicit note that SpaceCadet has not verified
  them. Listing cards keep the compact chips via the same catalogue.

Flow note: step 0 collects party, category, title and description; the
Details step validates before the draft is created, so a bad form never
leaves an orphan draft. Draft editing of specifications after creation
is not supported by the current API (there is no update-details endpoint);
this is a documented limitation below.

## 5. Copy and punctuation

- Homepage priority block rewrote the hero sub-headline and removed
  decorative em dashes from user-facing strings across `app/sell`,
  `app/space`, `app/listings`, `app/login`, `app/ops`, `app/page`, and
  `app/layout` metadata (separators became periods or commas). remaining
  `—` characters are in code comments, CSS comments, and the empty-value
  placeholder `—` on the detail page, which is a typographic placeholder,
  not prose punctuation.
- The "How SpaceCadet works" section is now an editorial numbered list
  instead of three identical cards, the seller CTA lost its full-bleed
  gradient band, and the hero lost its decorative blobs and gradient top
  bar. Layout variation: categories remain cards (they are navigation),
  listings are image cards, how-it-works is a list, the seller band is a
  bordered band.
- `lib/i18n.ts` hero copy rewritten in both languages without dashes.

## 6. Footer

`apps/web/components/Footer.tsx` replaces the one-line footer: brand block
with a one-line description and location/language line, then five link
columns (Explore, Company, For sellers, Support, Legal) and a legal row
with copyright, the price-unit promise, and the launch note. Every link
resolves to a real page: category filters, `/sell`, `/sell/new`, `/seller`,
`/#how-it-works`, `/help#about|#safety|#faq|#contact`, and
`/legal#terms|#privacy|#cookies`. The two new pages (`app/help`,
`app/legal`) describe only behaviour the product implements today and say
plainly that full legal terms are pending counsel review. No careers,
social, or currency-selector links were added because those pages and
features do not exist; inventing them would create dead links.

## 7. Motion

A small tokenised system in `globals.css`, no new dependencies:

- Tokens: `--sc-ease-out`, `--sc-ease-in-out`, `--sc-dur-fast` (140ms),
  `--sc-dur-base` (220ms), `--sc-dur-page` (320ms).
- `.sc-page-in` on `<main>` (fade/rise on navigation), `.sc-stagger` for
  the category grid and listing grids (40ms steps, capped at 240ms),
  `.sc-menu-in` for the account dropdown and report dialog,
  `.sc-step-in` for listing-flow steps, `.sc-img-in` for gallery image
  changes, press feedback via `:active` scale on buttons and icon buttons.
- Everything is disabled under `prefers-reduced-motion`, and durations
  stay within designprofile §12.4 limits.

## 8. Android parity

- `apps/mobile/lib/api.ts`: organization endpoints.
- `apps/mobile/app/account.tsx`: parties section plus inline creation,
  using the shared theme tokens and the existing icon set (added
  `IconPlus`).
- Mobile typecheck passes. The Android app was not run on a device or
  emulator in this session; see limitations.

## 9. Tests

- New: `apps/api/test/organizations-specs.integration.test.ts` (8 tests)
  covering personal-party resolution, organization creation visibility
  under the same token, empty-name rejection, vehicle and land listing
  creation with persisted specifications (including acre normalization),
  foreign-party asset rejection (403), and seller mine-list contents.
- New: `apps/web/lib/listingSpecs.test.ts` (10 tests) covering required
  fields, numeric bounds, payload conversion, the parking boolean, land
  normalization, and spec-row rendering. Vitest was added as a web
  devDependency and a `test` script.
- Bug found by the new integration tests: the zod union stripped detail
  fields (fixed with `.passthrough()`, described in §4).
- Final runs: API suite 39/39; web unit tests 10/10; web production build,
  typecheck and lint clean; mobile, API, database and domain typechecks
  clean. Preview verification covered the homepage (desktop and mobile),
  footer, sign-in as the demo seller, the listing flow through the
  organization picker and Details validation, and the seller dashboard
  parties strip. The preview harness could not drive the native
  `<select>` for property type, so the final Details-to-publish walk was
  verified through the API integration tests instead (asset creation,
  listing creation, and public detail reads all asserted there).

## 10. Remaining limitations

- Editing specifications on an existing draft is not supported (no
  update-details endpoint exists); sellers create a new draft. Adding
  `PATCH /assets/:id/details` with an audit record is the natural next
  step.
- Full legal terms are pending counsel review; `/legal` summarises the
  rules the product already enforces.
- Careers, social links, and currency selection do not exist in the
  product and were deliberately not faked in the footer.
- The auth dev adapter remains available only outside production
  (`NODE_ENV=production` disables it) pending the ADR-002 identity
  provider; memberships now persist in the database, but dev account
  credentials still live in the adapter's seed accounts.
- The Expo app was typechecked but not executed on a device or emulator
  in this session.
