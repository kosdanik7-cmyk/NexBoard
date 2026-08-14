# NexBoard production rebuild release report

Release date: 2026-08-09  
Production application: https://www.nexboard.ca  
Immutable deployment: https://nexboard-k593mxn03-kosdanik7-9828s-projects.vercel.app  
Vercel deployment ID: `dpl_CmPeMkT9eHoV4PfLxzNHeFSmXS8w`  
Vercel inspector: https://vercel.com/kosdanik7-9828s-projects/nexboard/CmPeMkT9eHoV4PfLxzNHeFSmXS8w

## Release result

NexBoard now runs as an independent Vercel and Supabase application. The browser application, same-origin API, Supabase Auth, Postgres data model, Realtime collaboration, Storage-backed uploads, offline queue, meetings, sharing, comments, presence, analytics, board packages, entitlement model, admin surface, and canvas tooling are owned by this codebase. Production application traffic no longer depends on Base44.

This release deliberately fails closed for external services that do not yet have credentials. Checkout and provider-connect controls are disabled with a clear unavailable state instead of beginning an OAuth or payment flow that cannot finish.

## Production architecture

- Vite/React web application on Vercel, including prerendered public routes.
- Same-origin Node API under `/api/v1` with health, readiness, capabilities, sync, uploads, meetings, sharing, billing, integrations, AI, administration, and analytics boundaries.
- Supabase Auth for email/password and Google identity.
- Supabase Postgres with row-level security and 19 forward-only migrations.
- Supabase Realtime presence and project collaboration.
- Supabase Storage as the required default object-storage path; Cloudflare R2 remains an optional provider.
- Durable operation records and an offline client queue for project synchronization.
- Vercel cron/opportunistic job draining and worker health reporting.
- Vercel Analytics, Vercel Speed Insights, consent-gated Google Analytics 4, private aggregate analytics views, and an optional Parquet/Iceberg export pipeline.

The API reports the deployment identity from `APP_VERSION`, `VERCEL_GIT_COMMIT_SHA`, `VERCEL_DEPLOYMENT_ID`, `VERCEL_URL`, or the package version, in that priority order.

## Major product work included

### Canvas and interaction

- Corrected board/world/screen coordinate conversion so selection frames and object outlines stay attached while moving, zooming, panning, resizing, and rotating.
- Batched pointer updates through animation frames and kept transient drag state out of the persistence hot path.
- Added explicit per-object geometry and move adapters for the supported board object catalogue.
- Fixed marquee selection across regular tools and drawings, smaller resize handles, group transforms, layering controls, conversion actions, and equal-spacing organization.
- Included pen strokes and drawings in region export.
- Improved mobile canvas access, responsive tool surfaces, safe-area spacing, and top-bar overflow behavior.
- Added browser coverage for desktop, portrait mobile, and landscape mobile layouts.

### Persistence, collaboration, and presence

- Added project snapshots, operation sequencing, idempotency, revision/conflict handling, retry behavior, and local offline queuing.
- Suppressed routine autosave success popups; explicit saves and offline-to-online recovery still provide feedback.
- Added secure sharing, invitations, guest links, comments, private objects, presence expiry, deduplication, user identity metadata, accent colors, cursor jumping, and away/offline states.
- Added history/recycle foundations and first-class comment threads.

### Files, office tools, and exports

- Implemented a real upload lifecycle with visible validation/progress/failure states and Supabase Storage fallback.
- File upload is available on every plan; only file attachments submitted to Valentara AI are restricted to Pro and Ultra entitlements.
- Added document, spreadsheet, presentation, PDF, image, video, and board-package boundaries with safer preview states and downloadable source files.
- Added board package import/export and safer provider integration boundaries.

### Meetings, sharing, AI, and integrations

