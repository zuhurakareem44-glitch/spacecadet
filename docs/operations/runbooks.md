# SpaceCadet runbooks (SPEC §16.4)

Operational procedures that must exist before public launch (§20.4/§20.5).
Each runbook names an owner role; a runbook without an owner is a draft.

## Deploy & rollback (§14.5, §13.5)
1. Merge to `main` only via PR with green CI (lint/typecheck/test/build + gitleaks).
2. Migrations are expand/contract and reviewed SQL (`packages/database/migrations`).
3. Deploy API+worker from the same commit; then web; run `/api/v1/health` + smoke search.
4. Rollback **code** freely (previous image). Schema rollback = forward-fix or documented restore — never assume code rollback reverses a migration.

## Database restore (RPO 15m / RTO 4h targets, §13.3)
1. Restore Neon PITR to a new branch; compare `bookings`/`payment_intents` counts against provider reports.
2. Reconcile R2 object keys against `listing_media`/`verification_evidence` rows.
3. Replay `outbox_events` pending rows: the worker is idempotent via its inbox.
4. Prove the restore with the §15.2 booking/webhook tests against the restored branch before cutover. **Backups are not proven until a restore drill succeeds.**

## Payment provider outage / duplicate or missing webhook
1. Webhooks are stored first (`provider_events`), so nothing is lost during an outage.
2. Duplicates dedupe on `(provider_account, provider_event_id)` — safe to ask the provider to redeliver.
3. Morning-after: import settlement files into `reconciliation_batches`; triage `reconciliation_items` with outcome ≠ `matched`. Owner: finance operator. Alert: webhook backlog or any mismatch older than 24h.

## Suspected fraud / compromised staff account
1. Suspend the account (`users.status`), revoke sessions at the IdP, preserve `audit_logs`.
2. Hide affected listings (`moderation_hold`) — history is kept, availability ends immediately.
3. Review `risk_flags` + `moderation_actions`; appeal path exists (TRU-007/OPS-003).

## Private document exposure
1. Revoke affected R2 credentials/URLs immediately; evidence access is short-lived signed URLs only.
2. Query `verification_access_logs` for the evidence ids; notify DPO/legal per breach procedure (§12.3).
3. Rotate bucket policies; confirm no public bucket ever held evidence (§9.1).

## Queue backlog / worker crash
1. The DB outbox is the truth — check `outbox_events` depth by status; restart the worker, it replays (§13.4).
2. `dead_letter` rows need an owner decision: fix handler, then reset status to `pending` (attempts preserved for forensics).

## Android release signing emergency
1. EAS credentials live in Expo's secret store; recovery requires the account owner (zuhurakareem44@gmail.com). Two-person rule for key export.
2. Ship a hotfix binary; OTA updates cannot change native code or API-major contracts (§14.7).

## Privacy request (§12.3)
1. Triage in `privacy_requests` (access/correction/export/deletion); clock starts at receipt.
2. Export from relational rows + consents; deletion respects lawful retention (payments, audit, verification evidence).
