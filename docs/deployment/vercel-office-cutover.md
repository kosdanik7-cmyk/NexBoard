# Vercel, authentication, Google Drive and Office production cutover

The frontend release is hosted at `https://nexboard-silk.vercel.app`. It contains the current repository, SPA fallback routes and Vercel-owned authentication callbacks. Google sign-in no longer starts or finishes at Base44. The remaining live cutover requires resources in accounts only the NexBoard owner can authorize.

## 1. Create the independent Supabase project

1. Create production and staging Supabase projects.
2. Link the repository and apply both migrations:
   `supabase link --project-ref <production-ref>` then `supabase db push`.
3. In Authentication URL Configuration set the production Site URL to `https://nexboard-silk.vercel.app` until `app.nexboard.ca` is attached.
4. Add exact redirect URLs:
   - `https://nexboard-silk.vercel.app/auth/callback`
   - `https://nexboard-silk.vercel.app/auth/confirm`
   - `https://nexboard-silk.vercel.app/auth/reset-password`
   - the matching staging host routes
   - `http://127.0.0.1:5173/auth/callback`, `/auth/confirm` and `/auth/reset-password` for local development
5. Enable email/password and confirmation. Do not enable anonymous sign-in.
6. In Google Cloud create a Web OAuth client. Add the exact Supabase callback displayed by the Google provider screen (normally `https://<project-ref>.supabase.co/auth/v1/callback`) as an authorized redirect URI. Add the Vercel app and future `https://app.nexboard.ca` as authorized JavaScript origins.
7. Paste the Google client ID and secret into Supabase Authentication Providers > Google. These values do not belong in the browser bundle.

Configure Vercel with the public project URL/key using:

```powershell
.\scripts\configure-vercel-independent.ps1 `
  -SupabaseUrl "https://<project-ref>.supabase.co" `
  -SupabasePublishableKey "<publishable-key>" `
  -AppUrl "https://nexboard-silk.vercel.app" `
  -ApiUrl "https://api.nexboard.ca"
```

Redeploy with `npx vercel --prod`. After a custom app domain is live, rerun the script with `-AppUrl https://app.nexboard.ca`, update Supabase redirects and redeploy.

## 2. Deploy API, worker and R2

Create a Railway API service from `deploy/railway-api.toml` and a private worker from `deploy/railway-worker.toml`. Set every server-only value from `server/.env.example`, including production Supabase, database and R2 credentials. Use exact origins:

```text
APP_URL=https://nexboard-silk.vercel.app
API_URL=https://api.nexboard.ca
ADMIN_URL=https://admin.nexboard.ca
CORS_ORIGINS=https://nexboard-silk.vercel.app,https://app.nexboard.ca,https://admin.nexboard.ca
```

Create a private production R2 bucket, apply `deploy/r2-cors.json`, use a bucket-scoped key, then verify `/readyz`, direct upload, magic-byte inspection, signed download and soft deletion. Never place R2, database or Supabase service credentials in `VITE_` values.

## 3. Deploy ONLYOFFICE Docs

Create a persistent container from `deploy/onlyoffice.Dockerfile` using `deploy/railway-office.toml`, attach a volume at `/var/lib/onlyoffice`, and expose `https://office.nexboard.ca`. Set `JWT_ENABLED=true`, a new random `JWT_SECRET`, and `JWT_HEADER=Authorization`. Put that same secret only in the NexBoard API as `OFFICE_JWT_SECRET`; set `OFFICE_URL=https://office.nexboard.ca`.

The API creates short-lived signed source URLs/configurations, permission maps and signed callbacks. Saves create immutable R2 revisions and never overwrite the only copy. Back up the persistent volume and R2 revision prefix, monitor `/healthcheck`, API `office.*` metrics, callback failures and active sessions, and test upgrades in staging first.

Confirm the chosen ONLYOFFICE edition and licensing terms for NexBoard's deployment and expected concurrent-editor count before commercial launch. The office server is intentionally not deployed inside Vercel.

## 4. Configure NexBoard-owned Google Drive

Create a second Google Web OAuth client for Drive integration or reuse a properly separated production client. Add only:

```text
https://api.nexboard.ca/v1/integrations/google_drive/callback
```

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URL`, `GOOGLE_PICKER_API_KEY` and a long random `INTEGRATION_TOKEN_ENCRYPTION_KEY` on API/worker. NexBoard requests `drive.file`; the user chooses files through Google Picker. Native Google Docs, Sheets and Slides are exported to DOCX, XLSX and PPTX before storage in R2. Imported copies remain usable after disconnect.

## 5. Stripe and exposed-key response

Any live Stripe secret or webhook signing secret pasted into a chat must be treated as compromised. Rotate both in Stripe before production. Store replacements only in Railway secret variables. The four public product IDs may remain in `server/.env.example`; the API resolves exactly one active monthly/yearly Price and refuses ambiguity. Create the production webhook at `https://api.nexboard.ca/v1/webhooks/stripe`, then run a test purchase, portal visit, cancellation and signed webhook retry.

## 6. Domain cutover

Add `app.nexboard.ca` to the Vercel project and copy the exact DNS record Vercel displays. Add `api.nexboard.ca` and `office.nexboard.ca` to their Railway services and copy those exact CNAME records. Preserve all mail MX/TXT records. The current apex record still points to the legacy host; do not delete it until app, API, auth, Office, storage, billing and migration acceptance tests pass.

After validation, either redirect the apex/`www` marketing domain to Vercel or attach them to the same project. Update Vercel variables, Supabase Site URL/redirects, Google JavaScript origins, API CORS and CSP together. DNS changes are complete only when the provider verifies ownership and TLS is active.

## 7. Release gate

Run `npm run lint`, `npm run typecheck:all`, `npm run test:all`, `npm run build:all`, database/RLS tests, browser tests and the migration dry run. Then test email, Google, reset, protected-route return, Drive import/source conflict, DOCX/XLSX/PPTX edit/save/reopen/download, two-device collaboration, offline recovery, Stripe, admin access and mobile orientation on staging. Do not describe production cutover as complete until these external checks pass.
