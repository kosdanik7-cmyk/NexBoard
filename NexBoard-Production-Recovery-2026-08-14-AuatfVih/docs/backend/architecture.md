# NexBoard backend architecture

## System map

```mermaid
flowchart LR
  Web["NexBoard React app"] -->|"Supabase Auth"| Auth["Supabase Auth"]
  Web -->|"Bearer token + same-origin JSON"| API["Fastify API on Vercel"]
  Web -->|"Presence + broadcasts"| RT["Supabase Realtime"]
  Web -->|"Presigned PUT"| Storage["Supabase Storage or R2"]
  Admin["NexBoard Control"] -->|"AAL2 token"| API
  API --> DB[("PostgreSQL")]
  API --> Auth
  API -->|"Presigned URLs / HEAD"| Storage
  API --> Stripe["Stripe"]
  Stripe -->|"Signed webhook"| API
  API --> Jobs[("jobs")]
  Worker["Leased worker / Vercel cron drain"] --> Jobs
  Worker --> Storage
  Worker --> Email["Transactional email"]
  Worker --> DB
```

The frontend uses modules in `src/api/backend`; product components do not receive database, Stripe, storage, Google or email secrets. Supabase’s publishable key is public by design. Service-role/provider secrets exist only in the Vercel server environment.

## Data and authorization

The initial SQL migration creates profiles, workspaces and memberships, projects and memberships, canvas objects, idempotent operations, snapshots, assets and references, invitations, notifications, comments/messages, meetings, PDF and voice state, integrations, usage, billing, admin/audit data, presence, jobs, feature flags, and resumable migration state.

Every browser-visible table has RLS enabled. Browser access is read-oriented; authoritative mutations pass through the API. Helper functions calculate the effective workspace/project role. Direct profile updates are restricted to presentation and preference columns. The service role is held only by server processes. Admin tables, integration tokens, billing events, job payloads, migration state, and email delivery logs are revoked from browser roles.

Role order is `viewer < commenter < editor < admin < owner`. API handlers enforce the minimum role again, even when an RLS policy exists. Suspended accounts are rejected in authentication middleware. Admin endpoints require an active `admin_roles` grant and, where configured, an `aal2` Supabase MFA session. Mutating admin endpoints apply narrower role scopes and write audit logs.

## Authentication

Supabase Auth handles email/password, email confirmation/OTP, password reset, Google OAuth, session refresh, and TOTP factors. An auth trigger creates the profile and first workspace transactionally. The frontend callback restores the intended destination. The API verifies every bearer token with Supabase, then loads the internal profile so suspension takes effect immediately.

Imported users retain their legacy ID for reconciliation but not a password hash. Users whose passwords cannot be ported use the documented password-reset/Google sign-in recovery path.

## Object-operation sync

```mermaid
sequenceDiagram
  participant UI as Canvas UI
  participant Q as IndexedDB queue
  participant API as Sync API
  participant DB as PostgreSQL
  participant RT as Realtime
  UI->>Q: Append operation with UUID, client sequence, base revision
  Q-->>UI: Local save confirmed
  Q->>API: Batch pending operations
  API->>DB: Lock project and check idempotency keys
  API->>DB: Detect stale-field/existence conflicts
  API->>DB: Apply objects and increment revisions atomically
  DB-->>API: Per-operation acknowledgements
  API-->>Q: Applied, duplicate, or recoverable conflict
  API->>RT: Broadcast committed operations
  Q->>Q: Retain conflicts; prune old confirmed operations
```

Operations use stable operation IDs and `(project, client, sequence)` uniqueness. Retried requests are acknowledgements, not duplicate changes. The client stores pending operations and local objects in IndexedDB before network transfer. Refreshing offline restores them visibly. Reconnection first downloads remote operations, then uploads the local queue. Independent fields on the same object merge; deletes and incompatible structural edits surface as recoverable conflicts rather than overwriting silently. Manual Save creates a project snapshot and is the only routine action that displays the explicit green save confirmation. Reconnection may display one recovery confirmation.

Supabase Realtime broadcasts committed operations and cursor/presence state. PostgreSQL remains authoritative; broadcasts never substitute for operation persistence. Rich document/spreadsheet content currently uses field-aware operations, not a wholesale CRDT rewrite.

## Storage

The API validates membership, plan limits, declared MIME type, size, quota, checksum, and duplicate assets before creating a short-lived presigned PUT. The browser uploads bytes directly to R2. Completion uses R2 `HEAD` metadata to verify size/type before creating the asset record. The worker checks common image, PDF, video, and audio file signatures before marking them ready; mismatches are quarantined. Access is through short-lived signed GET URLs. Asset references prevent cleanup while content still uses a file. The worker reconciles storage counters, expires abandoned sessions, and performs retention cleanup. Thumbnail extraction and provider-specific media transcoding remain separate worker adapters rather than being falsely represented as complete.

Anonymous Contact and Careers forms use dedicated, heavily rate-limited public endpoints. Recipients are fixed in server configuration. Optional resumes use one-time capability tokens and a separate private R2 upload-session table; PDF/DOC/DOCX signatures are verified, a submission can consume a resume only once, and the object is deleted after its retention window. Ordinary anonymous callers cannot query those records.

## Billing

Checkout uses a server-side plan-to-Stripe-Price map. A redirect never grants access. Signed, idempotent Stripe webhooks update internal subscriptions and entitlement snapshots. Normal requests read internal entitlements without contacting Stripe. Customer Portal handles payment methods and cancellation safely. Existing Stripe customer/subscription IDs are migrated, not recreated.

## Worker, monitoring, and failure behavior

Jobs are claimed from PostgreSQL and use retry/exponential-backoff state. Job IDs, operation IDs, and API request IDs provide correlation. Structured server logs redact tokens/passwords. Operational counters cover API failures, sync conflict/failure signals, uploads, webhooks, job backlog, usage, storage, and live sessions. `/healthz` checks process health; `/readyz` checks database readiness. NexBoard Control exposes aggregates without exposing secrets.

## Compatibility facade

`src/api/base44Client.js` retains older component method shapes but constructs only NexBoard adapters. There is no Base44 package, dynamic client, redirect, proxy or network fallback. Generic imported feature records can remain in scoped `app_records` while high-value project, sync, asset, billing, invitation, auth and admin flows use first-class tables. Rollback means redeploying a previous independent NexBoard build and applying forward database fixes; it never means restoring Base44.
