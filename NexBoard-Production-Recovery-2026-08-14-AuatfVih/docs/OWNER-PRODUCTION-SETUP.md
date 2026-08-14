# NexBoard production setup for the owner

This guide configures the external services that NexBoard cannot create without the account owner. The application code is already wired to the URLs and variable names below. Never paste secret values into chat, source code, screenshots, tickets, or the release ZIP.

Canonical production site: `https://www.nexboard.ca`

## Before anything else: rotate exposed Stripe credentials

The previously shared Stripe live secret and webhook signing secret must be treated as compromised.

1. Open [Stripe API keys](https://dashboard.stripe.com/apikeys).
2. Roll or revoke the exposed live secret key.
3. Open **Developers → Webhooks**, replace the exposed endpoint secret by rolling it or creating a new endpoint.
4. Store replacements only in Vercel and Railway. Do not put them in `.env.example` or a local file that will be zipped.

## 1. Vercel

1. Open the Vercel dashboard and select the `nexboard` project.
2. Open **Settings → Environment Variables**.
3. Add the values in this guide to **Production**. Use separate test credentials for Preview.
4. A server secret must never begin with `VITE_`. Only intentionally public browser values use that prefix.
5. After every variable change, open **Deployments** and redeploy the latest source, or run `vercel --prod`. Vercel variables apply only to new deployments.
6. Verify `https://www.nexboard.ca/api/v1/capabilities`, then sign in as the owner and open **Profile → Integrations** for the safe missing-variable diagnostics.

Required core variables in Vercel:

| Key | Value type |
|---|---|
| `NODE_ENV` | `production` |
| `APP_URL` | `https://www.nexboard.ca` |
| `API_URL` | `https://www.nexboard.ca/api` |
| `ADMIN_URL` | `https://www.nexboard.ca/admin` |
| `CORS_ORIGINS` | `https://www.nexboard.ca` |
| `DATABASE_URL` | Supabase pooler/PostgreSQL connection string; secret |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Supabase secret/service key; secret |
| `VITE_SUPABASE_URL` | Same public project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Same public publishable key |
| `VITE_APP_URL` | `https://www.nexboard.ca` |
| `VITE_API_URL` | `/api` |
| `VITE_BACKEND_PROVIDER` | `nexboard` |
| `VITE_ENABLE_BASE44_FALLBACK` | `false` |
| `SHARE_SECRET_ENCRYPTION_KEY` | Independent random 32-byte secret |
| `INTEGRATION_TOKEN_ENCRYPTION_KEY` | A different random 32-byte secret |

Generate each encryption key independently with a password manager or `openssl rand -base64 32`. Do not reuse a Stripe, Supabase, JWT, or OAuth secret.

Official reference: [Vercel environment variables](https://vercel.com/docs/environment-variables).

## 2. Stripe billing

Start in **test mode**.

1. Open [Stripe Product catalog](https://dashboard.stripe.com/test/products).
2. Create recurring monthly and yearly Prices for:
   - Pro: CAD $14 monthly; CAD $120 yearly.
   - Ultra: CAD $32 monthly; CAD $288 yearly.
   - Business: CAD $36 per seat monthly; CAD $348 per seat yearly. NexBoard enforces at least two seats.
3. Copy the six IDs beginning with `price_`. A `prod_` ID is not a Checkout price.
4. In Vercel Production and the Railway worker, add:
   - `STRIPE_SECRET_KEY`
   - `STRIPE_PRICE_PRO_MONTHLY`
   - `STRIPE_PRICE_PRO_YEARLY`
   - `STRIPE_PRICE_ULTRA_MONTHLY`
   - `STRIPE_PRICE_ULTRA_YEARLY`
   - `STRIPE_PRICE_BUSINESS_MONTHLY`
   - `STRIPE_PRICE_BUSINESS_YEARLY`
5. Open **Developers → Webhooks → Add destination** and set:
   - URL: `https://www.nexboard.ca/api/v1/webhooks/stripe`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `invoice.payment_failed`, and `customer.updated`.
6. Put the endpoint signing secret in Vercel and Railway as `STRIPE_WEBHOOK_SECRET`.
7. Redeploy Vercel and the worker.
8. In test mode, verify Pro, Ultra, Business quantity 2, Business quantity 6, billing portal, failed payment, cancellation, and webhook receipt.
9. Only after all tests pass, repeat with newly rotated live credentials and live `price_` IDs.

`STRIPE_PUBLISHABLE_KEY` is not needed by the current server-hosted Checkout flow. Official references: [Stripe products and Prices](https://docs.stripe.com/products-prices/how-products-and-prices-work) and [subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks).

## 3. Resend application email

1. Open [Resend Domains](https://resend.com/domains).
2. Add `updates.nexboard.ca`.
3. In the DNS provider for `nexboard.ca`, add the exact SPF, DKIM and MX records Resend shows. Add a DMARC record as a deliverability safeguard.
4. Wait until Resend shows **Verified**.
5. Create a domain-scoped sending API key for `updates.nexboard.ca`.
6. Add these to Vercel Production and the Railway worker:
   - `EMAIL_PROVIDER=resend`
   - `EMAIL_API_KEY` = the application-mail Resend key
   - `EMAIL_FROM=NexBoard <notifications@updates.nexboard.ca>`
   - `CONTACT_EMAIL=nexboard@valentara.ca`
7. Redeploy both services.
8. Submit the Contact form and send a real invitation. The UI must first say queued, then sent only after Resend acknowledges.

Official reference: [Resend domain verification](https://resend.com/docs/dashboard/domains/introduction).

## 4. Supabase Auth email and verification codes

The default Supabase sender is not a production mail service and can refuse external recipients. Configure custom SMTP.

1. In Resend, verify the separate subdomain `auth.nexboard.ca` and create a separate key for Auth email.
2. Open Supabase → your NexBoard project → **Authentication → SMTP Settings**.
3. Enable custom SMTP and enter:
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: the separate Auth Resend key
   - Sender email: `no-reply@auth.nexboard.ca`
   - Sender name: `NexBoard`
4. Open **Authentication → URL Configuration**:
   - Site URL: `https://www.nexboard.ca`
   - Redirect URLs: `https://www.nexboard.ca/auth/callback`, `https://www.nexboard.ca/auth/confirm`, `https://www.nexboard.ca/auth/reset-password`
5. Enable email confirmation.
6. In **Authentication → Email Templates**, ensure signup confirmation contains both `{{ .ConfirmationURL }}` and `{{ .Token }}` so the link and six-digit code both work.
7. Test signup, code resend, confirmation link, password reset, and invite continuation with Gmail and Outlook addresses that are not Supabase team members.

Official references: [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## 5. Google Sign In branding and GIS

This is distinct from Drive and Calendar OAuth.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select the production NexBoard project.
2. Open **Google Auth Platform → Branding**. Set app name `NexBoard`, homepage `https://www.nexboard.ca`, privacy `https://www.nexboard.ca/privacy`, terms `https://www.nexboard.ca/terms`, the NexBoard logo, support email, and authorized domain `nexboard.ca`.
3. Under **Audience**, choose External, add test users while testing, then publish for production access.
4. Under **Clients**, create a Web application client named `NexBoard Web Sign In`.
5. Add Authorized JavaScript origin: `https://www.nexboard.ca`.
6. Put the client ID—not its secret—in Vercel Production as both:
   - `GOOGLE_AUTH_CLIENT_ID`
   - `VITE_GOOGLE_AUTH_CLIENT_ID`
7. In Supabase → **Authentication → Providers → Google**, enable Google and use the same client ID. Configure the provider as required by the dashboard; NexBoard’s browser uses the official GIS ID token and `signInWithIdToken`, so it does not redirect the user to a Base44 or random project hostname.
8. Redeploy. Test an existing email/password account and a new Google account; the existing identity must not be duplicated.

Official references: [Google Identity Services setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [Supabase ID-token sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithidtoken).

## 6. Google Drive

Use a separate OAuth client from Google Sign In.

1. In Google Cloud, enable **Google Drive API** and **Google Picker API**.
2. Create a Web application OAuth client named `NexBoard Drive Production`.
3. Authorized JavaScript origin: `https://www.nexboard.ca`.
4. Exact redirect URI: `https://www.nexboard.ca/api/v1/integrations/google_drive/callback`.
5. Configure the consent screen scopes `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.file`.
6. Create a Google API key restricted to website referrer `https://www.nexboard.ca/*` and the Google Picker API.
7. Add to Vercel Production:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_PICKER_API_KEY`
   - `GOOGLE_OAUTH_REDIRECT_URL=https://www.nexboard.ca/api/v1/integrations/google_drive/callback`
   - `INTEGRATION_TOKEN_ENCRYPTION_KEY` (the same integration key used by the API, not an OAuth secret)
8. Redeploy, then use **Profile → Integrations → Google Drive → Verify**.
9. Test connect, account identity, Picker selection, ordinary files, Docs/Sheets/Slides conversion, export to Drive, reconnect and disconnect.

Official references: [Google Picker](https://developers.google.com/workspace/drive/api/guides/picker) and [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

## 7. Google Calendar

Use another separate OAuth client.

1. Enable **Google Calendar API** in the same Google Cloud project.
2. Create a Web application client named `NexBoard Calendar Production`.
3. Exact redirect URI: `https://www.nexboard.ca/api/v1/integrations/google_calendar/callback`.
4. Add the Calendar scopes requested by the app: Calendar list read access and event read/write access. Google recommends the narrowest scopes that meet the product behavior.
5. Add to Vercel Production:
   - `GOOGLE_CALENDAR_CLIENT_ID`
   - `GOOGLE_CALENDAR_CLIENT_SECRET`
   - `GOOGLE_CALENDAR_OAUTH_REDIRECT_URL=https://www.nexboard.ca/api/v1/integrations/google_calendar/callback`
   - `INTEGRATION_TOKEN_ENCRYPTION_KEY`
6. Add the Calendar credentials and integration encryption key to Railway too, because incremental synchronization runs in the worker.
7. Redeploy both. Verify connect, writable calendar list, create/update/delete, Planner linking, timezone, external edit ingestion, expired sync-token recovery, reconnect and disconnect.

Official reference: [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth). A focused checklist also exists in `docs/MANUAL-GOOGLE-CALENDAR-SETUP.md`.

## 8. ClickUp

1. Sign into ClickUp as a Workspace owner or admin.
2. Click avatar → **Settings → Apps → Create new app**.
3. Name it `NexBoard`.
4. Exact redirect URL: `https://www.nexboard.ca/api/v1/integrations/clickup/callback`.
5. Add to Vercel Production:
   - `CLICKUP_CLIENT_ID`
   - `CLICKUP_CLIENT_SECRET`
   - `CLICKUP_OAUTH_REDIRECT_URL=https://www.nexboard.ca/api/v1/integrations/clickup/callback`
   - `INTEGRATION_TOKEN_ENCRYPTION_KEY`
6. Redeploy and use **Profile → Integrations → ClickUp → Verify**.
7. Test authorized Workspace discovery, Spaces/Lists, create and update task, attachment/comment action, reconnect and disconnect.

Official reference: [ClickUp OAuth authentication](https://developer.clickup.com/docs/authentication).

## 9. Railway dedicated worker

Do not change Vercel to dedicated mode before the heartbeat is healthy.

1. Push the repository to the production Git provider connected to Railway.
2. Open [Railway](https://railway.app/), create/open the NexBoard project, click **New → GitHub Repo**, and select this repository.
3. Name the service `nexboard-worker`.
4. Configure Railway to use `deploy/railway-worker.toml`; its Dockerfile is `server/Dockerfile.worker`.
5. Add the core server/database/Supabase variables, `INTEGRATION_TOKEN_ENCRYPTION_KEY`, `SHARE_SECRET_ENCRYPTION_KEY`, Stripe variables, application email variables, Calendar variables, Office variables, and AI provider variables. Do not expose a public domain for this service.
6. Deploy staged changes and watch logs for a heartbeat every ten seconds and successful job claims.
7. While Vercel still has `BACKGROUND_JOBS_MODE=opportunistic` and `WORKER_REQUIRED=false`, check `https://www.nexboard.ca/api/v1/readyz` and authenticated owner diagnostics.
8. Only when `worker.state` is healthy and heartbeat age is below 90 seconds, set in Vercel Production:
   - `BACKGROUND_JOBS_MODE=dedicated`
   - `WORKER_REQUIRED=true`
9. Redeploy Vercel and verify readiness again. Queue depth should drain and dead-letter count should not increase.

Official references: [Railway services](https://docs.railway.com/services) and [Railway variables](https://docs.railway.com/variables).

## 10. ONLYOFFICE on Railway

1. Add another Railway service from the same repository named `nexboard-office`.
2. Configure `deploy/railway-office.toml` (Dockerfile `deploy/onlyoffice.Dockerfile`).
3. Attach a persistent volume mounted at `/var/lib/onlyoffice`.
4. Add service variables:
   - `JWT_ENABLED=true`
   - `JWT_SECRET` = a new independent random secret
   - `JWT_HEADER=Authorization`
5. Give the service the custom domain `office.nexboard.ca` and wait for HTTPS.
6. Add to Vercel Production and Railway worker:
   - `OFFICE_URL=https://office.nexboard.ca`
   - `OFFICE_JWT_SECRET` = exactly the same value as ONLYOFFICE `JWT_SECRET`
7. Add public browser value to Vercel: `VITE_OFFICE_URL=https://office.nexboard.ca`.
8. Redeploy all affected services.
9. Verify `https://office.nexboard.ca/healthcheck`, then open DOCX/XLSX/PPTX, edit concurrently, save, force-save, refresh and recover a revision. The callback must return `{"error":0}`.

Official references: [ONLYOFFICE JWT security](https://api.onlyoffice.com/docs/docs-api/get-started/how-it-works/security/), [callback handler](https://api.onlyoffice.com/docs/docs-api/usage-api/callback-handler/), and [Railway volumes](https://docs.railway.com/volumes).

## 11. Valentara provider models

NexBoard includes a key-free local fallback. For provider-backed plan routing, add to Vercel and Railway:

- `AI_PROVIDER=openai`
- `AI_API_KEY`
- `AI_MODEL_FREE`
- `AI_MODEL_PRO`
- `AI_MODEL_ULTRA`
- `AI_MODEL_BUSINESS`
- `AI_MODEL_ENTERPRISE`

Use model identifiers supported by the chosen provider and account. Redeploy, then check owner diagnostics. Never put `AI_API_KEY` in a `VITE_` variable.

## 12. Final verification order

1. Run database migrations before deploying code that requires the new columns.
2. Deploy server-compatible API changes.
3. Deploy the browser/client migration.
4. Verify `/api/healthz`, `/api/readyz`, and `/api/v1/capabilities`.
5. Test email/password signup and Google GIS login.
6. Test Save, refresh and multi-user convergence without clearing browser storage.
7. Test invite email, direct acceptance, guest passcode rotation, meeting and presentation following.
8. Test all six Stripe test Prices and the webhook.
9. Test password-protected `.nexboard` round trips.
10. Test Drive, Calendar, ClickUp and Office through each integration’s **Verify** action.
11. Check Vercel and Railway logs for new 400/500 responses and dead-letter jobs.

If a capability still says **Setup incomplete**, use the authenticated owner diagnostics to see missing key names. It never returns their values.
