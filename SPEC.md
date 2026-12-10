# SpaceCadet — Product & Technical Specification

**Document:** `SPEC.md`  
**Product:** SpaceCadet  
**Version:** 1.0 (architecture and product baseline)  
**Status:** Draft for product, engineering, operations and legal review  
**Date:** 10 December 2026  
**Initial operational market:** Mwanza, Tanzania  
**Target region:** East Africa  
**Primary clients:** Responsive web application, Progressive Web App (PWA), Android application (APK for controlled distribution; AAB for Google Play)

> **Purpose.** This document defines what SpaceCadet is intended to do, the domain model that must support it, the technical architecture, operational controls, deployment approach and launch acceptance criteria. It is the baseline for implementation planning. It is not a substitute for country-specific legal advice, payment-provider approval, security review or measured infrastructure testing.

---

## 1. Executive summary

SpaceCadet is a regional asset marketplace where individuals and businesses can discover, advertise, rent, lease, buy and sell valuable assets. Initial categories include accommodation, residential and commercial property, land, vehicles and equipment. The platform launches operationally in Mwanza, Tanzania, but must not be structurally hardcoded to one city or country.

SpaceCadet is **not simply an Airbnb clone**. It combines two transaction models:

1. **Managed transactions** for inventory where the platform can standardize availability, reservation, payment collection and cancellation rules. Initial candidates are short-stay accommodation and selected vehicle/equipment rentals.
2. **Lead- and deal-facilitated transactions** for high-value or legally sensitive assets such as land, property sales, long-term leases and vehicle sales. The platform supports discovery, enquiries, viewings, offers, negotiation records and verified service-provider referrals. It does not represent a listing as legally cleared or hold purchase funds by default.

The system has three main experiences:

- **Explore SpaceCadet:** public marketplace discovery and listing pages.
- **My SpaceCadet:** customer, seller, agent and business workspace.
- **SpaceCadet Operations:** restricted internal administration, moderation, verification and support tools.

A web application and Android application use the same backend API, identity model, database, listing rules and transaction services. A listing created on one channel is visible on the other according to its publication and visibility state.

### 1.1 Product promise

**Find it. Rent it. Buy it. Sell it.**

SpaceCadet helps people find assets and helps asset owners reach customers through a trusted, searchable, locally relevant marketplace.

### 1.2 Product principles

1. **One marketplace, multiple asset domains.** Reuse shared infrastructure, but do not force land, accommodation, cars and machinery into identical forms or workflows.
2. **Asset is not listing.** A physical or legal asset, its owner, its advertisement, its commercial offer and its transaction are separate concepts.
3. **Trust claims must be precise.** Identity verification is not proof of ownership. A document review is not a legal title guarantee. Every badge must state what was actually checked.
4. **Financial correctness before convenience.** Booking holds, payment callbacks, refunds and settlements must be idempotent, auditable and reconcilable.
5. **Country-aware, not country-hardcoded.** Currency, location hierarchy, payment rails, legal documents, taxes, languages and policy requirements are configurable by country.
6. **Mobile-first and low-bandwidth tolerant.** The experience must work on ordinary Android devices and constrained mobile networks.
7. **A modular monolith before microservices.** Maintain clear internal boundaries and independently testable modules; do not introduce distributed services without a demonstrated need.
8. **No hidden custody of customer funds.** SpaceCadet must not operate an escrow, wallet or stored-value product until provider, legal and operational approvals explicitly permit it.
9. **Operationally observable.** Important business actions, payment events, verification decisions and administrative changes must be traceable.
10. **No fake marketplace liquidity.** Search results, availability, badges, ratings and listing states must accurately reflect source data.

---

## 2. Goals, non-goals and success measures

### 2.1 Goals

- Provide a unified marketplace for multiple asset categories.
- Support individuals, professional agents, dealers, property managers and registered businesses.
- Support rental bookings where inventory and availability can be controlled.
- Support enquiry-led purchases, leases and other negotiated deals.
- Make location a first-class search dimension, including map-based discovery and land geometry where appropriate.
- Support TZS at launch and a configurable set of East African currencies as markets are activated.
- Provide a responsive web experience, PWA capability and native Android distribution.
- Establish reliable moderation, reporting, verification and dispute workflows.
- Support regional growth without creating a separate application for each country.

### 2.2 Non-goals for the first release

- A general-purpose social network or public user feed.
- A full property-management ERP, accounting package or dealership management system.
- Automated legal conveyancing, title certification or land-survey certification.
- SpaceCadet acting as a bank, escrow provider, wallet issuer or deposit custodian.
- A peer-to-peer credit, lending, insurance or investment product.
- Multi-region active-active database writes.
- A microservices architecture.
- A requirement to launch every country and every category on the same date.
- iOS release as a launch blocker. The mobile codebase should not unnecessarily prevent later iOS support, but Android is the initial mobile deliverable.

### 2.3 Success measures

Measure marketplace health, not only downloads.

**Supply**
- Number of active, published listings by category, country and locality.
- Percentage of listings with complete required attributes and usable images.
- Seller verification completion rate.
- Listing freshness and stale-listing rate.

**Demand**
- Search-to-listing-view rate.
- Listing-view-to-enquiry rate.
- Listing-view-to-booking conversion for bookable inventory.
- Search-with-no-results rate by category and locality.
- Repeat visitor and returning customer rates.

**Trust and transactions**
- Confirmed booking completion rate.
- Cancellation, no-show, refund and dispute rates.
- Median seller response time.
- Fraud reports per 1,000 active listings.
- Verification review time and reversal rate.
- Payment reconciliation exceptions and unresolved age.

**Technical health**
- API availability and latency by endpoint class.
- Search latency and error rates.
- Media upload success rate.
- Queue lag and retry/dead-letter counts.
- Crash-free Android sessions.
- Recovery-test results.

Targets must be baselined in the pilot. Launch gates are in section 20.

---

## 3. Customers, actors and permissions

### 3.1 Primary actors

| Actor | Description | Typical capabilities |
|---|---|---|
| Visitor | Unauthenticated browser/app user | Browse, search, view public listings, share listing URLs |
| Customer | Registered buyer/renter | Save listings, enquire, message, book, submit offers, manage transactions |
| Individual seller | Person advertising an asset | Create listings for assets they own or are authorized to represent |
| Business owner | Organization administrator | Manage organization profile, team, assets, listings, enquiries and business settings |
| Organization member | Employee or contractor | Permissions limited by organization role and assigned resources |
| Agent/broker | Authorized representative | Manage assigned assets/listings and communicate with customers within granted authority |
| Host/property manager | Manages accommodation or rental inventory | Availability, rates, reservations, check-in instructions and service issues |
| Dealer/fleet operator | Manages multiple vehicles or equipment items | Bulk import/edit, inventory status, enquiries and rental availability |
| Verification reviewer | Internal or contracted reviewer | Review identity, seller authority, asset evidence and verification cases |
| Moderator | Internal trust-and-safety operator | Review reports, hide listings, restrict accounts and record decisions |
| Support agent | Customer support | View permitted customer/transaction context and manage support cases |
| Finance operator | Authorized finance staff | Reconcile payments/refunds/settlements and review finance reports |
| Platform administrator | Highest-privilege operator | Manage roles, policy configuration and platform settings; actions audited |

### 3.2 Authorization requirements

- Authentication and authorization are separate controls.
- Enforce authorization on the API for every resource and action. UI hiding is not security.
- A user can belong to multiple organizations.
- Organization roles are scoped to an organization; membership in one organization grants no access to another.
- Resource-level assignments may further restrict access to a subset of organization listings or assets.
- Administrative privileges must be separate from ordinary seller/customer roles.
- Administrative accounts require MFA and stronger session controls.
- Support and verification staff receive least-privilege access to private documents and sensitive fields.
- All sensitive administrative reads and changes must be auditable, including document access.
- No public API response may expose private identity, ownership or legal documents.

### 3.3 Initial role model

Organization roles should be configurable from a controlled permission catalogue, not embedded as arbitrary booleans in frontend code. Suggested roles: `owner`, `admin`, `listing_manager`, `booking_manager`, `finance_viewer`, `support_viewer`, `agent` and `member`.

Individual users may act as customers and sellers without maintaining separate accounts. Role context must be explicit in the UI so users understand which organization they are acting for.

---

## 4. Marketplace taxonomy and transaction model

### 4.1 Initial categories

| Category | Example assets | Primary transaction path | Initial capability |
|---|---|---|---|
| Stays | Rooms, guesthouses, serviced apartments, holiday homes | Nightly/weekly booking | Managed booking for approved inventory |
| Residential property | Houses, apartments, flats | Long-term rent or sale; some short stays | Enquiry/viewing/offer; booking only where configured |
| Commercial property | Offices, shops, warehouses, hospitality premises | Rent, lease or sale | Enquiry/viewing/offer |
| Land | Residential plots, agricultural land, commercial plots | Sale or lease | Enquiry/viewing/due-diligence workflow |
| Vehicles | Cars, vans, motorcycles, trucks | Rental or sale | Rental booking for approved suppliers; sale enquiry |
| Equipment | Construction, agricultural, industrial and event equipment | Rental or sale | Enquiry; managed rental only for approved suppliers |
| Other assets | Approved future asset types | Category-specific | Disabled until a defined workflow and trust policy exist |

The category tree and category-specific fields must be data/configuration driven where practical. Do not let category names become hardcoded business logic scattered across clients.

### 4.2 Transaction paths

**A. Managed booking**
- Used only when a listing has configured availability, pricing and a responsible booking operator.
- Customer selects dates/duration and any required options.
- Platform creates a time-limited hold under concurrency control.
- Customer completes an approved payment flow or a permitted pay-later flow.
- Booking is confirmed only when the configured confirmation rules are satisfied.
- Cancellation, change, refund, no-show and completion states are explicit.

**B. Enquiry and deal facilitation**
- Used for sales, land, long-term leases and negotiated high-value transactions.
- Customer submits an enquiry, requests a viewing or makes an offer.
- Seller/authorized agent responds and records negotiation milestones.
- Accepted terms create a deal record; acceptance does not mean legal completion or funds settlement.
- The platform may record customer-reported completion and request feedback.
- Payment, conveyancing and ownership transfer remain outside SpaceCadet unless a separately approved service is introduced.