- Added independent meeting records, participants, invitations, lifecycle controls, and clear failure states.
- Added Google Drive and ClickUp OAuth/API boundaries that become available only when credentials are complete.
- Added Valentara branding, durable cross-workspace conversations, canvas-aware actions, discussion mode, plan-aware limits, screenshot support, and deterministic local fallback behavior.
- Added capability reporting so the UI never presents a provider as live when its server configuration is incomplete.

### Plans, billing, and administration

- Added the five-plan catalogue: Free, Pro, Ultra, Business, and Enterprise.
- Added authoritative entitlements and a Business seat ledger.
- Added Stripe checkout, customer portal, webhook, subscription, and entitlement boundaries. Paid controls remain disabled until production Stripe secrets and price IDs are configured.
- Added administration APIs and the admin application boundary for users, workspaces, entitlements, operations, and health.

### Public site and accessibility

- Reworked homepage/pricing copy, subtle motion, loading states, scrolling, navigation, canonical Valentara route, favicon/brand usage, and mobile responsiveness.
- Removed decorative AI-looking clutter from information-only pricing tiles.
- Added a functional live mini-canvas demonstration.
- Preserved reduced-motion behavior and eliminated tested horizontal overflow at desktop and mobile widths.

The detailed action and object contract inventory is in `docs/quality/production-action-inventory.md`.

## Database release

The local and production Supabase databases are both at 19 of 19 migrations:

1. `202607310001_initial_platform.sql`
2. `202608020002_office_workspace.sql`
3. `202608020003_auth_database_hardening.sql`
4. `202608020004_verified_identity_provisioning.sql`
5. `20260805014555_authoritative_plans_storage_uploads.sql`
6. `20260805021451_project_visibility_secure_sharing.sql`
7. `20260805024513_platform_reliability_foundations.sql`
8. `20260805031000_history_recycle_completion.sql`
9. `20260806010000_product_platform_foundations.sql`
10. `20260806020000_product_foundation_hardening.sql`
11. `20260809020308_product_analytics_reporting.sql`
12. `20260809022114_first_class_comment_threads.sql`
13. `20260809022647_independent_meeting_system.sql`
14. `20260809031500_retire_workshop_and_automation_surfaces.sql`
15. `20260809044631_business_plan_seat_ledger.sql`
16. `20260809045543_private_objects_and_decoupled_guest_links.sql`
17. `20260809050619_migrate_legacy_pincomments.sql`
18. `20260809051028_watermark_branding_entitlement.sql`
19. `20260809052337_project_plan_schema_v2.sql`

`supabase db lint --schema public --level warning --fail-on error` completed against production without schema errors.

## Verification evidence

### Automated verification

- `npm run typecheck:all`: passed.
- `npm run lint -- --no-warn-ignored`: passed.
- `npm run test:all`: 90 passed (39 application, 10 contracts, 40 server, 1 admin).
- `npm run test:browser`: 37 passed and 2 intentional mobile skips across desktop, mobile portrait, and mobile landscape projects.
- `npm run build:all`: passed with 54 prerendered public routes.
- Vercel production build: passed without TypeScript warnings.
- Bundle budget: passed.
  - Entry: 328,368 bytes, budget 330,000.
  - Largest JavaScript asset: 501,013 bytes, budget 550,000.
  - Total JavaScript: 3,674,669 bytes, budget 4,000,000.
- Core 10,000-object benchmark: passed.
  - Index: approximately 1.58 ms.
  - Spatial query: approximately 0.01 ms.
  - Selection: approximately 0.25 ms.
  - Heap growth: approximately 3.14 MB.
  - Compaction: approximately 6.12 ms.

### Live production checks

- `GET /api/v1/healthz`: HTTP 200, deployment version `dpl_CmPeMkT9eHoV4PfLxzNHeFSmXS8w`.
- `GET /api/v1/readyz`: HTTP 200, database connected and worker heartbeat healthy.
- Homepage: rendered, scrollable, and free of tested desktop/mobile horizontal overflow.
- Pricing: all five plans visible; unavailable billing controls correctly disabled.
- Google Drive integration: clearly reports unavailable and does not show a fake Connect action.
- Mini canvas: interactive object creation verified.
- Mobile canvas: top-level controls remain accessible in portrait and landscape test projects.

