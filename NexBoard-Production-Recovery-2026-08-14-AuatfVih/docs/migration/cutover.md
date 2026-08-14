# Base44 migration and cutover runbook

## Preparation

1. Export and checksum every Base44 entity and asset manifest. Store the immutable backup outside the application repository.
2. Deploy independent staging infrastructure and complete the deployment checklist.
3. Put exported JSON in `server/migration-data/base44/<Entity>.json` or set `BASE44_EXPORT_DIR`; never commit production exports.
4. Run `npm run migrate:base44:dry-run`. Resolve malformed IDs, missing owners, duplicate emails, inaccessible assets, and unmatched Stripe records.
5. Run schema/RLS tests, all builds, and two-client staging tests.

## Resumable phases

```powershell
npm run migrate:base44:users
npm run migrate:base44:projects
npm run migrate:base44:assets
npm run migrate:base44:billing
npm run migrate:base44:verify
```

Each imported source record is written to `migration_state` with target ID, status, attempts, checksum/details, and error. Successful phases can be retried safely. Users are created in Supabase Auth with their verified email/legacy ID, but not a copied password. Project IDs/object IDs/share IDs remain stable where practical. Asset bytes stream to R2 while a SHA-256 checksum is calculated. Billing migration preserves exact Stripe IDs and reports unmatched entries rather than creating subscriptions.

## Canary and final delta

1. Enable independent flags for staff/test accounts in staging, then a small production canary.
2. Compare user, project, object, asset byte/checksum, membership, share, customer, subscription, and entitlement counts.
3. Monitor sync failures/conflicts, failed uploads, webhook state, worker backlog, authorization denials, and customer reports.
4. Migrate all accounts/projects/assets/billing while legacy remains the source of truth.
5. Announce a short write freeze. Stop new Base44 writes and record its timestamp.
6. Run `npm run migrate:base44:delta`, then `npm run migrate:base44:verify` until every required record is verified or appears in an explicit exception report.
7. Deploy frontend variables selecting `nexboard`, all new flags true, and Base44 fallback false. Switch production reads/writes once—do not dual-write indefinitely.
8. Keep the immutable export and a read-only rollback release during the observation window. A rollback must also reverse DNS/release flags; do not merge two diverged writable databases.

## Account recovery

Imported users sign in with Google when the verified email matches, or request a Supabase password-reset email. Support verifies ownership through normal policy and can inspect `migration_status`; staff never asks for or creates a reusable password on the user’s behalf.

## Final removal gate

After the observation window has zero unexplained divergence and recovery/restore drills pass:

1. Archive `server/scripts/migrate-base44.ts`, reports, and encrypted exports in controlled storage.
2. Remove `@base44/sdk`, `@base44/vite-plugin`, the rollback facade, `src/lib/app-params.js`, Base44 URL-token parsing, Base44 env variables, and archived `base44/` source from the production tree.
3. Replace any compatibility `app_records` usage chosen for normalization.
4. Search source/config/build output for `base44`, its hosted domains, and legacy token keys.
5. Build and smoke test again with no Base44 package installed and no Base44 variables available.

The repository intentionally retains the rollback branch until this production-only gate is satisfied; deleting it before the real data migration would violate the safe staged migration requirement.
