# Stripe, Google authentication, and domains

This is an independent NexBoard deployment guide. Base44 callbacks, functions,
domains, and secrets are not part of the production system.

## Stripe

1. Create one recurring Stripe Price for each Pro/Ultra monthly/yearly product.
2. Set the four server-only `STRIPE_PRICE_*` values to the corresponding
   `price_` IDs (or to a product with exactly one matching active recurring
   Price). Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` only on the API
   and worker services.
3. Configure the webhook endpoint as
   `https://<api-domain>/v1/webhooks/stripe` for checkout completion,
   subscription changes, invoice payment success, and invoice payment failure.
4. Put only `VITE_STRIPE_PUBLISHABLE_KEY` in the browser environment if a
   client-side Stripe component is enabled. Never expose a secret or webhook
   signing key to Vite.
5. Run the API startup validation and test checkout, replayed webhooks,
   upgrades, downgrades, cancellation, failed renewal, and recovery in Stripe
   test mode before switching to live keys.

## Supabase Google sign-in

1. Create a Google OAuth web client named NexBoard.
2. In Google Cloud, add the exact Supabase callback shown in Supabase Auth →
   Providers → Google, normally
   `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Put the Google client ID/secret in the Supabase Google provider settings.
4. In Supabase Auth URL Configuration, set the production Vercel/custom Site
   URL. Add exact redirect URLs for `/auth/callback`, `/auth/confirm`, and
   `/auth/reset-password` on production and staging. Do not leave localhost as
   the production Site URL.
5. Configure the Google OAuth consent screen name and logo as NexBoard. The
   consent label is controlled by Google Cloud, not by frontend text.

Google Drive is a separate NexBoard-owned OAuth client. Its exact redirect is
`https://<api-domain>/v1/integrations/google_drive/callback` and its credentials
belong only on the API/worker.

## Domain and Vercel

1. Add the desired public domain to the Vercel project and follow Vercel's DNS
   records. Keep the current `vercel.app` alias while DNS propagates.
2. Set `VITE_APP_URL`, `APP_URL`, `API_URL`, `ADMIN_URL`, and `CORS_ORIGINS` to
   exact HTTPS origins. Update Supabase redirect allowlists and Google OAuth
   origins whenever a canonical domain changes.
3. Verify direct loads for `/auth`, `/auth/callback`, `/Dashboard`, `/Canvas`,
   `/pricing`, and `/templates`, then verify password, email-confirmation, and
   Google sign-in flows on the public domain.

The full service inventory and release sequence is in `setup.md`.