## Current production capability status

| Capability | Status | Production mode |
| --- | --- | --- |
| Database/Auth/Realtime | Available | Supabase |
| Object storage and uploads | Available | Supabase Storage |
| Valentara AI | Available | Local deterministic mode |
| Product analytics | Available | Vercel, GA4 consent path, Supabase aggregates |
| Stripe payments | Unavailable until configured | Fail-closed |
| Google Drive | Unavailable until configured | Fail-closed |
| ClickUp | Unavailable until configured | Fail-closed |
| Transactional application email | Unavailable until configured | Fail-closed |
| ONLYOFFICE editing service | Unavailable until configured | Fail-closed |

## Authentication status and required dashboard settings

The production Supabase Auth settings report Google enabled, signup enabled, and email auto-confirm enabled.

This means:

- Google identity is enabled in Supabase.
- Email/password signup creates a usable session without waiting for a code.
- A new email signup should not be shown a verification-code screen while auto-confirm is enabled.
- Verified-email enforcement and reliable confirmation/reset mail cannot be claimed until a production SMTP provider is connected and tested.

For production verification email, perform these steps in this order:

1. Configure production SMTP in Supabase Auth using a domain-authenticated sender.
2. Send and receive a real confirmation and password-reset message.
3. Set the Supabase Auth site URL to `https://www.nexboard.ca`.
4. Allow `https://www.nexboard.ca/auth/callback`, `https://www.nexboard.ca/auth/confirm`, and `https://www.nexboard.ca/auth/reset-password` in the redirect URL list.
5. Disable email auto-confirm only after the SMTP test succeeds.

For Google login:

1. Use a production Google OAuth web client in the Supabase Google provider settings.
2. Add the exact Supabase callback displayed by the provider page to Google Cloud, normally `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Configure the Google OAuth consent-screen app name as `NexBoard`; that controls the user-facing “Continue to NexBoard” wording.
4. Add `nexboard.ca` and `www.nexboard.ca` as authorized domains and complete Google publishing/verification requirements.
5. Keep the application return route at `https://www.nexboard.ca/auth/callback`.

## External provider activation checklist

Only environment-variable names are documented here. Do not store values in the repository or a ZIP.

### Stripe

Set these production variables in Vercel:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_PRO_MONTHLY`
- `STRIPE_PRICE_PRO_YEARLY`
- `STRIPE_PRICE_ULTRA_MONTHLY`
- `STRIPE_PRICE_ULTRA_YEARLY`
- `STRIPE_PRICE_BUSINESS_MONTHLY`
- `STRIPE_PRICE_BUSINESS_YEARLY`

Configure the Stripe webhook endpoint as:

`https://www.nexboard.ca/api/v1/webhooks/stripe`

Subscribe it to the checkout, customer, invoice, and subscription events handled by `server/src/api/billing.ts`, then perform one test-mode monthly checkout, annual checkout, portal session, successful renewal, failed renewal, upgrade, downgrade, seat update, and cancellation before enabling live mode.

Important: a live Stripe secret previously pasted into a chat must be considered compromised. Revoke and rotate it in Stripe before configuring Vercel. Never reuse that value.

### Google Drive

Set:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URL=https://www.nexboard.ca/api/v1/integrations/google_drive/callback`
- `GOOGLE_PICKER_API_KEY`
- `INTEGRATION_TOKEN_ENCRYPTION_KEY`

Enable the Google Drive and Picker APIs, configure the OAuth consent screen, add the callback URI exactly, and validate connect, list, import, export, refresh, revoke, and reconnect with a production account.

### ClickUp

Set:

- `CLICKUP_CLIENT_ID`
- `CLICKUP_CLIENT_SECRET`
- `CLICKUP_OAUTH_REDIRECT_URL=https://www.nexboard.ca/api/v1/integrations/clickup/callback`
- `INTEGRATION_TOKEN_ENCRYPTION_KEY`