**C. Lead-only listing**
- A listing may support direct contact or an enquiry without SpaceCadet processing funds.
- The UI must clearly disclose when the transaction is between customer and seller outside the platform.
- SpaceCadet must not describe an off-platform transaction as protected or guaranteed by SpaceCadet.

### 4.3 Hybrid model boundary

Every offer must declare its transaction mode:

- `managed_booking`
- `enquiry_only`
- `offer_and_deal`
- `external_transaction`

The mode controls which features are available. A category default is only a default; the actual listing/offer configuration and the seller's approval determine what is enabled.

---

## 5. Core domain model

This is the most important design section. The implementation must preserve the distinctions below.

### 5.1 Core concepts

1. **Party:** an individual or organization that can own, manage, represent or transact around assets.
2. **User:** an authenticated person using SpaceCadet. A user may be associated with multiple parties/organizations.
3. **Asset:** the real-world item, property, parcel, vehicle, unit or equipment being represented.
4. **Asset relationship:** a parent-child or related-asset link, such as building → apartment, land parcel → subdivided plot, or fleet → vehicle grouping.
5. **Asset ownership/authority:** records who owns an asset or who is authorized to act for its owner. This is not inferred from the account that created a listing.
6. **Listing:** the public-facing advertisement describing an asset and inviting a particular kind of customer action.
7. **Offer:** the commercial terms made available through a listing, such as sale price, monthly rent, nightly rate or hourly equipment rental.
8. **Inventory unit:** an independently reservable physical unit. In v1, each bookable vehicle, apartment, room or machine is represented by an individual asset/unit. Bulk import and bulk editing are supported; pooled anonymous inventory is not required for initial launch.
9. **Enquiry/lead:** a customer's expression of interest.
10. **Viewing/inspection:** a scheduled physical or remote appointment.
11. **Negotiation offer:** a buyer/renter's proposed terms in response to an offer. This is distinct from the seller's published commercial offer.
12. **Deal:** a record of an accepted or progressing agreement between parties. A deal does not itself prove payment or legal transfer.
13. **Booking:** a time-bound reservation of a rentable asset/unit.
14. **Payment:** an instruction and provider interaction to collect or return money.
15. **Ledger entry:** an immutable accounting record of a financial event recognized by SpaceCadet.
16. **Verification case:** a review process for a specific claim, person, organization, asset or listing.

### 5.2 Asset model

Use a common `assets` root table with subtype/detail tables. Each asset has a stable internal ID and an asset type. A child asset can reference a parent asset where real-world hierarchy exists.

Examples:
- A building is an asset; each individually rentable apartment is a child asset.
- A parcel of land is an asset; subdivisions are child assets with their own boundaries and records.
- A vehicle is an individual asset.
- A piece of equipment is an individual asset.
- A room may be a child asset under a guesthouse or accommodation property where individual availability is required.

The system must not use a polymorphic `subject_type + subject_id` reference without enforceable referential integrity for core relationships. Typed detail tables must have foreign keys to `assets` and a uniqueness rule ensuring one subtype record per asset where applicable.

An asset may have multiple listings/offers over time and, where policy allows, concurrent distinct offers (for example sale and rental). A listing is not the asset itself.

### 5.3 Listing and offer model

A listing is a publishable advertisement for one asset or independently marketable unit. In v1:
- Each listing references one asset.
- One asset may have multiple listings/offer modes if policy permits.
- Listings can be drafted, submitted, under review, published, paused, rejected, expired, sold, rented or archived.
- Offers hold commercial terms separately from descriptive listing content.
- A listing can contain one or more offer records, but each offer has one clearly defined transaction mode, currency, amount, price unit and validity period.
- Price history must be auditable; edits to price and terms record actor and timestamp.

The platform must support bulk asset and listing import for professional operators. Bulk import must validate rows, report errors and never silently publish unverified records.

### 5.4 Inventory strategy

V1 models bookable units individually. A dealership with 100 cars can import 100 assets/listings using templates and bulk actions. A property manager with 500 apartments can import 500 unit assets associated with buildings. This is intentionally simpler and maintains correct per-unit state.

Grouped/fleet listing, pooled inventory and automatic assignment of one unit from a pool are future capabilities requiring a dedicated domain design. Do not simulate pooled inventory by putting a quantity field on a single listing and then pretending it represents independent assets.

### 5.5 High-level entity relationship

```mermaid
erDiagram
  USERS ||--o{ PARTY_MEMBERSHIPS : belongs_to
  PARTIES ||--o{ PARTY_MEMBERSHIPS : has
  PARTIES ||--o{ ASSET_PARTIES : owns_or_represents
  ASSETS ||--o{ ASSET_PARTIES : associated_with
  ASSETS ||--o{ ASSETS : parent_of
  ASSETS ||--o{ LISTINGS : advertised_by
  LISTINGS ||--o{ LISTING_OFFERS : has
  LISTINGS ||--o{ LISTING_MEDIA : displays
  LISTING_OFFERS ||--o{ ENQUIRIES : receives
  ENQUIRIES ||--o{ VIEWINGS : schedules
  ENQUIRIES ||--o{ NEGOTIATION_OFFERS : contains
  NEGOTIATION_OFFERS ||--o| DEALS : may_create
  LISTING_OFFERS ||--o{ BOOKINGS : reserves
  BOOKINGS ||--o{ PAYMENT_INTENTS : may_require
  PAYMENT_INTENTS ||--o{ PAYMENT_ATTEMPTS : attempts
  PAYMENT_ATTEMPTS ||--o{ PROVIDER_EVENTS : receives
  PAYMENT_INTENTS ||--o{ JOURNAL_ENTRIES : records
  ASSETS ||--o{ VERIFICATION_CASES : reviewed_in
  PARTIES ||--o{ VERIFICATION_CASES : reviewed_in
```

The diagram is conceptual; implementation must add explicit constraints, lifecycle tables and audit references.

---

## 6. Functional requirements

Requirements are assigned IDs to support backlog traceability and acceptance testing.

### 6.1 Accounts and identity

- **ID-001:** Users can register and authenticate using approved methods selected for the launch country.
- **ID-002:** A user can act as a customer and seller using one account.
- **ID-003:** Users can create or join an organization subject to invitation and verification rules.
- **ID-004:** Organization owners can invite, suspend and remove members and grant scoped roles.
- **ID-005:** Users can manage name, contact details, preferred language, country and notification preferences.
- **ID-006:** Phone numbers must be stored in normalized international format; country calling code must not be inferred solely from the UI locale.
- **ID-007:** Sensitive account actions require reauthentication or an equivalent step-up control.
- **ID-008:** Account recovery must not rely on insecure knowledge-based questions.
- **ID-009:** Login, OTP, registration and password-reset endpoints must be rate-limited and abuse-monitored.
- **ID-010:** Account suspension, deletion request and retention exceptions must be supported and auditable.

Identity-provider selection is a pre-production decision. The selected provider must support web and Android, OIDC/OAuth-compatible integration or a secure equivalent, account linking, recovery, MFA for staff and a viable phone-verification route in each launch country. Do not build an ad hoc password/OTP system without a separate security review.

### 6.2 Marketplace discovery

- **MKT-001:** Visitors can browse public categories and listings without signing in.
- **MKT-002:** Search supports keyword, category, transaction mode, price range, location, distance and category-specific filters.
- **MKT-003:** Map and list views show the same eligible search result set.
- **MKT-004:** Search results do not expose exact sensitive addresses where the seller has selected approximate/public location.
- **MKT-005:** Search results display currency and price unit clearly (for example per night, per month, per acre or total sale price).
- **MKT-006:** Listings can be sorted by relevance, recency, price and distance where the input data supports it.
- **MKT-007:** Search must distinguish active, paused, expired, sold, rented and unavailable records; non-public states must not appear as available inventory.
- **MKT-008:** Customers can save/unsave listings and share public listing URLs.
- **MKT-009:** Public listing pages must be indexable where appropriate and include canonical URLs, structured metadata and social sharing previews.
- **MKT-010:** Search analytics must record aggregate query and conversion events without logging unnecessary personal data.

Initial search implementation should use PostgreSQL full-text/trigram capabilities and PostGIS for geographic filters. A dedicated search engine is a later optimization, not a launch dependency. Search provider changes must not change the domain model or public API semantics.

### 6.3 Listing management

- **LST-001:** Authorized sellers can create, save as draft, edit, preview, submit, pause and archive listings.
- **LST-002:** Required fields vary by asset category and transaction mode.
- **LST-003:** A listing cannot be published until required fields, media checks and applicable review requirements pass.
- **LST-004:** Listing owner and represented party are explicit; the creator is not automatically treated as the owner.
- **LST-005:** Sellers can upload multiple images, reorder them, select a cover image and remove media subject to audit/retention rules.
- **LST-006:** Listings can carry location coordinates and, for land, boundary geometry where supplied and appropriately reviewed.
- **LST-007:** Listings record country, administrative locality, language, currency and time zone context.
- **LST-008:** Price and important term changes are versioned and traceable.
- **LST-009:** Listing templates and bulk import/edit are available to approved business accounts.
- **LST-010:** Sellers receive reminders to refresh availability and confirm listing accuracy.
- **LST-011:** Listing report, moderation hold, rejection reason and appeal are supported.
- **LST-012:** Duplicate/similar listing detection may flag for human review but must not automatically accuse a seller of fraud.

### 6.4 Category-specific listing fields

The exact required fields are versioned by category and country. Initial examples:

**Accommodation**
- Unit/property type, guest capacity, bedrooms, beds, bathrooms, amenities, house rules, check-in/out policy, cancellation policy, minimum/maximum stay, available services and location precision.
- Nightly/weekly/monthly rate, cleaning/service fees where applicable, taxes/charges display, and availability calendar.

**Residential/commercial property**
- Property type, floor area, plot area where relevant, rooms, facilities, condition, furnished/unfurnished, access/parking, lease/sale intent, deposit, lease term, and viewing details.

**Land**
- Land use/designation as represented by the seller, parcel/plot size and unit, boundary polygon if available, access road, nearby landmarks/utilities, terrain/use notes, asking price, lease/sale terms, survey/document evidence status and viewing requirements.
- Seller-entered land attributes must be labelled as claims until verified. Document review status and legal status are separate fields.

**Vehicles**
- Make, model, trim, year, body type, registration status, mileage, transmission, fuel/energy, passenger capacity, condition, photos, rental/sale mode, delivery/service area and insurance/driver conditions where applicable.
- Sensitive registration or chassis identifiers must not be publicly exposed.

