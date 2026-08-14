# NexBoard independent production runbook

This is the authoritative deployment, migration and recovery entry point. NexBoard production uses Vercel plus Supabase and has no Base44 runtime, callback, data path or rollback dependency.

## Services and ownership

| Service | Purpose | Secret owner |
|---|---|---|
| Vercel project | React build, same-origin `/api`, scheduled worker drain | Product operator |
| Supabase Auth | Email/password, confirmation, reset, Google, TOTP | Product operator |
| Supabase PostgreSQL | Authoritative data, RLS, operations, jobs | Product operator |
| Supabase Storage | Default private asset store | Product operator |
| Cloudflare R2 (optional) | High-volume private asset store | Product operator |
| Stripe | Workspace subscriptions and webhook events | Finance/operator |
| Google Cloud | Google sign-in branding and Drive OAuth | Product operator |
| Email provider | Auth mail through Supabase; transactional worker mail | Product operator |
| ONLYOFFICE (optional) | Embedded Office editing | Product operator |

Use distinct resources for preview/staging/production. Browser variables may contain only public URLs, Supabase publishable keys and a Stripe publishable key. Database URLs, service-role keys, Stripe/Google/email/R2/Office secrets and encryption keys are server-only Vercel variables.

## 1. Reproducible release checks

Run from the repository root:

```powershell
npm ci
npm audit --audit-level=high
npm run lint
npm run typecheck:all
npm run test:all
npm run test:coverage:critical
npm run test:browser
npm run benchmark:core
npm run build:all
npm run report:bundle
```

CI additionally starts Supabase and runs pgTAP, scans secrets/dependencies, creates a CycloneDX SBOM and scans the API container with Trivy. Do not suppress build warnings or bypass a failed budget.

## 2. Supabase database and Auth

1. Create/link the environment-specific project and obtain the publishable key, service-role key and pooler/direct database URLs.
2. Inspect migration state: `npx supabase migration list --db-url <direct-url>`.
3. Apply forward-only migrations: `npx supabase db push --db-url <direct-url> --yes`.
4. Run pgTAP against a disposable/local project: `npm run test:db`.
5. Run the validation queries documented in each migration and check project-owner invariants, storage reconciliation status, pending jobs and invalid roles before deployment.
6. In Auth URL Configuration, set the canonical production Site URL and allow exact URLs for `/auth/callback`, `/auth/confirm` and `/auth/reset-password` on production and staging. Never leave localhost as the production Site URL.
7. Enable email/password and confirmations. Configure a real SMTP provider or Supabase custom SMTP so confirmation and reset mail is deliverable. Verify link and six-digit OTP templates in a real mailbox.
8. For Google, add Supabase's exact `https://<project-ref>.supabase.co/auth/v1/callback` to the Google OAuth web client, put that client ID/secret in Supabase Auth Providers, and brand the Google consent screen as NexBoard.
9. Grant the first admin only after the user exists: `npm run admin:grant -- owner@example.com owner`, then require TOTP/AAL2.

The production migration sequence is database additions, retry-safe backfill, validation, server support, frontend flag, validation, then old-path removal. Never reverse migration history; create a forward-fix migration.

## 3. Vercel environment

Required browser values:

```text
VITE_BACKEND_PROVIDER=nexboard
VITE_APP_URL=https://nexboard-silk.vercel.app
VITE_API_URL=/api
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<public-key>
VITE_ENABLE_NEW_AUTH=true
VITE_ENABLE_NEW_SYNC=true
VITE_ENABLE_NEW_STORAGE=true
VITE_ENABLE_NEW_BILLING=true
```

Required server values are defined and validated in `server/.env.example` and `server/src/config.ts`. At minimum configure `APP_URL`, `API_URL`, `ADMIN_URL`, `CORS_ORIGINS`, database URL, Supabase URL/service key and `CRON_SECRET`. Use Vercel encrypted variables for Production/Preview/Development as appropriate. Remove duplicate/misspelled keys instead of depending on them.

Deploy with `npx vercel --prod --yes`. `vercel.json` builds shared contracts, API and frontend; rewrites `/api/*` into the Fastify function; sends other routes to the SPA; applies CSP/security headers; and runs a daily authenticated maintenance drain compatible with Vercel Hobby. Normal API traffic also drains a small leased batch after responses, so user-triggered jobs do not wait for the daily schedule. A dedicated always-on worker or more frequent cron can be enabled later without changing job semantics. Verify:

```text
GET /api/v1/healthz
GET /api/v1/readyz
GET /pricing
GET /faq
GET /auth
GET /sitemap.xml
GET /robots.txt
```

Then create two test accounts and verify email confirmation, Google, project creation, Free upload, storage category, private isolation, manual save, offline recovery and guest review. A deployment is not accepted only because the home page returns 200.

## 4. Assets and uploads

Supabase Storage is the default private fallback. For R2, create an environment-specific private bucket, scoped credentials, exact-origin CORS and multipart lifecycle cleanup. Configure `R2_*` only on Vercel server functions. Never put storage secrets in `VITE_*`.

Acceptance requires exact-size completion checks, MIME/signature classification, storage reservation release after abort/expiry, access denial for unrelated users, multipart behavior for a large file, Drive/Office streaming and a completed storage reconciliation. Ordinary uploads must work on Free; only attachment to AI context must show the paid AI-file gate.

## 5. Stripe

1. Rotate any key that has appeared in chat, source, shell history or screenshots before production use.
2. Create one active recurring Price for each Pro monthly/yearly and Ultra monthly/yearly offering.
3. Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`, `STRIPE_PRICE_ULTRA_MONTHLY`, and `STRIPE_PRICE_ULTRA_YEARLY` as server-only Vercel variables. A `prod_` value is accepted only when exactly one active Price matches the requested month/year interval.
4. Configure the webhook at `https://<canonical-domain>/api/v1/webhooks/stripe` for checkout completion, subscription create/update/delete, invoice paid/payment failed and customer updates.
5. Configure Customer Portal and test trial, upgrade, downgrade, cancellation, renewal failure, recovery, replay and out-of-order events in Stripe test mode.

Access changes only after a signed webhook. Checkout uses operation-scoped idempotency; customers are idempotent per workspace; past-due access follows catalogue grace days.

## 6. Google Drive, email, AI and Office

Google Drive is separate from Google sign-in. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and the exact Drive callback `https://<canonical-domain>/api/v1/integrations/google_drive/callback`. Add the browser origin to the Picker API and configure `VITE_GOOGLE_PICKER_API_KEY` only if Picker is enabled. Test import, streaming download, export back to Drive and token revocation.

Configure transactional email server-side and fixed Contact/Careers recipients. Auth confirmation/reset SMTP is configured in Supabase separately. Provider-backed Valentara models require server-side AI keys; the deterministic key-free board-action mode remains available without pretending an external model ran. ONLYOFFICE needs an HTTPS URL and matching JWT secret on both sides.

## 7. Domains and callbacks

Add the custom domain in Vercel and keep the `vercel.app` alias during DNS propagation. Update all of the following together:

- Vercel `APP_URL`, public app URL and CORS origins;
- Supabase Site URL and redirect allowlist;
- Google OAuth authorized origins/callbacks;
- Google Picker origins and Drive callback;
- Stripe webhook/portal return URLs;
- sitemap/canonical domain and Search Console/Bing properties;
- storage CORS.

Test direct loads of `/auth`, `/auth/callback`, `/Dashboard`, `/Canvas`, `/pricing`, `/templates`, `/faq` and one unknown 404 route after the domain change.

## 8. Rollout, rollback and recovery

Enable risky capabilities using database feature flags after server support and validation. Monitor request IDs, job leases/dead letters, webhook state, storage reconciliation, operation conflict rate, email delivery and live sessions.

If a release fails:

1. Disable the affected feature flag if possible.
2. Redeploy the prior immutable Vercel deployment.
3. Preserve operations, jobs, upload sessions, Stripe events and audit logs.
4. Apply a forward-fix migration; never edit an applied migration or restore Base44.
5. Resume/requeue recoverable jobs using `docs/backend/recovery.md`.
6. Reconcile storage and billing before re-enabling the flag.

Create the clean source handoff with `scripts/create-release-zip.ps1`. The script excludes dependencies, builds, reports, logs, local environment state, Vercel/Supabase state, test artifacts and TypeScript build metadata, then writes a manifest and SHA-256 checksum.
