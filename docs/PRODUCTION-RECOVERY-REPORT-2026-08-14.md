# NexBoard critical production recovery report — 2026-08-14

Canonical production host: `https://www.nexboard.ca`

Production deployment: `dpl_AuatfVihK1cqXW8geC1PRxdHPY1w`

This report separates implemented application behavior from external account configuration. A provider is never labelled available merely because environment variables exist; capability checks fail closed and integration connections require a live provider identity check.

## Production outcome

- Vercel deployment is `READY` and aliased to `https://www.nexboard.ca`.
- `/api/healthz` returns HTTP 200 for this exact deployment.
- `/api/readyz` returns HTTP 200 with PostgreSQL connected, zero recent database failures, a fresh opportunistic worker heartbeat and no due work backlog.
- `/api/v1/capabilities` reports core authentication, database, realtime, sync and Supabase object storage available.
- No error-level Vercel runtime logs were emitted by the new deployment during release smoke testing.
- All five pending forward-only migrations were applied to production and the local/remote migration lists match.
- Production database lint reports no errors in `public`, `analytics_private`, or `extensions`.
- The historical `storage.reconcile` dead letter caused by the formerly missing `upload_sessions.purpose` column was safely retried after verifying the migration and completed. The only remaining historical dead letters are provider-blocked invitation/contact emails from before Resend was configured.

## Implemented recovery areas

### Sync and offline safety

- Nested canvas JSON accepts dynamic safe spreadsheet cell IDs, code filenames, formulas and custom fields while rejecting prototype-pollution keys.
- Operation batches are validated individually and preserve order. Valid unrelated operations continue; invalid and dependent operations receive structured rejections.
- IndexedDB schema v2 retains pending changes, quarantines invalid operations and exposes retry-after-repair plus recovery export. No workflow asks a user to clear browser data.
- Sync UI distinguishes synced, syncing, offline, waiting, conflict and quarantined states. Routine autosaves no longer produce success popups.

### Packages, projects and destructive actions

- Project creation uses one authoritative path and relies on the database owner-membership trigger, eliminating duplicate membership inserts during package import.
- Normal selected-object package export requires a clean sync and names the unsynced/quarantined object on failure.
- Password packages use authenticated encryption and pass correct-password, wrong-password, tamper, embedded/referenced asset and all-tool round trips.
- Project delete/restore and account deletion are awaited, permission checked and recoverable where applicable.

### Authentication, invitations and delivery truth

- Email/password flows are Supabase-owned and production callback routes remain on `www.nexboard.ca`.
- Google login uses the official GIS button and Supabase ID-token exchange; there is no Base44 redirect path.
- Invitations record queued, sending, sent, failed and retrying truth. Resend rotates the token and invalidates the old link.
- When application email is unavailable, NexBoard does not claim an email was sent and instead offers a secure one-time copy link.
- Contact delivery is polled from durable server state and only displays sent after provider acknowledgement.

### Canvas, tools and mobile

- Geometry is normalized, selection handles are scaled, left-to-right containment/right-to-left intersection are defined, drawings use offset movement, and spatial indexing protects large boards.
- Group creation, ungroup and group movement use atomic operations.
- Drawings participate in board/selection export bounds and adapters.
- Object sizes are centralized across every release-gated tool; tool editors own their wheel/input events and canvas shortcuts ignore editable targets.
- Mobile portrait and landscape layouts pass the complete public route, auth, accessibility and overflow suite; board actions remain reachable through the mobile action sheet.
- NexBoard brand marks are stationary across desktop, mobile and reduced motion. Other restrained page transitions remain.

### Office, presentations, files and integrations

- DOCX parsing uses a focused ZIP/XML parser; XLSX parsing uses `read-excel-file`; source Office files remain authoritative for advanced fidelity.
- Office documents use one professional object family. Presentations preserve source aspect ratio, provide editor/controller behavior and have a working exit path.
- Ordinary uploads are available to every plan. Only Valentara file ingestion is paid; verified board screenshots remain free.
- Drive, Calendar and ClickUp use distinct first-class OAuth configurations, encrypted tokens, reconnect/disconnect and live provider identity verification.
- Integration buttons are capability gated instead of opening guaranteed failures.