**Equipment**
- Equipment type, make/model, capacity/specifications, condition, required operator, delivery options, rental unit, availability and safety/use requirements.

### 6.5 Enquiries, messaging and viewings

- **CRM-001:** A customer can create an enquiry against a published offer.
- **CRM-002:** Enquiries are assigned to the listing's responsible party/organization.
- **CRM-003:** An enquiry has a status and response history.
- **CRM-004:** Customer and seller can communicate within an associated conversation.
- **CRM-005:** Conversations are access-controlled to participants and authorized support staff.
- **CRM-006:** Contact details are not automatically exposed to every user; disclosure follows product policy and customer consent.
- **CRM-007:** Customers can request a viewing/inspection with available appointment options or proposed times.
- **CRM-008:** Viewing confirmation, reschedule, cancellation and completion are recorded.
- **CRM-009:** Users can report abusive messages or suspicious behaviour.
- **CRM-010:** The platform can apply anti-spam limits to new enquiries and messages.

### 6.6 Offers and deals

- **DEAL-001:** Customers can submit a proposed price or terms where the seller has enabled negotiation.
- **DEAL-002:** Seller responses may accept, reject or counteroffer.
- **DEAL-003:** Each offer/counteroffer records amount, currency, terms, expiry, actor and timestamp.
- **DEAL-004:** Acceptance creates a deal record that snapshots the accepted terms.
- **DEAL-005:** Deal state distinguishes negotiation, accepted, due diligence, agreement preparation, reported completed, cancelled and disputed.
- **DEAL-006:** Deal state must not imply legal ownership transfer or cleared funds unless an approved integrated service actually confirms that event.
- **DEAL-007:** Parties can upload private deal documents subject to access and retention controls.
- **DEAL-008:** The platform can record external completion confirmation for analytics and reviews without claiming to have processed the transaction.

### 6.7 Bookings and availability

- **BKG-001:** Only an offer configured for managed booking can be booked online.
- **BKG-002:** Availability is represented as date/time ranges, with the relevant local time zone stored for display and scheduling.
- **BKG-003:** Pricing rules are explicit and versioned, including minimum duration, maximum duration, fees, deposits and cancellation terms.
- **BKG-004:** Creating a pending booking hold must be concurrency-safe and prevent overlapping active reservations for the same unit.
- **BKG-005:** Holds have an explicit expiration timestamp and are released on payment failure, expiry or cancellation according to policy.
- **BKG-006:** Booking confirmation follows a deterministic state machine; a client-side success screen cannot confirm a booking by itself.
- **BKG-007:** Booking changes, extensions, cancellations, no-shows and completion are auditable events.
- **BKG-008:** A booking snapshots price, policy and offer terms as accepted at booking time.
- **BKG-009:** Seller/host availability changes cannot retroactively alter confirmed bookings.
- **BKG-010:** The system must handle provider callbacks that arrive late, out of order or more than once.

#### Booking state model

`draft → held/pending_payment → confirmed → in_progress → completed`

Alternative terminal/exception states: `expired`, `payment_failed`, `cancelled_by_customer`, `cancelled_by_seller`, `no_show`, `disputed`, `refunded` (refund itself has its own lifecycle and should not erase the booking history).

State transitions must be validated by the backend. Use an explicit transition service and persist a booking event/audit record for every transition.

### 6.8 Payments and financial records

- **PAY-001:** Payment providers are integrated through country- and method-specific adapters.
- **PAY-002:** A payment intent is separate from provider attempts and provider events.
- **PAY-003:** Provider webhooks are signature-verified where supported and stored before asynchronous processing.
- **PAY-004:** Every provider event is deduplicated using the provider's event identifier plus provider/account context.
- **PAY-005:** Client-supplied redirect or success parameters are never sufficient evidence of payment.
- **PAY-006:** Payment operations use idempotency keys and deterministic state transitions.
- **PAY-007:** Refunds are separate records linked to original captured payments and constrained by refundable balance.
- **PAY-008:** Collections, provider fees, platform fees, seller obligations, refunds and payouts are separately represented.
- **PAY-009:** Financial records use an append-only double-entry journal or equivalent auditable ledger. Do not rely on a mutable `balance` field as the financial source of truth.
- **PAY-010:** Amounts are represented as integer minor units plus ISO currency code/exponent metadata; never use binary floating point for money.
- **PAY-011:** Daily/regular reconciliation compares SpaceCadet records to provider settlement and transaction reports.
- **PAY-012:** Reconciliation exceptions appear in an operations queue with owner, age and resolution history.
- **PAY-013:** No customer funds are held in a SpaceCadet wallet/escrow in v1.
- **PAY-014:** Seller payout functionality is enabled only after legal, provider and operational clearance for the relevant country and payment route.
- **PAY-015:** Payment provider credentials and webhook secrets are environment-specific and never stored in source control.

#### Financial boundary

The initial implementation may accept customer payments for approved managed bookings where a licensed/contracted payment provider supports the business model. The platform must not assume it can collect the full purchase price for land, property or vehicles and later release it to sellers. Such functionality is explicitly out of scope pending country-specific legal analysis, provider underwriting, settlement design and fraud/dispute operations.

#### Minimum financial entities

- `payment_intents`
- `payment_attempts`
- `provider_accounts`
- `provider_events` / webhook inbox
- `refunds`
- `fees` / commission rules
- `settlements` and `payouts` (disabled until enabled per market)
- `ledger_accounts`
- `journal_entries`
- `journal_lines`
- `reconciliation_batches`
- `reconciliation_items`

Journal entries must balance per currency. Corrections are made by reversal/adjustment entries, not destructive edits.

### 6.9 Verification and trust

- **TRU-001:** Identity, organization, seller authority, asset evidence and physical inspection are distinct verification subjects.
- **TRU-002:** A verification case records claimant, subject, evidence, reviewer, decision, scope, timestamps and expiry/review date.
- **TRU-003:** Verification outcomes have precise names (for example, `identity_checked`, `organization_checked`, `seller_authority_reviewed`, `location_visited`, `document_reviewed`).
- **TRU-004:** A generic “legally verified” badge is prohibited unless a defined professional legal process actually supports that claim and its scope is disclosed.
- **TRU-005:** Land/title-related evidence is private, access-logged and reviewed only by authorized people.
- **TRU-006:** Seller authority to advertise is recorded separately from ownership.
- **TRU-007:** Verification decisions can expire, be revoked or be appealed.
- **TRU-008:** Listing badges include what was checked, by whom (SpaceCadet or named partner category), and when, without exposing restricted personal data.
- **TRU-009:** Verification checklists are country- and asset-specific and require legal/operational approval before use.
- **TRU-010:** A report/complaint workflow can place a listing or account under review without silently deleting its history.

### 6.10 Reviews and reputation

- Reviews are permitted only after a qualifying completed booking or deal event, subject to the policy for off-platform completion.
- Review authorship must be tied to a verified transaction/interaction.
- Users can report reviews for moderation.
- Reviews cannot be bought, selectively suppressed by sellers or altered by administrators without an audit record.
- Separate rating dimensions may exist for accommodation, vehicle rental, communication and listing accuracy; avoid one misleading universal score where categories are not comparable.

### 6.11 Notifications

- Channels: in-app, email, SMS and Android push.
- Notification preferences are user-controlled except essential security and transaction notices where permitted.
- Critical transaction notifications are generated from persisted events, not from transient request memory.
- Failed notification delivery must not roll back a valid booking/payment state.
- Notification templates are localized and versioned.
- Provider delivery IDs, status and retry history are retained according to privacy policy.

### 6.12 Administration and operations

- **OPS-001:** Search users, organizations, listings, bookings, enquiries, deals, verification cases and payment records with role-based restrictions.
- **OPS-002:** Review, approve, reject, pause and remove listings with reason codes.
- **OPS-003:** Manage reported content, suspected fraud and appeals.
- **OPS-004:** Review verification cases and evidence subject to access policy.
- **OPS-005:** View payment/reconciliation exceptions; finance actions require dedicated permissions.
- **OPS-006:** Manage category attributes, localities, supported countries, currencies, transaction modes and feature flags.
- **OPS-007:** Configure country-specific policy versions and launch status.
- **OPS-008:** Audit every privileged action and sensitive-document access.
- **OPS-009:** Support agents can create, assign, escalate and close support cases.
- **OPS-010:** Admin tools must support impersonation only if separately approved, time-limited, conspicuously indicated and fully audited. Prefer read-only support views over impersonation.

---

## 7. Data model specification

The following table catalogue is a logical specification, not final SQL DDL. Exact column types, constraints and indexes must be reviewed during schema design.

### 7.1 Identity and parties

| Table | Purpose / key relationships |
|---|---|
| `users` | Auth subject mapping, primary profile state, account status, locale and timestamps |
| `user_profiles` | Display name, profile fields and preferences not held by identity provider |
| `parties` | Individual or organization party record |
| `organizations` | Organization-specific name, registration fields and business profile |
| `party_memberships` | User-to-party membership, role, status, invitation and permission scope |
| `party_contacts` | Verified contact points and their consent/verification status |
| `sessions` / `linked_identities` | Only where required by selected identity provider architecture |
| `account_events` | Security-sensitive account lifecycle events |

### 7.2 Assets and ownership/authority

| Table | Purpose / key relationships |
|---|---|
| `assets` | Common asset identity, type, parent asset, country, locality, lifecycle state |
| `asset_parties` | Party relationship to asset: owner, manager, agent, authorized advertiser; includes validity dates and evidence reference |
| `asset_relationships` | Typed relationships where parent-child alone is insufficient |
| `property_details` | Property subtype attributes |
| `accommodation_details` | Stay-specific capacity and amenity data |
| `land_details` | Parcel measurements, land-use claims, boundary geometry reference and evidence state |
| `vehicle_details` | Make/model/year/mileage and other vehicle attributes |
| `equipment_details` | Equipment specifications and safety/use details |
| `asset_attributes` | Controlled extensible attributes only where typed columns are not warranted; avoid using this for core searchable fields |
| `asset_identifiers_private` | Restricted identifiers, registration/chassis/document references where required |

### 7.3 Listings and offers

