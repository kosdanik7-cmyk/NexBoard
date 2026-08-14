# NexBoard independent-platform release report

Date: 2026-08-08

## Release outcome

NexBoard now runs as an independent React/Vite application with a same-origin Fastify API on Vercel, Supabase Auth, PostgreSQL with RLS, Supabase Storage or optional R2, a recoverable PostgreSQL job worker, Stripe billing, Google Drive and ONLYOFFICE boundaries, a separate MFA-gated admin application, and an operation-based canvas/offline engine. Base44 is not a package, network dependency, provider, callback or rollback path. The remaining `base44Client.js` filename is an internal compatibility facade for older component call shapes; it invokes only NexBoard APIs.

This update intentionally does not add a user-facing Sync Health Centre or per-object activity timeline.

## Phase summary

1. **Independent foundations.** Removed the legacy runtime/plugin and redirect paths, made NexBoard the only backend provider, added strict shared contracts, request IDs, structured errors, secure headers and deployment configuration validation.
2. **Plans and quotas.** Added one typed/versioned plan catalogue, catalogue-derived database entitlements and pricing UI, atomic workspace/project/member/storage/AI/automation allocation, and workspace-scoped billing.
3. **Storage and uploads.** Added authoritative MIME/extension/purpose classification, reconciliation/backfill, quota reservations, direct or multipart upload, completion verification, cleanup and an accurate category UI. Ordinary uploads are available on every plan.
4. **Permissions and sharing.** Added owner invariants, workspace/private/public-link visibility, strict effective roles, non-leaking project discovery, invitation privacy, protected review links, immediate secret-version revocation and client portals.
5. **Reliability.** Added leased/idempotent jobs, heartbeats, dead-letter states, bounded retries, external-call timeouts, webhook recovery, account-deletion recovery, past-due grace expiry and operation-scoped Stripe checkout idempotency.
6. **Canvas and offline.** Added strict operations, field conflict handling, broadcast-after-commit, IndexedDB recovery, spatial indexing, frame-batched transforms, drawing-container movement, reliable selection, smaller visible handles, z-order controls and adaptive performance mode.
7. **Product expansion.** Added branches/compare, recycle bin, structured multi-view data, workshop mode, automations, asset intelligence, Board Packages, Template System 2.0 and scoped integration tokens/webhooks.
8. **Discovery and accessibility.** Prerendered 55 factual public routes, added canonical/robots/sitemap/JSON-LD/IndexNow/LLM discovery, improved contrast and keyboard scrolling, and added axe plus Core Web Vitals browser checks.
9. **Release engineering.** Added clean-install CI, browser and pgTAP jobs, critical-code coverage gates, bundle budgets, secret/dependency/container scanning, SBOM generation, checksummed release archives and production migration validation.

## Authoritative plan catalogue (catalogue version 2)

| Plan | Workspaces | Projects | Collaborators | Storage | Maximum general file | History | AI requests/month | AI file analysis |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Free | 1 | 10 | 5 | 256 MB | 25 MB | 30 days | 10 | No |
| Pro | Unlimited | Unlimited | 25 | 2.5 GB | 200 MB | 90 days | 50 | Yes |
| Ultra | Unlimited | Unlimited | 100 | 15 GB | 750 MB | Unlimited | 250 | Yes |
| Enterprise | Contract | Contract | Contract | Contract | Contract | Contract | Contract | Yes |

Commercial values live in `packages/contracts/src/plans.ts`. Server enforcement, SQL normalisation, pricing cards, comparison tables and plan tests derive from it. Enterprise zero/null database values mean contract-defined, not a public claim of infinity.

Billing is workspace-scoped. Creating a new workspace is atomically limited by the account's workspace allowance, preventing repeated Free allowances. Checkout accepts a validated plan/interval plus a unique operation ID. Retrying one operation reuses its Stripe idempotency key; a later checkout gets a new key. Customer creation is idempotent per workspace. Redirect query parameters never grant access. Signed webhooks are claimed by event ID. Past-due access lasts only through the plan's configured grace period and is then reconciled to Free unless payment recovers.

## Permission matrix

| Capability | Owner | Admin | Editor | Commenter | Viewer | Guest reviewer | Public guest |
|---|---:|---:|---:|---:|---:|---:|---:|
| Discover private project | Yes | Explicit membership | Explicit membership | Explicit membership | Explicit membership | Share grant only | No |
| Edit canvas | Yes | Yes | Yes | No | No | No | No |
| Comment/review | Yes | Yes | Yes | Yes | No | If granted | If granted |
| Manage project members | Yes | Yes | No | No | No | No | No |
| Transfer ownership | Yes | No | No | No | No | No | No |
| Configure or rotate share | Yes | Yes | No | No | No | No | No |
| Download/export | Yes | Yes | Yes | As allowed | As allowed | Share setting | Share setting |
| Manage workspace billing | Yes | Yes | No | No | No | No | No |

