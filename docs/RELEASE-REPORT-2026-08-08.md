# NexBoard production release report

Release date: 2026-08-08 (America/Toronto)  
Production URL: https://www.nexboard.ca  
Vercel deployment: `dpl_B1zkUzCNRTPTAP2bPS5CWxWrcZaj`

## Executive summary

This release moves the active NexBoard product onto the independent Vercel and Supabase architecture, stabilises the canvas interaction and persistence paths, adds first-class comments and meetings, simplifies sharing and authentication, rebuilds public-site presentation, and adds privacy-conscious product and performance analytics.

The former Project Data, Team Workshop, and Automation product surfaces are retired from the frontend and runtime. Their historical database records are deliberately preserved for controlled support/export work instead of being destructively dropped.

## Shipped product work

- Canvas mutation commands now own local state, durable state, operation creation, undo history, autosave and manual save without side effects inside React state updater callbacks.
- Geometry and selection handle negative dimensions, rotation-aware bounds, drawing offsets and stable resize/drag transforms.
- Central input ownership prevents the canvas from stealing wheel, keyboard and pointer input from documents, sheets, code, PDFs and embedded editors.
- The mobile canvas exposes the important desktop commands in a dedicated Board actions sheet while retaining a compact primary tool rail.
- Uploads use the independent asset pipeline with source preservation, progress, typed classification, private access URLs and visible failure states.
- PDF, document, workbook, presentation and code objects use dedicated lazy-loaded editors/viewers instead of a generic file placeholder.
- Comments use first-class threads, replies, anchors, realtime updates and role-aware composition.
- Meetings use independent meeting, participant, note, recording, reaction and presenter state rather than legacy presence compatibility records.
- Sharing keeps internal membership separate from Guest Link access, uses six-character access codes and revokes grants only for access-affecting changes.
- Collaborator presentation uses canonical profile names, colours and signed avatar URLs.
- Google and email auth preserve the intended destination through callback, invitation, confirmation and password-recovery flows.
- Public pages now have restrained product presentation, responsive navigation, unique metadata, canonical URLs, pre-rendered route content, robots controls and a 54-route sitemap.
- Project Data, Team Workshop and Automation UI, clients, routes, workers, triggers, scopes and plan entitlements were removed. Existing historical rows remain archived.

## Analytics and observability

- `@vercel/analytics` and `@vercel/speed-insights` are mounted only after explicit analytics consent.
- Google Analytics 4 measurement ID `G-VHBQCWC7C1` is loaded only after consent and only on the production origin.
- Telemetry strips URL query strings and never intentionally sends canvas text, filenames, document contents, prompts or uploaded content.
- The API records sampled response latency and server errors into `system_metrics`.
- Private Supabase reporting views and a locked UV/PyIceberg/PyArrow/Pandas export pipeline are included under `analytics-pipeline/`.
- Vercel Web Analytics and Speed Insights are visible in the linked Vercel project after real opted-in traffic arrives. Product reporting views remain private to service/admin access.

## Database migrations

- `20260809020308_product_analytics_reporting.sql`: private product and operational analytics views.
- `20260809022114_first_class_comment_threads.sql`: comment replies and explicit anchors.
- `20260809022647_independent_meeting_system.sql`: first-class meeting records and policies.
- `20260809031500_retire_workshop_and_automation_surfaces.sql`: disables and archives retired feature execution while preserving historical data.

The first three migrations were applied and validated against the linked production project during this release. The retirement migration is checked in and idempotent, but applying it requires a Supabase management token or a production database connection in the operator environment. Runtime endpoints and worker execution are already removed in the deployed application.

## Verification evidence

- TypeScript checks: passed for frontend, contracts, API server and admin app.
- ESLint: passed with no reported errors.
- Automated tests: 76 passed, 0 failed.
- Production builds: frontend, contracts, API server and admin app all passed.
- Public pre-render: 54 routes generated.
- Bundle budget: passed; initial entry 326,132 bytes, largest lazy JavaScript chunk 501,013 bytes, total JavaScript 3,644,111 bytes.
- 10,000-object canvas benchmark: index build 1.43 ms, average spatial query 0.01 ms, average selection 0.26 ms, heap delta 3.14 MB and 1,000-operation compaction 6.18 ms.
- Live health: `/api/v1/healthz` returned 200.
- Live readiness: database connected, worker healthy and no degraded dependency was reported.
- Removed Automation, Workshop and Project Data API paths returned 404 in production.
- Desktop homepage, authenticated dashboard and production canvas loaded without browser console errors.
- Phone-width canvas exposed Zoom, Undo, Redo, Fit board, Layers, Assets, History, Comments, Team chat, Valentara AI, Present, Export, Save template, Shortcuts, Settings and ClickUp actions.

## Provider settings still owned by external dashboards

Repository code cannot create or impersonate vendor credentials. The current Vercel production environment does not list the server-side Stripe, Google Drive, email, Office or AI provider variables below, so those provider-backed actions will correctly return a configuration error until the account owner supplies them:

- Stripe: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`, `STRIPE_PRICE_ULTRA_MONTHLY`, `STRIPE_PRICE_ULTRA_YEARLY`.
- Google Drive: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URL`, and `GOOGLE_PICKER_API_KEY`.
- Transactional email: `EMAIL_PROVIDER`, `EMAIL_API_KEY`, and `EMAIL_FROM` or equivalent custom SMTP configuration in Supabase.
- Office editing: `OFFICE_URL` and `OFFICE_JWT_SECRET` for the independently operated editor service.
- Valentara hosted models: `AI_PROVIDER`, `AI_API_KEY`, and optional plan-specific model variables.

Any Stripe secret previously pasted into a chat should be considered exposed, rotated in Stripe, and replaced only through encrypted Vercel environment settings. Do not put secrets in the repository or release ZIP.

Google's consent-screen product name, logo and verified custom authentication domain are controlled in Google Cloud and Supabase Auth settings. The application now sends the correct public NexBoard callback, but that vendor-owned branding cannot be changed from frontend code.

Supabase currently has automatic email confirmation enabled. New email/password users therefore receive a session immediately instead of a verification code. To require verification messages, configure custom SMTP and enable email confirmation in Supabase; the NexBoard callback and resend flows support that mode.

## Rollback and forward-fix

The immediately preceding Vercel deployment is `dpl_G5NrpS8j2nuPe3NSVg4MVJXukSEh`. It can be promoted if an urgent frontend/API rollback is necessary. Database migrations in this release are additive or archival; prefer a forward fix rather than deleting user data or rolling schema backward.