| Table | Purpose / key relationships |
|---|---|
| `listings` | Advertisement linked to exactly one asset; creator, represented party, status and publication metadata |
| `listing_content_versions` | Versioned title, description, localized content and important edits |
| `listing_offers` | Commercial offer mode, price, currency, unit, dates, terms and booking/enquiry mode |
| `listing_price_history` | Auditable price/term changes |
| `listing_media` | Object key, media type, sort order, moderation state and derivative references |
| `listing_attributes` | Category-specific normalized/controlled attributes only where appropriate |
| `listing_status_events` | Lifecycle transition history and reason codes |
| `listing_reports` | User reports and moderation references |
| `bulk_import_jobs` / `bulk_import_rows` | Organization imports, validation errors and publication results |

### 7.4 Geography and localization

| Table | Purpose / key relationships |
|---|---|
| `countries` | ISO country code, activation state, default locale/currency/time zone |
| `administrative_areas` | Country-specific hierarchy (region, county, district, ward, municipality etc.) |
| `localities` | City, town, village, suburb, neighbourhood and locality aliases |
| `places` | Landmarks/areas where licensed or curated |
| `asset_locations` | Point, privacy precision, address text, locality references and geocoding provenance |
| `land_boundaries` | Polygon/multipolygon and source/accuracy metadata; private until publication policy allows generalized display |
| `currencies` | ISO currency code, exponent and activation status |
| `translations` / localized content | Locale-specific category labels, policies and system text |
| `country_policy_versions` | Versioned country-specific rules and activation approval |

All timestamps are stored as UTC instants (`timestamptz`) and rendered in the relevant listing/transaction time zone. Country location hierarchy must be configurable rather than fixed to a single number of levels.

### 7.5 Customer relationship and deals

| Table | Purpose / key relationships |
|---|---|
| `enquiries` | Customer interest in listing offer; owner, assignee, status and source |
| `conversations` | Message thread associated with a listing/enquiry/booking/deal |
| `conversation_participants` | Explicit participant access |
| `messages` | Message content, sender, timestamps, moderation state and attachments |
| `viewings` | Proposed/confirmed/completed inspection appointments |
| `negotiation_offers` | Customer offer/counteroffer with immutable accepted terms snapshot |
| `deals` | Accepted or progressing negotiated transaction record |
| `deal_events` | Append-only deal lifecycle events |
| `support_cases` | Customer support issue and resolution history |

### 7.6 Bookings and availability

| Table | Purpose / key relationships |
|---|---|
| `availability_rules` | Recurring/seasonal availability rules where needed |
| `availability_exceptions` | Specific blocked/available time ranges |
| `bookings` | Unit, offer, customer, seller, start/end, terms snapshot and state |
| `booking_events` | Append-only booking state changes |
| `booking_guests` / `booking_participants` | Additional authorized booking participants if required |
| `booking_charges` | Snapshotted price components, fees, deposits and taxes |
| `booking_cancellations` | Actor, reason, policy version and calculated result |

Concurrency control must be enforced at the database transaction boundary. The booking service should lock the relevant asset row (or another deterministic inventory lock), expire stale holds, check overlapping active bookings and create the new hold in one database transaction. A database-level overlap constraint may be added where it can be expressed correctly for the active-state model. A delayed queue job must not be the only protection against double booking.

### 7.7 Payments and ledger

| Table | Purpose / key relationships |
|---|---|
| `provider_accounts` | Country, provider, merchant/account reference and enabled payment methods |
| `payment_intents` | Business instruction to collect/return money; associated transaction and amount |
| `payment_attempts` | Individual provider attempt, request reference, status and timestamps |
| `provider_events` | Durable webhook/inbox event with unique provider event key and processing state |
| `refunds` | Refund instruction, amount, provider status and reason |
| `fee_rules` | Versioned marketplace fee/commission rules |
| `ledger_accounts` | Chart of accounts by legal entity/currency/account purpose |
| `journal_entries` | Immutable financial event grouping and source reference |
| `journal_lines` | Debit/credit amount, account and currency; entries must balance |
| `settlements` | Provider settlement batches and references |
| `payouts` | Seller payout records, disabled until country/provider clearance |
| `reconciliation_batches` | Provider statement import and reconciliation run |
| `reconciliation_items` | Matched, unmatched, duplicate or exception items |

### 7.8 Verification, compliance and audit

| Table | Purpose / key relationships |
|---|---|
| `verification_cases` | Subject, verification type, country policy version, status and reviewer |
| `verification_evidence` | Private R2 object references, type, hash, sensitivity and retention policy |
| `verification_decisions` | Outcome, scope, decision maker, reasons, validity and revocation |
| `verification_access_logs` | Every access to restricted evidence |
| `consents` | Consent text/version, user, purpose, timestamp and withdrawal |
| `privacy_requests` | Access, correction, export, deletion and response status |
| `audit_logs` | Actor, action, resource, before/after references, source, timestamp and correlation ID |
| `risk_flags` | Structured risk observations, reviewer status and expiry; avoid unreviewable opaque scoring |
| `moderation_actions` | Listing/account/content actions and appeal linkage |

### 7.9 System and reliability tables

| Table | Purpose / key relationships |
|---|---|
| `outbox_events` | Domain events committed in the same transaction as business changes |
| `inbox_events` | Idempotent receipt of external or internal events |
| `idempotency_keys` | Request-level idempotency by actor/operation/key and response reference |
| `scheduled_tasks` | Durable time-based work where queue scheduling alone is insufficient |
| `feature_flags` | Controlled gradual rollout and kill switches |
| `webhook_delivery_attempts` | Outbound webhook delivery/retry history if introduced |

### 7.10 Database rules

- Use UUIDs or another non-guessable stable identifier for externally addressable resources; internal sequential keys may be used where justified.
- Every tenant-owned record must carry a party/organization ownership context where applicable.
- Add foreign keys and check constraints for critical relationships and amounts.
- Use soft deletion only where business/legal retention requires it; do not use soft deletion as a substitute for a real lifecycle.
- Use immutable event/history records for booking, payment, verification and privileged administrative changes.
- Index foreign keys and high-selectivity filters. Add composite indexes for common marketplace queries.
- Use PostGIS geography/geometry types and spatial indexes for proximity and parcel boundaries where enabled.
- Avoid overusing JSONB for fields needed for filtering, reporting, constraints or joins.
- Store money as integer minor units plus currency code and configured exponent; never float/double.
- Store measurements with explicit units and normalize values where search/comparison requires it.
- Avoid exact public exposure of home addresses, parcel boundaries or sensitive location points without an approved disclosure policy.

---

## 8. Application and system architecture

### 8.1 Architecture style

Use a **modular monolith** for the backend. It is one deployable API application with strict module boundaries, shared transaction management and internal domain events. Background processing is a separate worker deployment built from the same codebase/packages. Do not split into microservices until independent scaling, ownership or availability requirements justify the added network and operational complexity.

### 8.2 Proposed technology baseline

| Layer | Baseline | Notes |
|---|---|---|
| Web | Next.js + TypeScript | SSR/ISR for public discovery and SEO; protected dashboards |
| Android | Expo + React Native + TypeScript | Native application; shared API contract, not a WebView wrapper |
| Backend | NestJS + TypeScript | Modular REST API; OpenAPI contract |
| Database | Neon PostgreSQL | Central relational source of truth; PostGIS where supported for selected database plan/extension |
| ORM/migrations | Drizzle ORM | Typed schema and reviewed migrations; do not let auto-sync alter production schema |
| API contract | OpenAPI-generated client | Versioned `/v1` API; generated clients for web/mobile |
| File storage | Cloudflare R2 | Separate public listing media and private evidence storage |
| Queue/cache | Managed Redis-compatible service (Render Key Value/Valkey candidate) | Queue/cache only; not business source of truth |
| Web hosting | Vercel | CDN and Next.js hosting; server function location explicitly configured |
| API/worker hosting | Render | API and workers in same region; separate service processes |
| Source control | GitHub | Protected branches, code owners, pull requests |
| CI/CD | GitHub Actions plus Vercel/Render/EAS integrations | One authoritative gate per deployment; avoid competing pipelines |
| Android build | Expo Application Services (EAS) | Internal APK and production AAB build profiles |
| Monitoring | Sentry plus provider metrics/logs and external uptime checks | Error tracking is not the whole observability stack |

Versions must be selected and pinned at implementation start. Keep framework and runtime versions current only through tested upgrade pull requests, not automatic unreviewed production changes.

### 8.3 Logical component diagram

```mermaid
flowchart TB
  WEB["Next.js Web / PWA"]
  AND["Expo React Native Android"]
  OPS["Operations interface"]
  EDGE["Vercel CDN / Web runtime"]
  API["NestJS REST API on Render"]
  DB[("Neon PostgreSQL + PostGIS")]
  R2P["R2 public listing media"]
  R2S["R2 private evidence"]
  REDIS["Managed Redis-compatible queue/cache"]
  WORKER["Background worker"]
  PAY["Country-specific payment providers"]
  IDP["Selected identity provider"]
  MSG["Email / SMS / push providers"]
  MAP["Map/geocoding provider"]

  WEB --> EDGE --> API
  OPS --> EDGE
  AND --> API
  API <--> IDP
  API --> DB
  API --> R2P
  API --> R2S
  API --> REDIS
  REDIS --> WORKER
  WORKER --> DB
  WORKER --> R2P
  WORKER --> R2S
  API <--> PAY
  WORKER <--> PAY
  WORKER --> MSG
  API <--> MAP
```

External services are accessed through adapters with timeouts, retries appropriate to the operation, circuit breaking where useful and structured logs. No provider secret is exposed in browser or Android bundles.

### 8.4 Web and API request path

- Vercel's CDN serves static content close to users.
- Dynamic server rendering that reads backend data must execute in a region chosen to minimize the full request path to the API/database. Do not assume the Vercel default function region is suitable.
- The API and Neon database should be placed in the same selected region where possible.
- Mobile clients call the public API over TLS.
- Web browser calls should use a defined authentication/session model. Prefer secure, HTTP-only cookies/BFF handling for web sessions if required by the chosen identity provider; do not put long-lived bearer tokens in localStorage.
- Public pages may use short-lived caching/ISR only where the listing visibility state and freshness requirements permit it.
- Booking, payment, account, verification and other private/customer-specific data must not be publicly cached.
- The web application must not connect directly to the production database.

### 8.5 Backend module boundaries

Suggested NestJS modules:

- Identity and access
- Parties and organizations
- Geography and country configuration
- Asset registry
- Category schemas
- Listings and offers
- Media
- Search and discovery
- Enquiries and messaging
- Viewings and inspections
- Negotiation and deals
- Availability and bookings
- Payments and ledger
- Verification and trust
- Reviews and reputation
- Notifications
- Administration and moderation
- Reporting and analytics
- Audit and compliance

Modules own their business rules and repositories. Cross-module changes should occur through explicit application services/domain events, not direct table mutation from unrelated modules.

### 8.6 API requirements

- REST API base path: `/api/v1` or `/v1` (choose one convention and apply consistently).
- Publish an OpenAPI document from the API build.
- Validate all external input at the boundary.
- Use pagination for all potentially unbounded collections (cursor pagination preferred for feeds/audit/event data; offset acceptable for stable admin queries if indexed).
- Standardize error responses with machine-readable codes, user-safe messages and correlation IDs.
- Include idempotency keys for financial and other retry-sensitive write operations.
- Use ETags/conditional updates or version fields for concurrent editing of listings and organization data.
- Add rate limits by IP, user, resource and operation risk.
- Keep API versions backward-compatible for supported released mobile app versions. Mobile clients can remain installed for long periods; do not deploy breaking API changes without a compatibility period.

#### Initial endpoint groups (illustrative contract)

| Group | Representative routes |
|---|---|
| Identity | `POST /auth/session`, `POST /auth/logout`, `GET /me` |
| Organizations | `GET/POST /organizations`, `POST /organizations/{id}/members`, `PATCH /organizations/{id}/members/{memberId}` |
| Categories | `GET /categories`, `GET /categories/{slug}/schema` |
| Discovery | `GET /listings`, `GET /listings/{slugOrId}`, `GET /map/listings` |
| Listings | `POST /listings`, `PATCH /listings/{id}`, `POST /listings/{id}/submit`, `POST /listings/{id}/pause` |
| Media | `POST /media/upload-intents`, `POST /media/{id}/complete` |
| Enquiries | `POST /offers/{id}/enquiries`, `GET /seller/enquiries` |
| Messages | `GET /conversations`, `POST /conversations/{id}/messages` |
| Viewings | `POST /enquiries/{id}/viewings`, `POST /viewings/{id}/confirm` |
| Negotiation | `POST /enquiries/{id}/offers`, `POST /negotiation-offers/{id}/respond` |
| Deals | `GET /deals/{id}`, `POST /deals/{id}/events` |
| Availability | `GET /offers/{id}/availability`, `PUT /assets/{id}/availability` |
| Bookings | `POST /offers/{id}/booking-holds`, `POST /bookings/{id}/confirm`, `POST /bookings/{id}/cancel` |
| Payments | `POST /payment-intents`, `GET /payment-intents/{id}`, `POST /refunds` (role-gated) |
| Webhooks | Provider-specific webhook ingress, isolated from normal user auth and signature-verified |
| Verification | `POST /verification-cases`, `GET /verification-cases/{id}` (permission-restricted) |
| Reviews | `POST /transactions/{id}/reviews`, `GET /listings/{id}/reviews` |
| Operations | Restricted moderation, reports, support, finance and configuration routes |

Route examples are not an instruction to expose every action publicly; each route requires a defined authorization policy and request/response schema.

---

## 9. Media, documents and geospatial handling

### 9.1 Storage separation

Use separate R2 buckets or strongly isolated prefixes/access policies for:

1. Public listing media and generated derivatives.
2. Private identity/organization/asset evidence.
3. Private deal, inspection and support attachments.

Private buckets remain private. Public listing media is delivered through a controlled custom domain/CDN path. Never expose private evidence through a public bucket or predictable public URL.

### 9.2 Upload flow

1. Client asks API for an upload intent.
2. API verifies account, organization role, allowed media category, quota, size and declared type.
3. API generates a short-lived presigned URL for one exact object operation/key.
4. Client uploads directly to R2.
5. Client calls completion endpoint.
6. API verifies object existence, expected size and checksum/metadata where available.
7. Object enters quarantine/pending-processing state.
8. Worker validates file signature, scans for malware where supported, re-encodes images, strips EXIF/GPS metadata from public image derivatives and creates approved sizes.
9. Moderation and policy checks determine public/private publication.
10. Database records the canonical object key, checksum, processing state and retention class.

Presigned URLs are bearer credentials. They must be short-lived, single-purpose and treated as secrets. A client must not be able to choose arbitrary bucket paths or overwrite another user's object.

### 9.3 Image and video handling

- Enforce maximum upload size, dimension, duration and count per category/plan.
- Support modern web image formats with compatible fallback generation.
- Compress images without destroying meaningful property/vehicle details.
- Keep originals private or in a restricted processing area according to retention policy.
- Strip location metadata from publicly served derivatives unless the user explicitly consents and policy permits it.
- Rate-limit uploads and monitor storage abuse.
- Generate thumbnails and responsive sizes to reduce data use.
- Video upload/streaming is not a launch blocker; if enabled, it requires size, duration, transcode and delivery budgets.

### 9.4 Geospatial privacy and accuracy

- Store a precise internal location only when needed and lawfully collected.
- Allow public display to be exact, approximate or hidden according to category and seller settings.
- Record coordinate source and accuracy (user pin, geocoder, survey data, field visit).
- Land polygons must record source, date, coordinate reference system and review state.
- A polygon submitted by a user is not a certified cadastral boundary.
- Prevent map interactions and API responses from leaking restricted parcel/identity data.

---

## 10. Country, currency, language and regulatory readiness

### 10.1 Country enablement model

Country support is activated through an explicit country-launch configuration and approval checklist, not merely by adding a row to `countries`.

Each country configuration includes:
- ISO country code and administrative hierarchy.
- Supported languages and fallback locale.
- Supported currencies and display rules.
- Phone-number validation and supported verification routes.
- Local time zone defaults and date formatting.
- Payment providers, methods, settlement capabilities and webhook configuration.
- Applicable transaction modes by category.
- Tax/fee presentation rules after professional review.
- Required seller/business evidence and category-specific verification checklist.
- Terms, privacy notices, consumer disclosures and retention policy versions.
- Support and escalation arrangements.
- Feature flags and operational launch approval.

### 10.2 Initial regional targets

The product architecture should allow country configuration for Tanzania, Kenya, Uganda and Rwanda. The first operational launch is Mwanza, Tanzania. No other country should be marketed as live until its legal, payment, support, trust and operational launch gates are met.

### 10.3 Currency and pricing

- Initial currency: TZS.
- Planned regional support: KES, UGX and RWF, subject to market activation.
- Every offer and transaction has one explicit currency.
- Store amounts as integer minor units with currency exponent metadata; use decimal strings at external API boundaries when a provider expects them.
- Never silently convert an offer into the user's preferred currency without labeling it as an indicative conversion and showing the source/time of the rate.
- A transaction's accepted currency is immutable after acceptance except through a formally recorded amendment.
- Fees, taxes and deposits are itemized rather than folded invisibly into a headline price.

### 10.4 Localization

- English and Kiswahili are launch priorities.
- All user-facing strings, emails, push notifications, error messages and policy content must be localizable.
- User-generated descriptions may remain in the language chosen by the seller; language filters/translation support may be added later.
- Store locale with user preference; do not infer legal country or currency solely from locale.

### 10.5 Legal and regulatory gate

Before a country/category is activated, obtain local professional review of:
- Personal data processing, cross-border transfers, data-subject rights and breach notification.
- Consumer protection and online marketplace disclosure requirements.
- Payment service, collection, refund, settlement, wallet and escrow rules.
- Real estate agency, brokerage, land advertising and conveyancing requirements.
- Vehicle rental/sale, insurance, licensing and safety representations.
- Tax, invoicing, withholding and commission treatment.
- Electronic signatures, record retention and admissibility where relevant.
- Advertising restrictions and prohibited goods/services.

This specification does not claim that SpaceCadet has satisfied any jurisdiction's legal requirements. Country-specific counsel must sign off before the corresponding feature is enabled.

---

## 11. Search, ranking and discovery rules

### 11.1 Search behaviour

- Search is country/locality aware but supports discovery across locations when the user chooses.
- Filters are category-aware and only show attributes valid for the selected category.
- Price filters compare like units only. Nightly rent, monthly rent, daily car rental and total sale prices must not be mixed as though comparable.
- Distance filters require a reliable reference point and must disclose when a location is approximate.
- Land search may support area, boundary/map intersection and locality; parcel-size units must be normalized for comparison.

### 11.2 Ranking principles

Initial ranking may consider text relevance, location match, price fit, recency, completeness, listing quality and trust signals. Paid promotion must be clearly labelled and cannot override safety/moderation status. A higher-paid listing must never appear as independently verified because it is promoted.

Do not use hidden ranking factors that discriminate unlawfully or create misleading claims. Keep a ranking version and sufficient logs to investigate abnormal outcomes.

### 11.3 Freshness

- Listings require an updated/confirmed timestamp.
- Availability-based listings should expire or be temporarily suppressed if sellers fail to confirm inventory after defined intervals.
- Sale/rent listings require a seller refresh cadence appropriate to category.
- Sold, rented or withdrawn assets must be promptly marked unavailable.
- Customer-facing stale-listing warnings may be used where freshness cannot be guaranteed.

---

## 12. Security and privacy specification

### 12.1 Security baseline

- TLS for all public connections.
- Encryption at rest for databases, object storage and provider-managed backups where supported.
- Secrets managed through platform secret stores; no secrets in Git, app bundles, logs or issue trackers.
- Separate credentials per environment and per service.
- Principle of least privilege for database roles, storage tokens and provider API keys.
- MFA for staff/admin accounts; require step-up authentication for sensitive finance and verification actions.
- Secure, HTTP-only, SameSite cookies for web sessions where applicable; never store long-lived session tokens in localStorage.
- Android secrets are not considered safe merely because they are obfuscated in the APK.
- Validate input server-side; use parameterized queries and safe ORM patterns.
- Apply CSRF protections where cookie-based browser authentication is used.
- Apply CORS allowlists; CORS is not an authorization mechanism.
- Rate-limit authentication, search abuse, enquiries, messaging, uploads, booking holds and payment endpoints.
- Use bot/abuse controls for high-risk endpoints.
- Maintain dependency, container and secret scanning in CI.
- Conduct independent penetration testing before broad public launch and after significant authentication/payment/security changes.

### 12.2 Authorization and tenant isolation