### Billing, plans and Valentara

- One versioned catalogue defines Free, Pro, Ultra, Business and Enterprise behavior for UI, contracts and server checks.
- Business Checkout enforces a two-seat minimum; database/webhook state, never redirect data, grants access.
- Upload and AI attachment entitlements are server authoritative.
- Key-free Valentara can produce useful board actions and requires approval for destructive selection changes. Provider model routing is ready for owner-supplied credentials.
- Board screenshots carry verified provenance and are available on Free; uploaded AI analysis remains plan gated.

### Performance, SEO, accessibility and observability

- Heavy Office parsers and help article bodies were removed from the initial JavaScript graph. Help content is generated as a static JSON resource.
- Production JavaScript is 3,545,870 bytes, the entry is 153,058 bytes and the largest lazy chunk is 483,470 bytes; every enforced bundle budget passes.
- The 10,000-object benchmark builds the spatial index in 1.58 ms, averages 0.01 ms spatial queries and 0.29 ms selections, uses 2.69 MB measured heap delta, and compacts 1,000 operations in 6.49 ms on the release machine.
- Fifty-four public routes are prerendered. Canonical, robots, sitemap and private-route exclusion tests pass.
- Vercel Analytics, Speed Insights, Google Analytics consent gating and safe internal analytics are wired.
- Key public/auth pages have no serious automated accessibility violations in the three-viewport browser matrix.

## Database changes applied

- `20260809071258_invitation_delivery_reliability.sql`
- `20260814193202_contact_delivery_truth.sql`
- `20260814195208_google_calendar_first_class_sync.sql`
- `20260814201553_integration_connection_verification_truth.sql`
- `20260814202646_ai_board_capture_provenance.sql`

These are forward-only. Existing projects, invitations, package records, assets and queued operations were not deleted.

## Verification ledger

| Gate | Result |
|---|---|
| `npm run lint` | Pass |
| `npm run typecheck:all` | Pass |
| `npm run test:all` | Pass — 107 tests |
| `npm run build:all` | Pass |
| `npm run test:browser` | Pass — 37 passed, 2 intended mobile skips |
| `npm run report:bundle` | Pass |
| `npm run benchmark:core` | Pass |
| Production migration dry run/push/list | Pass; local and remote match |
| Production `supabase db lint --level error` | Pass |
| Local `supabase test db` | Not runnable on this Windows host because Docker/PostgreSQL is not installed; production migration and lint checks passed |
| Vercel production deploy | Pass |
| Live health/readiness/capability smoke | Pass with truthful provider gates |
| New deployment error logs | No error entries during smoke window |

## External owner gates still required

The production capability endpoint currently reports these unavailable because the required account credentials are not present: Google Sign In, Google Drive, Google Calendar, ClickUp, Resend application email and ONLYOFFICE. Valentara is available in local mode. Stripe reports available, but the previously exposed live Stripe secret and webhook secret must be revoked and replaced before processing real payments.

The exact dashboard sequence, redirect URLs, variable names and verification order are in `docs/OWNER-PRODUCTION-SETUP.md`. Railway CLI access was not authorized on this machine, so `BACKGROUND_JOBS_MODE` remains `opportunistic`. This is intentional: dedicated mode must not be enabled until an independent Railway worker heartbeat is live and below 90 seconds.

## Release artifacts

- Incident map: `docs/PRODUCTION-INCIDENT-MAP-2026-08-14.md`
- Owner integration runbook: `docs/OWNER-PRODUCTION-SETUP.md`
- Critical action inventory: `docs/ACTION-INVENTORY-2026-08-14.md`
- This release report: `docs/PRODUCTION-RECOVERY-REPORT-2026-08-14.md`