The API and RLS both enforce access. Project creation and the owner membership occur in one transaction. Private projects do not appear through lists, search, assets, extracted text, Office revisions, AI context, exports, invitations or public metadata. Pending invitation addresses are admin-only.

## Storage model

The authoritative categories are `images`, `video`, `audio`, `pdfs`, `office_documents`, `spreadsheets`, `code_text`, `derivatives`, `ai_artifacts` and `other`. `other` is reserved for genuinely unknown formats.

Classification uses verified MIME first, normalised Office/media variants and file signatures where available, extension fallback, then asset purpose. Derivatives are tracked physically but do not double-count quota. Reconciliation is retry-safe: it reclassifies legacy rows, rebuilds per-category physical and billable totals, records status/details, detects orphans and can verify object-store sizes. The 2026-08-08 production reconciliation found no assets in `other` and all workspace reconciliation rows complete.

## General uploads versus AI files

- Free, Pro, Ultra and Enterprise users can upload supported files to boards, projects and the asset library within storage, file-size, permission and security limits.
- Normal files remain usable even when the workspace is not entitled to AI file analysis.
- Only attaching an existing file to a Valentara request, extracting it into AI context, AI OCR/document understanding or AI summarisation checks `ai_file_ingestion`.
- A Free user keeps the file and draft message and receives a specific AI-analysis upgrade explanation rather than an upload error.

Uploads reserve quota atomically before a signed upload, expire reservations, verify actual size/type at completion, quarantine mismatches, stream Drive/Office transfers, avoid read-triggered duplicate processing and clean abandoned/orphaned objects.

## Protected sharing and review

Share secrets are generated server-side with strong randomness. Optional codes use six unambiguous uppercase letters/numbers. The code is never included in the URL and is stored in authenticated encrypted form. Verification is rate-limited and issues a scoped HTTP-only guest grant containing the share's secret version. Rotating or disabling the link increments that version, so old codes and existing guest sessions fail immediately. Public responses use a strict DTO and never expose project settings or hashes.

Modes include private, workspace, specific people, link view, link review, approval and entitled portal branding. Expiry, visitor/domain restrictions, guest identity prompts, downloads/copy/print/presentation controls and hidden layers are server enforced. Reviewers can comment, approve, reject or request changes only when granted; they cannot edit the board or discover unrelated data.

## Operations, offline and canvas

Every canvas mutation uses a strict operation schema with UUID, client sequence, base revision, object scope and bounded payload. PostgreSQL applies a batch transactionally and returns applied/duplicate/conflict/rejected acknowledgements. Locked-object and role checks occur on the server. Realtime broadcast occurs after commit; a broadcast failure cannot turn a committed write into a failed save.

IndexedDB records local operations before sending, recovers interrupted `sending` states, coordinates duplicate tabs, downloads paginated remote operations, falls back to a snapshot after history compaction, rebases pending work and retries with bounded backoff. Automatic saves are quiet; only manual Save and completed offline recovery show routine success feedback.

The board uses a spatial grid index and viewport culling. Dragging uses pointer capture, local transforms and animation-frame batching. Drawings move through one container offset rather than rewriting all path points. Selection follows contain/intersect direction rules across every object family. Shape drafts normalise negative dimensions and support Shift/Alt constraints. Visible resize handles remain small while invisible touch targets remain usable. Universal Search is permission-aware, starts below a reserved top lane and clamps arrows at every edge and zoom level.

## Measured release baselines

Measured on Windows x64, Node 24.18, 2026-08-08. Core measurements are deterministic engine benchmarks, not a claim about every device/network.

| Scenario | Result |
|---|---:|
| 1,000-object spatial-index build | 1.15 ms |
| 5,000-object spatial-index build | 4.67 ms |
| 10,000-object spatial-index build | 4.36 ms |
| 10,000-object mean viewport query | 0.04 ms |
| 10,000-object mean marquee selection | 0.66 ms |
| 10,000-object measured heap delta | 3.14 MB |
| Compact 1,000 operations to 100 object entries | 15.05 ms |
| Initial JS entry | 318,325 bytes / 99.03 KB gzip |
| Largest lazy JS chunk | 501,013 bytes |
| Total JavaScript output | 3,658,174 bytes |