- Every organization-owned query must include organization/party scope.
- Verify resource ownership/assignment on the server for read and write operations.
- Prevent insecure direct object references (IDOR) through authorization checks, not obscure IDs alone.
- Admin functions use separate permission policies and audit requirements.
- Private media access uses short-lived signed access and an authorization check before URL issuance.
- Avoid broad admin access to full identity documents; reveal only what a reviewer needs.

### 12.3 Privacy lifecycle

- Collect only data needed for the stated product purpose.
- State purposes and retention periods for identity evidence, listing documents, messages, payments and support records.
- Provide privacy notice, consent/acknowledgement records where required, and user rights workflows.
- Support data export, correction and deletion/erasure requests subject to lawful retention obligations.
- De-identify or aggregate analytics where practical.
- Restrict production data access to named personnel with a business need.
- Never use customer identity documents or private deal evidence in public listing/media systems.
- Define breach triage, containment, investigation, notification and remediation procedures before launch.

### 12.4 Fraud and marketplace abuse

- Detect repeated phone/email/device/listing patterns for human review.
- Flag reused photos or highly similar listings where feasible.
- Monitor unusual price changes, mass listing creation, repeated failed payments and suspicious enquiry patterns.
- Provide customer reporting and escalation flows.
- Keep risk signals explainable to reviewers and allow correction/appeal where appropriate.
- Do not automatically label users as criminals based solely on an opaque model score.

---

## 13. Performance, reliability and resilience

These are initial engineering targets to validate in load tests and pilot measurements. They are not claims about current provider performance.

### 13.1 Performance targets

| Measure | Initial target |
|---|---|
| Public listing page LCP | p75 ≤ 2.5s on a representative 4G test profile after optimization |
| Search API latency | p95 ≤ 700ms within the selected hosting region for normal indexed queries |
| Standard API reads | p95 ≤ 500ms within the selected hosting region, excluding third-party calls |
| Standard API writes | p95 ≤ 800ms within the selected hosting region, excluding third-party calls |
| Booking/payment endpoints | Correctness and durable acknowledgement take priority; measure provider latency separately |
| Image delivery | Responsive derivatives, CDN caching and lazy loading; set size budgets by breakpoint |
| Android app startup | Measure on representative low/mid-range Android devices; define baseline before public release |

East African end-user latency must be measured separately from intra-region API latency. Test on real mobile networks in Mwanza and other pilot areas; include high-latency and packet-loss profiles.

### 13.2 Availability target

- Pilot target: 99.5% monthly availability for core public browsing and API, excluding announced maintenance and clearly documented third-party outages.
- Higher production target: review 99.9% only after usage, budget and operational capability justify it.
- Payment provider outage must not corrupt booking/payment state; users receive accurate pending/unavailable messaging.
- Read-only public browsing may continue during selected non-critical write outages if data freshness is clearly understood.

### 13.3 Recovery objectives

Initial objectives to validate against provider plans and actual restore tests:
- Target RPO: 15 minutes for core transactional database data.
- Target RTO: 4 hours for core marketplace operations.
- Private documents and public media require separate object-storage recovery/retention procedures.
- A database restore must be reconciled against object storage, payment provider records and queued/outbox events.
- Backups are not accepted as proven until a restore exercise has succeeded and been documented.

### 13.4 Queue and event reliability

- Database transaction writes business state and an `outbox_event` atomically.
- Worker reads/publishes outbox events to the queue and marks delivery state.
- Consumers maintain an idempotent inbox/processed-event record.
- Queue payloads contain identifiers and versioned event metadata, not the only copy of business facts.
- Retries use backoff and bounded attempts; exhausted jobs move to a reviewable dead-letter state.
- Scheduled work must be recoverable from durable database state.
- Payment and booking transitions are reconciled from source-of-truth records; Redis-compatible queue state is not the source of truth.

### 13.5 Disaster and failure scenarios

Runbooks and tests must cover:
- Neon unavailable or connection exhaustion.
- Render API outage or failed deployment.
- R2 outage or unauthorized-access incident.
- Payment provider timeout, duplicate webhook, delayed settlement or callback loss.
- Queue service data loss or worker crash.
- Vercel dynamic function deployed to the wrong region.
- Compromised admin account or leaked storage URL.
- Malicious upload or private document exposure.
- Incorrect migration requiring rollback/forward-fix.
- Database restore where R2 objects and external provider events have changed since backup.

---

## 14. Hosting and deployment specification

### 14.1 Provider responsibilities

| Provider | Responsibility | Constraints/considerations |
|---|---|---|
| GitHub | Source of truth, reviews, issues, Actions | Branch protection, least-privilege tokens, secret handling |
| Vercel | Next.js web and CDN | Dynamic function region must be explicitly aligned with data path; do not assume global CDN means globally local compute |
| Render | NestJS API, worker and scheduled jobs | API, worker and Redis-compatible queue should share a region/private network; service region selection is consequential |
| Neon | PostgreSQL primary | Choose region after benchmark; pooled runtime connections and direct migration connection have distinct uses; verify PostGIS/plan support |
| Cloudflare R2 | Media and documents | Separate public/private access, presigned URL controls, lifecycle and recovery policies |
| Expo EAS | Android build/sign/distribution | Protect signing credentials; separate internal APK and production AAB profiles |

### 14.2 Region selection is a launch gate

Do not automatically commit production to Frankfurt merely because it was the initial suggestion. Current Render region options and Vercel compute options differ; provider region availability can change. The team must benchmark available combinations from representative networks in Tanzania, Kenya, Uganda and Rwanda before creating the production Neon project.

Benchmark at minimum:
- DNS/TLS/connect latency to Vercel edge and dynamic functions.
- Browser-to-API round-trip latency.
- API-to-database round-trip latency.
- Search latency under realistic query mix.
- Upload latency to R2.
- Mobile app request latency on local networks.

Keep API and database close to each other. Configure Vercel server-side dynamic execution close to the API/data region when it performs data-dependent rendering. Do not route normal API calls through a serverless rendering function unnecessarily.

Neon project region changes may require creating a new project and migrating data; treat the initial production region decision as a high-impact architecture decision.

### 14.3 Environments

At minimum:

1. **Local:** developer machines with local containers/services or isolated development resources.
2. **Preview:** ephemeral web previews and isolated test data; never production secrets or real identity documents.
3. **Staging:** persistent integration environment with synthetic or sanitized data and provider sandbox accounts.
4. **Production:** live users and production providers.

Each environment has distinct database, storage bucket, queue, identity provider application, payment credentials, SMS/email credentials and secrets.

### 14.4 Git workflow

- `main` is protected and always deployable.
- Work occurs on short-lived feature branches.
- Pull requests require automated checks and at least one independent review for business-critical changes.
- Database migrations are reviewed and tested against a representative database snapshot.
- CODEOWNERS protect payment, identity, authorization, database migration and infrastructure files.
- Releases are tagged and linked to deployed artifacts/commit SHAs.
- Hotfixes follow the same audit trail and are merged back into active development branches.

### 14.5 CI/CD pipeline

**Pull request checks**
- Formatting/lint.
- Type checking.
- Unit tests.
- API contract generation and breaking-change check.
- Database migration validation and integration tests.
- Dependency/security scanning.
- Web build and mobile static checks.
- Relevant end-to-end smoke tests.
- Vercel preview deployment.

**Staging deployment**
- Deploy API and worker from the same release commit.
- Apply reviewed backward-compatible migrations.
- Deploy web preview/staging.
- Run smoke, integration and payment-provider sandbox tests.
- Run a small booking concurrency test.

**Production release**
- Approved release tag or protected merge.
- Apply expand/contract migrations in a safe sequence.
- Deploy API/worker with backward compatibility for the active mobile API versions.
- Deploy web.
- Run health and smoke checks.
- Monitor error, latency, queue and payment metrics.
- Roll back application code if required; use forward-fix or documented database restore for schema/data incidents rather than assuming code rollback reverses migrations.

Exactly one orchestrator should own each deployment path. Avoid simultaneous auto-deploy and GitHub-driven deploy mechanisms that can create duplicate or out-of-order releases.

### 14.6 Monorepo layout

```text
spacecadet/
├── apps/
│   ├── web/                 # Next.js public site, account and operations routes
│   ├── mobile/              # Expo / React Native Android app
│   ├── api/                 # NestJS modular monolith
│   └── worker/              # Background job runner
├── packages/
│   ├── api-client/          # Generated typed API client
│   ├── api-contract/        # OpenAPI source/contract tooling
│   ├── database/            # Drizzle schema and migrations
│   ├── shared-validation/   # Boundary schemas reusable where appropriate
│   ├── design-tokens/       # Brand and design system tokens
│   ├── localization/        # Locale resources
│   └── config/              # Shared lint/type/build configuration
├── infrastructure/
│   ├── render/              # Render blueprint and service configuration
│   ├── vercel/              # Vercel project/build configuration
│   ├── eas/                 # EAS build profiles and release notes
│   └── runbooks/            # Deployment, incident and recovery runbooks
├── docs/
│   ├── adr/                 # Architecture decision records
│   ├── api/                 # API contract and integration notes
│   ├── security/            # Threat model and security controls
│   └── operations/          # Country/category SOPs
├── .github/workflows/
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── SPEC.md
```

The Render build configuration must account for shared workspace dependencies. If a Render root directory is configured, verify that required root files and shared packages remain available during build/runtime; do not assume a service rooted at `apps/api` can see packages outside that directory.

### 14.7 Android release profiles

- `development`: development client for engineering.
- `preview`: signed installable APK for staff and invited testers.
- `production`: signed AAB for Google Play.
- APK distribution from the official website is limited to controlled beta/release channels, with a verified download page, checksums/version information, privacy policy and secure update communication.
- Store signing credentials securely and define who controls recovery/transfer.
- Maintain API backward compatibility for older supported app versions.
- OTA updates must respect native runtime compatibility; native changes require a new binary.

---

## 15. Testing and quality assurance

### 15.1 Test layers

- **Unit tests:** domain services, pricing, state transitions, policy evaluation, permissions and validation.
- **Database integration tests:** foreign keys, constraints, transactions, concurrency and migrations against PostgreSQL (not an in-memory substitute for critical database behaviour).
- **API integration tests:** authentication, authorization, rate limits, idempotency, errors and OpenAPI contract.
- **Frontend tests:** forms, navigation, accessibility, loading/empty/error states and responsive layouts.
- **Mobile tests:** physical Android devices, camera/location permissions, deep links, app lifecycle and slow/intermittent network.
- **End-to-end tests:** listing publication, enquiry, viewing, booking hold, payment sandbox callback, cancellation and refund flows.
- **Security tests:** OWASP-oriented review, IDOR/tenant isolation, upload abuse, session handling and dependency scanning.
- **Performance tests:** search/load, booking concurrency, image delivery and regional network profiles.
- **Recovery tests:** database restore, object recovery, queue replay and provider reconciliation.

