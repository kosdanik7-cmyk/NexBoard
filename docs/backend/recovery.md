# Backup, recovery, monitoring, and troubleshooting

## Backup policy

- Enable Supabase daily backups and point-in-time recovery at a retention level matching the business plan. Take an on-demand backup before schema releases and every migration/cutover phase.
- Export migration inputs, reports, checksums, and `migration_state` to encrypted, access-controlled storage.
- Enable R2 object versioning where available and the documented incomplete-upload/deleted-object lifecycle rules. Keep database asset metadata and R2 objects on coordinated retention schedules.
- Project snapshots are application recovery points, not database backups. Create snapshots before restore, large migrations, and user-initiated manual saves.
- Retain Stripe event IDs and audit logs independently of short-lived operational metrics.

## Quarterly restore drill

1. Create isolated recovery Supabase/R2/Railway resources; never restore over production during a drill.
2. Restore the chosen database point and a representative R2 object set.
3. deploy the matching application release and secrets for the isolated environment.
4. Verify authentication, RLS isolation, projects/objects, checksums, asset signed access, snapshot restore, subscription entitlements, and admin audit visibility.
5. Record recovery-point objective, recovery time, missing data, operator, and corrective work. A backup is not considered complete until this succeeds.

## Incident recovery order

1. Stop harmful writes using a deployment rollback or server feature flag; do not delete evidence.
2. Capture request IDs, operation IDs, job IDs, release SHA, timestamps, metrics, logs, and affected workspace/project IDs.
3. Determine whether the authority is PostgreSQL (objects/entitlements), Stripe (billing), or R2 (bytes).
4. For sync incidents, preserve IndexedDB queues on affected clients, pause compaction, compare revisions/operations, and replay only idempotent operation IDs.
5. For billing, replay verified Stripe events or run the audited subscription refresh; never grant a plan from a redirect or dashboard screenshot.
6. For storage, restore bytes first, verify checksum/metadata, then clear soft-deletion. Do not delete an object with active `asset_references`.
7. Restore into isolation, validate, then schedule the controlled production repair with an audit record.

## Monitoring alerts

Alert on API 5xx/error-rate and readiness, authentication failures, sync failures/conflict spikes, realtime disconnects, upload failures, R2 errors, webhook failures/age, job backlog/oldest job/retry exhaustion, database connections/latency/storage, email failures, billing reconciliation drift, and migration failures. Use request/operation/job IDs as correlation fields and redact authorization, cookies, tokens, email bodies, and provider responses containing secrets.

## Troubleshooting

- **Login loops:** confirm frontend origin/callback exactly matches Supabase and Google settings; inspect the session in Supabase Auth; confirm the provisioning trigger created an active profile.
- **Google button returns an error:** confirm Google client credentials are in the same Supabase environment and Google’s authorized redirect is Supabase’s callback, not the app callback.
- **API says invalid session:** compare Supabase project URL used by frontend and API; check clock/session expiry and profile suspension.
- **Canvas says saved locally:** preserve IndexedDB, check network/API readiness, fetch operations since the local revision, and reconnect. Do not clear site data.
- **Repeated sync conflict:** inspect delete/structural conflicts in `project_operations`; use snapshot/operation history to choose recovery. Field-disjoint edits should merge automatically.
- **Upload completion mismatch:** compare the upload session’s expected size/type with R2 `HEAD`, CORS headers, and browser PUT. Abort and start a new session rather than editing metadata.
- **Checkout succeeded but plan is free:** inspect signed webhook delivery and `stripe_events`; redirects intentionally do not grant access.
- **Admin MFA required:** enroll/verify TOTP in the admin app; verify the JWT has `aal2` and the user has an unrevoked admin role.
- **Worker backlog:** inspect the oldest jobs and provider configuration, then restart the worker. Retry jobs through controlled state, not duplicate manual provider calls.