The benchmark fails if a 10,000-object index exceeds 120 ms, a query exceeds 1.5 ms, selection exceeds 8 ms, heap delta exceeds 32 MB or 1,000-operation compaction exceeds 25 ms. Bundle reporting fails above a 330 KB entry, 550 KB lazy chunk or 4 MB total JavaScript. Canvas diagnostics also expose observed FPS, pointer latency and resources initiated during a drag for device-specific checks.

## SEO, GEO, AEO and indexing

The production build prerenders 55 semantic public routes with unique titles/descriptions, canonical URLs, Open Graph/Twitter metadata, headings and internal links. Structured data includes Organization, WebSite, SoftwareApplication/Product/Offer, BreadcrumbList, Article and visible-content FAQPage schemas. `robots.txt` and `sitemap.xml` exclude authentication, dashboard, canvas, profile, admin, API and protected-share routes. Preview hosts receive noindex behavior. Admin-only IndexNow submits only allowlisted canonical URLs. `llms.txt` and `llms-full.txt` are supplementary factual discovery files, not replacements for crawlable pages.

## Verification commands and results

- `npm ci`: lockfile reproducible in CI.
- `npm run lint`: passed.
- `npm run typecheck:all`: passed for product, contracts, server and admin.
- `npm run test:all`: 32 product + 8 contract + 34 server + 1 admin tests passed after billing policy additions.
- `npm run test:coverage:critical`: passed; product 87.53% lines / 73.81% branches / 77.95% functions, critical server modules 95%+ lines and 70%+ branches.
- `npm run test:browser`: desktop Chromium, mobile portrait and mobile landscape cover auth, Google ownership, public forms/articles/templates, accessibility, route overflow, SEO routes and laboratory Web Vitals.
- `npm run benchmark:core`: passed all 1k/5k/10k board and operation budgets.
- `npm run build`: passed and prerendered 55 routes.
- `npm run report:bundle`: passed all bundle budgets.
- `npm audit --audit-level=high`: zero vulnerabilities.
- `supabase db push`: all ten production migrations applied through `20260806020000` before this report; future migrations follow the same forward-only process.
- pgTAP is configured in CI. It cannot run on this workstation because Docker is not installed.

The accessibility suite uses axe WCAG 2 A/AA rules on the homepage, pricing, templates, FAQ, security and authentication in all three browser profiles. Serious and critical violations are zero. Keyboard-scrollable comparison regions, visible focus states, reduced motion and mobile overflow are tested.

## Feature flags

Risky server capabilities are represented by database feature flags, including authoritative plans, storage accounting, all-plan uploads, AI-file gating, private projects, advanced share/review, operation schema, offline engine, spatial index, branches/compare, multi-view records, workshops, automations, asset intelligence, Board Packages, templates v2 and prerendering. Independent auth/sync/storage/billing are the only frontend provider paths.

## Deployment and recovery

Use `docs/deployment/setup.md` as the authoritative runbook. Apply migrations before server/frontend changes, validate backfills, deploy Vercel, verify `/api/v1/healthz` and `/api/v1/readyz`, run authenticated smoke tests, then enable flags. Rollback is a forward fix: disable the affected flag where available, redeploy the prior immutable Vercel build and preserve operation/upload/job rows. Never roll database history backward or restore Base44. Recovery procedures for jobs, storage, webhooks and offline queues are in `docs/backend/recovery.md`.

Production deployment `dpl_BC5d972pJ1518TWyzLMSXp7JxsMn` is aliased to `https://www.nexboard.ca`. The release smoke test returned HTTP 200 for the homepage, pricing, FAQ, authentication, Dashboard/Canvas SPA routes, OAuth callback, sitemap, robots, LLM discovery, API health and API readiness. Readiness reported PostgreSQL connected with no degraded dependencies. Supabase reports Google and email providers enabled, and the hosted Site URL is the canonical NexBoard domain.

## Remaining external risks and intentionally deferred work

- Real Stripe charges require rotated production secrets, recurring Prices and webhook configuration in Vercel. Product IDs can be resolved only when exactly one active recurring Price matches each interval.
- Google consent branding, public Supabase confirmation/reset delivery through custom SMTP, optional R2, ONLYOFFICE and provider-backed AI quality depend on external account configuration. A branded OTP template and production redirect configuration are versioned in `supabase/config.toml`; hosted template editing remains unavailable until the operator supplies SMTP. The code fails explicitly when required configuration is absent.
- Character-level document/cell CRDT editing and a separate-origin remote code execution service are not introduced in this release; untrusted previews remain explicitly user-run and browser-sandboxed.
- The two explicitly excluded user-facing products—Sync Health Centre and object activity history—remain absent.