### 15.2 Mandatory transaction tests

1. Two customers attempt overlapping bookings for the same asset at the same time; at most one active reservation succeeds.
2. The same payment webhook is delivered multiple times; one financial effect is posted.
3. A payment is successful but the client times out; the final state is reconciled correctly.
4. A payment fails after a booking hold; the hold is released according to the defined rules.
5. A refund is repeated or partially succeeds; refundable balance cannot be exceeded.
6. A seller edits a price after a customer creates a booking; the booking retains its accepted price snapshot.
7. An employee leaves an organization; access is revoked without affecting other organizations.
8. A listing is hidden by moderation while bookmarked or being viewed; no unauthorized booking can complete.
9. A private land document URL is accessed by an unauthorized user; access is denied and logged.
10. Queue service restarts; unprocessed critical events are replayed from durable outbox state.

### 15.3 Definition of done

A feature is not done until it has:
- Product acceptance criteria.
- API and data validation.
- Authorization tests.
- Error and empty states.
- Auditability where relevant.
- Localization support.
- Analytics events where required.
- Monitoring/alerts for critical failure modes.
- Updated operational documentation.

---

## 16. Observability and operations

### 16.1 Logging

- Structured JSON logs with timestamp, level, service, environment, trace/correlation ID and request ID.
- Never log passwords, OTPs, access tokens, full payment credentials, private documents or unnecessary personal data.
- Redact provider payload fields that may contain sensitive customer information.
- Record actor/resource IDs for sensitive business actions without copying private document content into logs.

### 16.2 Metrics

Track at minimum:
- API request rate, error rate and latency by route class.
- Database connection usage, query latency, locks and pool saturation.
- Search latency, result count and zero-result frequency.
- Queue depth, oldest message age, retries and dead-letter count.
- Upload completion/failure and media processing time.
- Booking holds, confirmations, expiries, cancellations and overlaps blocked.
- Payment attempts, pending time, success/failure, webhook lag and reconciliation exceptions.
- Verification backlog and review duration.
- Android crash-free sessions and release/version distribution.

### 16.3 Alerts

Alerts must be actionable and assigned to an owner. Critical alerts include payment webhook backlog, reconciliation mismatch, repeated booking conflicts, sustained API outage, DB connection exhaustion, private document exposure, unusual admin activity, large upload abuse and worker backlog.

### 16.4 Runbooks

Before public launch, maintain runbooks for:
- Production deployment and rollback.
- Database migration failure.
- Database restore and point-in-time recovery.
- R2 object recovery and access revocation.
- Payment provider outage and reconciliation.
- Duplicate/missing webhook handling.
- Suspected fraud and compromised account.
- Data breach and privacy request.
- Queue backlog and replay.
- Android release signing and emergency release.

---

## 17. Analytics and reporting

Analytics should help improve marketplace liquidity and operations without collecting more personal data than necessary.

Core events include:
- `search_submitted`
- `search_results_viewed`
- `listing_viewed`
- `listing_saved`
- `listing_shared`
- `enquiry_created`
- `seller_response_sent`
- `viewing_requested`
- `viewing_completed`
- `negotiation_offer_submitted`
- `deal_accepted`
- `booking_hold_created`
- `booking_confirmed`
- `booking_cancelled`
- `payment_succeeded`
- `payment_failed`
- `verification_submitted`
- `verification_decided`
- `listing_reported`

Events include event time, country, category, channel, anonymous/session ID where appropriate, resource ID and schema version. Avoid raw message content, identity numbers, phone numbers and precise personal location in analytics payloads.

Business reporting must distinguish:
- Listings from unique assets.
- Enquiries from deals.
- Confirmed bookings from completed bookings.
- Payment attempts from successful collections.
- Platform revenue from gross transaction value.
- Seller-reported completion from provider-confirmed payment.

---

## 18. User experience and interface requirements

### 18.1 Brand and navigation

Brand name: **SpaceCadet**. The brand should feel modern, distinctive, confident and accessible. It should not visually restrict the platform to accommodation or real estate.

Primary navigation should expose the major marketplace categories and universal search. Category names may differ by country, but category identity and backend taxonomy remain stable.

### 18.2 Core public pages

- Homepage with category discovery and locality search.
- Category landing pages.
- Search results in list/map mode.
- Listing detail pages.
- Seller/business profile pages.
- How SpaceCadet works.
- Trust and verification explanation.
- Safety tips and reporting.
- Fees/booking/payment disclosure pages.
- Terms, privacy, cookies and country-specific policy pages.

### 18.3 Customer workspace

- Profile and identity/verification status.
- Saved listings.
- Enquiries and conversations.
- Viewings and inspections.
- Offers and deals.
- Bookings and cancellation.
- Payment receipts and refund status.
- Notification preferences.
- Support and safety reporting.

### 18.4 Seller workspace

- Seller/organization profile.
- Asset register.
- Listing creation and editing.
- Bulk import and templates for professional sellers.
- Media/documents upload.
- Listing review status and correction requests.
- Enquiries, conversations and viewings.
- Booking calendar and reservation management where enabled.
- Offers and deal pipeline.
- Performance metrics and promoted listing purchase where enabled.
- Team and permissions.

### 18.5 Operations workspace

- Moderation queue.
- Verification queue.
- Fraud/report queue.
- Support cases.
- Booking and transaction lookup.
- Payment reconciliation exceptions.
- User and organization access management.
- Country/category feature configuration.
- Audit log search.

### 18.6 Mobile and low-bandwidth requirements

- Prioritize Android layouts and accessible touch targets.
- Compress and progressively load images.
- Show upload progress and allow retry/resume where technically supported.
- Preserve draft listing data locally until successfully submitted, without storing private identity documents insecurely.
- Handle offline state gracefully; never pretend a booking/payment succeeded while offline.
- Provide clear pending states when an API/provider response is delayed.
- Use push notifications for time-sensitive booking/enquiry events with user preferences.
- Support deep links from shared listing URLs into the app or mobile web fallback.

---

## 19. Product rollout and release scope

### 19.1 Launch strategy

Architecture is regional from day one; operations are geographically focused. Mwanza is the initial supply-and-demand test market.

The product should support all initial categories in the data model and seller workflow, while enabling transaction capabilities category by category.

**Pilot release scope**
- Public discovery for accommodation, property, land, vehicles and selected equipment listings.
- Seller/organization registration and listing management.
- Enquiries, messaging, reporting and moderation across categories.
- Viewing/inspection requests for property, land and vehicle sales.
- Managed booking pilot for selected accommodation suppliers; vehicle/equipment booking enabled only after operational policies and provider support are tested.
- Payment collection only for approved booking flows.
- Deal/offer tracking for sales and long-term leases without purchase-money custody.
- Operations workspace and basic trust/verification case management.
- Responsive web and Android preview/production build path.

### 19.2 Release phases

**Phase 0 — Discovery and validation**
- Interview landlords, hosts, land agents, dealers, buyers and renters in Mwanza.
- Validate supply acquisition and transaction practices.
- Confirm payment provider capabilities and business model.
- Define category-specific verification SOPs and legal review.
- Benchmark hosting regions.
- Produce approved data dictionary, wireframes and architecture decision records.

**Phase 1 — Marketplace foundation**
- Accounts, organizations, assets, listings, media, search, seller dashboards and admin moderation.
- Public web/PWA.
- Enquiry and viewing workflows.

**Phase 2 — Managed rental pilot**
- Availability, booking holds, booking state machine, payment intents, webhook inbox, ledger and reconciliation.
- Launch with a small group of verified accommodation suppliers.

**Phase 3 — Android public release and category expansion**
- Android APK beta, then Play AAB.
- Car rental and selected equipment rental after repeatable operations.
- More seller tools, bulk import and advanced filters.

**Phase 4 — Regional country activation**
- Country-by-country legal/payment/support/verification approval.
- Locality, currency, language and payment configuration.
- Expand beyond Mwanza only when supply and support coverage exist.

### 19.3 Feature flags

Use feature flags for category activation, country activation, transaction modes, payment routes, promoted listings, verification badges and new app capabilities. Flags must have an owner, intended audience, expiry/review date and rollback procedure. Never use a feature flag as the only security control.

---

## 20. Launch acceptance gates

SpaceCadet must not enter broad public production until all mandatory gates pass.

### 20.1 Product and marketplace
- [ ] Asset, listing, offer, inventory unit, deal, booking and payment concepts are represented separately in approved schema.
- [ ] Category forms and transaction modes are defined for every enabled category.
- [ ] Seller onboarding and organization authority process are documented.
- [ ] Listing freshness, moderation and report workflows are operational.
- [ ] Customer support ownership and escalation path exist.

### 20.2 Trust and legal
- [ ] Country-specific privacy, consumer, land/property, vehicle and payment review completed for enabled features.
- [ ] Identity vs authority vs asset evidence badges are clearly distinguished.
- [ ] Verification SOPs identify reviewer qualification, evidence requirements, validity and appeal.
- [ ] Terms, privacy notice, category disclosures and cancellation/refund policies approved.
- [ ] Private evidence storage and access audit tested.

### 20.3 Payments and booking correctness
- [ ] Provider onboarding and business model approved for the enabled payment flow.
- [ ] Webhook signature verification and idempotency tested.
- [ ] Booking overlap concurrency tests pass.
- [ ] Payment reconciliation process and owner appointed.
- [ ] Refund/cancellation cases tested.
- [ ] Double-entry ledger entries balance and are immutable.
- [ ] No unapproved wallet/escrow/payout capability is exposed.

### 20.4 Security and reliability
- [ ] Tenant isolation and IDOR tests pass.
- [ ] MFA enabled for privileged staff.
- [ ] Rate limits and abuse controls enabled.
- [ ] Dependency and secret scanning enabled.
- [ ] Penetration test findings triaged and critical/high issues resolved or formally accepted with mitigations.
- [ ] Backup restore test completed.
- [ ] R2 recovery and database/object consistency procedure tested.
- [ ] Monitoring, alert routing and runbooks operational.