Validate connect, workspace/list discovery, task creation, token refresh, revoke, and reconnect.

### Transactional application email

Set:

- `EMAIL_PROVIDER`
- `EMAIL_API_KEY`
- `EMAIL_FROM`

Domain-authenticate the sender and test project invitations and other application messages separately from Supabase Auth SMTP.

### Provider-backed AI

Set:

- `AI_PROVIDER`
- `AI_API_KEY`
- Optional plan-specific model variables documented in `.env.example`.

The app currently uses its functional local deterministic mode. Provider model quality, provider image generation, cost controls, and quota behavior require real credentials and a production evaluation set.

### Office editing

Set:

- `OFFICE_URL`
- `OFFICE_JWT_SECRET`

Run the ONLYOFFICE document server on an independently monitored host and verify callback reachability, JWT validation, saves, concurrent editing, and recovery.

### Optional Cloudflare R2

Supabase Storage is already the production default. To select R2 instead, set the complete R2 variable set documented in `.env.example`; a partial configuration remains disabled.

### Application encryption

Set high-entropy independent values for:

- `INTEGRATION_TOKEN_ENCRYPTION_KEY`
- `SHARE_SECRET_ENCRYPTION_KEY`

Store values only in the Vercel production environment and the team password/secret manager.

## Analytics status

- Vercel Analytics and Speed Insights are mounted in the application. View them in the NexBoard Vercel project under Analytics and Speed Insights after production traffic is collected.
- Google Analytics property `G-VHBQCWC7C1` loads only after analytics consent. View it in the corresponding GA4 property; browser privacy controls and consent choices can intentionally suppress events.
- Supabase migration `20260809020308_product_analytics_reporting.sql` adds content-free aggregate telemetry and private reporting views.
- The `analytics-pipeline` project is locked with `pyiceberg`, `pyarrow`, `pandas`, and `psycopg`. The CLI smoke test passed using `uv 0.12.3`.
- The exporter supports `daily_product_usage`, `product_funnel_30d`, `save_reliability_30d`, `system_health_hourly`, and `upload_reliability_30d` views and can write Parquet or append to an existing Iceberg table.
- Before scheduling exports, provision a read-only database role and set `DATABASE_URL`. Iceberg export additionally requires `SUPABASE_ICEBERG_CATALOG_URI`, `SUPABASE_ICEBERG_TOKEN`, and `SUPABASE_ICEBERG_WAREHOUSE`.

## Items that cannot be truthfully certified yet

The application code, database, fail-closed behavior, and production deployment are verified. The following external end-to-end journeys cannot be certified until the account owner supplies and configures the relevant production services:

- Charging a real Stripe payment and receiving live webhooks.
- Google Drive file selection/import/export.
- ClickUp OAuth and task operations.
- Provider-backed Valentara model and image-generation responses.
- Delivery of Supabase confirmation/reset mail through custom SMTP.
- Delivery of application invitation email through a transactional provider.
- In-browser ONLYOFFICE editing against a deployed document server.
- Scheduled Iceberg export into a provisioned Supabase Analytics Bucket/catalog.
- A separately hosted always-on worker process; production currently has healthy cron/opportunistic job draining and heartbeat reporting.

These states are visible through `/api/v1/capabilities`. The release intentionally avoids placeholder success states or fake connect buttons.

## Operational commands

From the repository root:

```powershell
npm run typecheck:all
npm run lint -- --no-warn-ignored
npm run test:all
npm run test:browser
npm run build:all
npm run report:bundle
npm run benchmark:core
```

Production health endpoints:

```text
https://www.nexboard.ca/api/v1/healthz
https://www.nexboard.ca/api/v1/readyz
https://www.nexboard.ca/api/v1/capabilities
```

No secret-bearing Vercel environment snapshots are retained in the repository or release archive.
