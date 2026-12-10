# SpaceCadet API contract (SPEC §8.6)

Base path: **`/api/v1`** (single convention). OpenAPI is generated from the
NestJS build and served at `/api/v1/docs` in dev/staging — that document is
the contract consumed by the web and mobile clients.

## Conventions
- Money: integer **minor units as strings** (`amountMinor: "8500000"`) + ISO
  currency + exponent metadata. Never floats (PAY-010).
- Errors: `{ error: { code, message, correlationId } }` with machine codes
  (`BOOKING_CONFLICT`, `REFUND_EXCEEDS_BALANCE`, `LISTING_NOT_PUBLISHED`, …).
- Writes that move money or hold inventory require `Idempotency-Key`.
- Auth: `Authorization: Bearer <token>` (dev adapter locally; OIDC after ADR-002).
  Public discovery routes need no token.
- Pagination: `limit`/`offset` with `meta { total, limit, offset, hasMore }`.

## Route groups
| Group | Routes |
|---|---|
| Identity | `POST /auth/login`, `POST /auth/register`, `GET /auth/me` |
| Organizations | `GET/POST /organizations`, `POST /organizations/{id}/members`, `PATCH /organizations/{id}/members/{memberId}` |
| Assets | `POST/GET /organizations/{partyId}/assets`, `GET /assets/{id}`, `POST /assets/{id}/parties` |
| Discovery | `GET /listings` (filters), `GET /map/listings`, `GET /listings/{slugOrId}` |
| Listings | `POST /listings`, `POST /listings/{id}/offers`, `PATCH /listings/offers/{offerId}/price`, `submit/publish/pause/moderation-hold`, save/unsave |
| CRM | `POST /offers/{id}/enquiries`, `GET /seller/enquiries`, `GET /me/enquiries`, conversations/messages, `POST /enquiries/{id}/viewings` |
| Deals | `POST /enquiries/{id}/offers`, `POST /negotiation-offers/{id}/respond`, `GET /deals/{id}`, `POST /deals/{id}/events` |
| Bookings | `POST /offers/{id}/booking-holds`, `GET /bookings/{id}`, `confirm/cancel/check-in/complete/no-show`, `GET /me/bookings` |
| Payments | `POST /payment-intents`, `GET /payment-intents/{id}`, `POST /refunds` (staff), `POST /webhooks/sandbox` (signed) |
| Verification | `POST /verification/cases`, `POST …/evidence`, `POST /verification/evidence/{id}/access`, `POST …/decide` |
| Reviews | `POST /reviews`, `GET /listings/{id}/reviews` |
| Ops | staff-gated queues under `/ops/*` |

## Versioning
`/v1` stays backward-compatible for installed mobile versions (§8.6/§14.7).
Breaking changes ship as `/v2` with a compatibility window.

## Local demo
`POST /api/v1/demo/seed` (disabled in production) creates five published
Mwanza listings under “Lakeview Stays Ltd” for end-to-end exercise.
Demo logins (dev adapter): `zuhura@`, `seller@`, `admin@spacecadet.example`
(password `demo-password-123`).