### 20.5 Performance and deployment
- [ ] Region benchmark completed from representative East African networks.
- [ ] Vercel dynamic function region explicitly configured and verified.
- [ ] API and database region placement confirmed.
- [ ] Performance test passes agreed pilot thresholds.
- [ ] Production release and rollback rehearsed.
- [ ] Mobile application tested on representative Android devices and network profiles.

---

## 21. Architecture decision records required before implementation

The following decisions are deliberately not silently assumed. Each must have an ADR with options, evidence, consequences, owner and decision date.

| ADR | Decision | Why it matters | Current status |
|---|---|---|---|
| ADR-001 | Production hosting region | End-user latency, DB/API locality and provider region constraints | Open; benchmark required |
| ADR-002 | Identity provider and login methods | Web/mobile session security, phone OTP coverage and recovery | Open; test in Tanzania first |
| ADR-003 | Payment providers and merchant model | Collection, fees, refunds, settlements and legal responsibility | Open; provider/legal review required |
| ADR-004 | Commission and subscription model | Revenue calculation, invoicing and financial ledger treatment | Open; business decision |
| ADR-005 | Verification partner/SOP model | Who checks identity, seller authority, land evidence and inspections | Open; operations/legal design required |
| ADR-006 | Search implementation | PostgreSQL-only launch vs managed search engine | Proposed PostgreSQL/PostGIS first; validate with load tests |
| ADR-007 | Queue provider and delivery guarantees | Worker reliability, persistence and operational cost | Open; DB outbox mandatory regardless |
| ADR-008 | Analytics platform | Privacy, event schema, reporting and cost | Open |
| ADR-009 | Media processing/scanning provider | File safety, derivatives and video support | Open; mandatory controls specified |
| ADR-010 | Legal entity and country rollout | Contracting party, data controller, tax and payments | Open; professional advice required |
| ADR-011 | Grouped/fleet inventory | Whether to support one advertisement for multiple interchangeable units | Deferred; individual assets in v1 |
| ADR-012 | iOS roadmap | Cross-platform support and release cost | Deferred; Android first |

No developer should resolve an open ADR by choosing a provider ad hoc inside application code.

---

## 22. Risks and mitigations

| Risk | Impact | Required mitigation |
|---|---|---|
| Marketplace launched with too few quality listings | Low customer conversion and weak trust | Focus on Mwanza supply acquisition; category/locality launch gates |
| Asset/listing model conflated | Expensive schema and workflow refactor | Approve domain model and test representative real-world cases before coding |
| Double booking or duplicate payment effects | Financial loss and reputational damage | Transactional booking locks, idempotency, durable webhook inbox, ledger and concurrency tests |
| Land/property misrepresentation | Customer harm and legal/reputational exposure | Precise verification scope, evidence SOPs, disclosures and qualified review |
| Fraudulent sellers or listings | Financial/customer harm | Identity and authority checks, moderation, reporting and risk operations |
| Cross-country legal mismatch | Regulatory action or blocked services | Country activation checklist and local professional review |
| Poor East African latency | Abandonment and failed uploads | Real network benchmarks, CDN/media optimization and region selection |
| Vendor outage or lock-in | Service interruption and migration cost | Backups, export tests, provider adapters and documented recovery/migration plans |
| Sensitive document leak | Severe privacy and trust impact | Private buckets, short-lived access, audit logs, least privilege and incident runbook |
| Two-client feature drift | Maintenance burden | OpenAPI-generated client, contract tests and feature parity checklist |
| Uncontrolled operating cost | Unsustainable unit economics | Per-service budgets, usage alerts, storage/media budgets and staged scaling |
| Staff abuse or compromised admin account | Data exposure and fraud | MFA, least privilege, audit trails and privileged access review |

---

## 23. Cost and capacity planning requirements

Do not choose paid provider plans solely by their headline monthly price. Build a forecast using realistic usage assumptions.

At minimum, estimate three scenarios: pilot, early growth and regional scale. Model:
- Monthly active users and concurrent sessions.
- Listing counts and listing updates.
- Searches per user and map interactions.
- Images uploaded per listing, average source size and generated variants.
- Private document volume and retention period.
- API request volume and database query mix.
- Booking/payment attempts and provider fees.
- SMS, email and push volume.
- Background job volume.
- Log/monitoring retention.
- Android build and distribution frequency.

Set budget alerts and ownership for Vercel, Render, Neon, R2, maps, SMS/email, payment providers, EAS and monitoring. Establish maximum upload and media-transcoding budgets per account/listing to prevent abuse and runaway cost.

---

## 24. Documentation and governance

The repository must maintain:
- This product/technical `SPEC.md`.
- Approved architecture decision records (`docs/adr/`).
- ERD and data dictionary.
- API OpenAPI specification.
- Category schema and country configuration catalogue.
- Payment provider integration and reconciliation runbook.
- Verification and moderation SOPs.
- Threat model and security controls.
- Privacy/data retention matrix.
- Deployment, incident and disaster recovery runbooks.
- Release notes and supported mobile API versions.

Changes to asset identity, listing semantics, transaction state machines, financial ledger, verification claims, authorization model or country activation must receive explicit architecture/product review before implementation.

---

## 25. Implementation work packages

The first engineering plan should be organized into work packages rather than beginning with screens alone.

1. **WP-01 Product/domain validation:** interviews, user journeys, terminology, category attributes, transaction modes and supply-side workflows.
2. **WP-02 Architecture decisions:** hosting-region benchmarks, identity provider, payment model, legal entity/country readiness and media controls.
3. **WP-03 Repository/infrastructure foundation:** monorepo, environments, CI, logging, secrets, deployment and database migrations.
4. **WP-04 Identity/party/authorization:** accounts, organizations, memberships, permissions and audit.
5. **WP-05 Asset/listing/catalogue:** asset hierarchy, typed details, listings, offers, media, moderation and bulk import.
6. **WP-06 Discovery:** search, filters, map, SEO, locality data and saved listings.
7. **WP-07 CRM/deals:** enquiries, conversations, viewings, negotiation and deal records.
8. **WP-08 Booking engine:** availability, holds, concurrency, booking policies and state machine.
9. **WP-09 Financial core:** provider adapters, idempotent webhooks, payment attempts, refunds, double-entry ledger and reconciliation.
10. **WP-10 Trust/safety:** verification cases, private evidence, reporting, risk queue and review controls.
11. **WP-11 Web experience:** public site, customer workspace, seller workspace and operations interface.
12. **WP-12 Android:** navigation, authentication, search, listing creation, camera/location, notifications and release builds.
13. **WP-13 Production readiness:** penetration testing, load testing, restore drills, runbooks, support training and launch gate review.

Dependencies must be respected: the booking/payment UI must not be built against placeholder state transitions; the seller verification badge must not be released before its verification claim and operating procedure are approved.

---

## 26. Open product questions

These are business decisions that require discovery and must not be invented by engineers:

1. Which exact accommodation supply types are included in the Mwanza pilot, and who is responsible for calendar accuracy?
2. Will any initial car rentals be self-drive, chauffeur-driven or both, and what insurance/driver evidence is required?
3. What seller categories are permitted to publish land and property listings, and what authorization evidence is required?
4. Will SpaceCadet charge listing fees, subscriptions, booking commissions, success fees or a combination? Which are included in pilot?
5. Will enquiries reveal phone/WhatsApp contact immediately, after login, or only after a platform conversation begins?
6. What is the cancellation/refund policy for each managed rental category?
7. What support hours and incident response can the initial team actually sustain?
8. Which East African countries are second and third after Tanzania, based on supply, demand, payments and compliance readiness?
9. Will customer-facing language launch in English and Kiswahili simultaneously or in a staged rollout?
10. Which categories should be visible at launch versus represented in the data model but held behind a feature flag?

---

## 27. Glossary

| Term | Meaning |
|---|---|
| Asset | The real-world property/item being represented |
| Asset unit | Independently identifiable or reservable unit |
| Party | Individual or organization that owns, manages or transacts |
| Listing | Public advertisement about an asset |
| Offer | Commercial terms attached to a listing |
| Enquiry | Customer expression of interest |
| Viewing | Scheduled inspection or appointment |
| Negotiation offer | Customer/seller proposed transaction terms |
| Deal | Record of accepted or progressing negotiated terms |
| Booking | Reservation of a rentable unit for a time range |
| Hold | Temporary inventory reservation pending confirmation/payment |
| Payment intent | Instruction to collect or return a defined amount |
| Payment attempt | Individual call/interaction with a payment provider |
| Ledger | Immutable accounting record of financial effects |
| Verification case | Review of a specific identity/authority/asset claim |
| Country activation | Formal operational approval to provide defined features in a country |
| Managed transaction | Transaction whose defined steps are facilitated by SpaceCadet |
| External transaction | Transaction negotiated/completed between customer and seller outside SpaceCadet |

---

## 28. Official technical references

Provider documentation changes. Re-check the relevant documentation and product plans at implementation time. The links below support platform capability statements in this specification; they do not replace load testing or account-specific validation.

### Vercel
- [Configuring regions for Vercel Functions](https://vercel.com/docs/functions/configuring-functions/region)
- [Vercel global network and regions](https://vercel.com/docs/regions)

### Render
- [Render regions](https://render.com/docs/regions)
- [Render private networking](https://render.com/docs/private-network)
- [Render background workers](https://render.com/docs/background-workers)
- [Render monorepo support](https://render.com/docs/monorepo-support)

### Neon
- [Neon documentation](https://neon.com/docs)
- [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)
- [Neon branching](https://neon.com/docs/introduction/branching)
- [Neon point-in-time restore](https://neon.com/docs/introduction/point-in-time-restore)

### Cloudflare R2
- [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/)
- [R2 object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)

### Expo
- [Expo Build](https://docs.expo.dev/build/)
- [Build APKs for Android devices](https://docs.expo.dev/build-reference/apk/)
- [Expo app distribution](https://docs.expo.dev/distribution/introduction/)

---

## 29. Final implementation rule

**Do not start by building a collection of pages. Start by validating the asset, listing, offer, deal, booking, payment and verification models.** Once those models and the open architecture decisions are approved, implement the shared platform foundation, then deliver user experiences against stable contracts.

The success of SpaceCadet will depend less on how many technologies it uses and more on whether it represents real assets accurately, handles money and reservations correctly, earns trust, works on East African networks and can operate responsibly in each country it enters.
