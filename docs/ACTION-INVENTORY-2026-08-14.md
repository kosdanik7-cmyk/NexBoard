# NexBoard critical action inventory — 2026-08-14

This inventory traces the controls most likely to cause user-visible data loss, false success, or modal dead ends. The release was audited with the rule that submit controls are explicit `type="submit"`, every critical close/cancel/navigation control is an explicit `type="button"`, destructive actions are awaited, and errors remain visible to the user.

| User action | Frontend owner | Server or durable state | Failure behavior | Verification |
|---|---|---|---|---|
| Email sign in, sign up, verification resend, password reset | `src/pages/Auth.jsx`, `src/api/backend/authClient.js` | Supabase Auth; `/auth/callback`, `/auth/confirm`, `/auth/reset-password` | Backend readiness and provider errors are rendered; mode buttons cannot accidentally submit | Browser auth submission and routing tests |
| Continue with Google | `src/components/auth/GoogleIdentityButton.jsx` | Supabase `signInWithIdToken` | Never redirects through Base44; missing client configuration is shown as owner setup required | Three-viewport browser test |
| Manual Save / sync | `src/pages/Canvas.jsx`, `src/api/backend/syncClient.js` | `POST /v1/projects/:projectId/operations` | Per-operation acknowledgements; invalid operations are quarantined and recoverable; unrelated operations continue | Contract, server validation, compaction and convergence tests |
| Recover quarantined changes | `src/components/canvas/SyncRecoveryPanel.jsx`, IndexedDB v2 sync store | Local recovery export or repaired retry | Never clears site storage or discards the invalid operation silently | Sync migration and validation tests |
| Delete / restore project | `src/pages/Dashboard.jsx`, `src/api/backend/projectClient.js` | Project soft-delete and restore API; 30-day recycle state | Awaited mutation, visible error, refresh only on acknowledgement | API authorization and recycle UI audit |
| Delete / restore asset | `src/components/dashboard/RecycleBin.jsx`, asset client | Asset soft-delete and restore API | Awaited mutation; per-item busy state; error remains visible | Storage entitlement/classification tests |
| Create project from blank/template/import/branch | Dashboard/template/package/history clients | Central project creation path; database trigger owns owner membership | No duplicate owner-membership insert | Production migration, database query audit, package tests |
| Export `.nexboard` package | `src/components/canvas/BoardPackageModal.jsx` | `POST /v1/projects/:projectId/packages` | Requires clean sync for selected export; safe error code and request ID; password handled locally with authenticated encryption | Full tool round-trip, password, tamper and referenced-asset tests |
| Import `.nexboard` package | `src/components/dashboard/BoardPackageImportModal.jsx` | `POST /v1/board-packages/inspect` then import | Verification before mutation; rollback-safe API; safe request ID shown | Package verification, encrypted round-trip and tamper tests |
| Upload any ordinary file | `src/components/canvas/AssetLibrary.jsx`, upload transport | Signed upload session, object storage, asset finalization | Progress, retryable transport errors and server-authoritative quota; allowed for all plans | Upload contracts and storage boundary tests |
| Upload a file to Valentara | `src/components/canvas/ValentaraAIPanelV2.jsx` | AI attachment policy and asset metadata | Paid-plan gating is server-derived; verified board screenshots remain free | AI attachment/provenance tests |
| Export board/selection/download to Drive | `src/components/canvas/ExportModal.jsx`, Drive client | Export adapter then download or Drive API | Disabled with honest setup state when Drive is unavailable; drawings use the same board bounds/export adapter | Every-object export adapter test and browser UI audit |
| Invite collaborator | `src/components/canvas/ShareMenu.jsx`, invitation client | `POST /v1/projects/:projectId/invitations` | UI shows queued/sent/failed truth; secure copy link when email is unavailable | Delivery migration and route audit |
| Resend / revoke invitation | Share menu and invitation client | Resend rotates token; revoke invalidates outstanding link | Old token becomes invalid; errors and delivery status are visible | Server route and invitation state audit |
| Accept invitation | `src/pages/Invite.jsx` | Direct acceptance API with authenticated user | No Dashboard race; expired/revoked/error states remain visible | Browser routing audit |
| Submit Contact form | `src/pages/Contact.jsx`, public client | Public contact record and queued delivery job | UI polls actual state; only says sent after provider acknowledgement; failed state offers retry/direct email | Browser contract test across three viewports |
| Start/join/leave/end meeting | `src/components/canvas/MeetingPanel.jsx`, meeting client | Meeting session/participant/heartbeat APIs | UUID casts are explicit; notification analytics cannot abort creation; exit controls remain available | Server type audit and presentation controller tests |
| Follow / stop following presenter | Meeting and presentation controller | Presence and viewport-follow state | Local user movement exits following without ending the meeting | Controller/UI audit |
| Connect / verify / disconnect integration | Profile Integrations and provider panels | OAuth start/callback, encrypted token record, provider identity verification | A stored token is not considered connected until provider verification succeeds | Token-vault and external retry tests |
| Create/update Calendar event from Planner | Planner, Calendar integration client | Google Calendar API plus incremental sync job | Unavailable state is gated; sync-token expiry has recovery path | Calendar migration and route audit |
| Group / ungroup / move group | Canvas context actions and atomic operation helpers | Atomic group membership/translation operations | One durable operation for group membership; child order and positions remain coherent | Three atomic group tests |
| Hide/unhide, lock/unlock, layer changes | Canvas context menu/object shell | Object update operation | Selection changes only after acknowledgement; layer operations are bounded | Canvas operation contract and object-size tests |
| Convert object type | Convert modal and conversion registry | Object update/create/delete operations | Only valid mappings enabled; text remains recoverable; modal close cannot submit another form | Conversion registry/UI audit |
| Create/edit code and run preview | `CodePanelObject.jsx`, `HtmlPreviewModal.jsx` | Canvas object updates; sandboxed iframe runtime | Preview uses sandbox boundaries; imports have explicit source URLs; errors stay in output | Browser rendering and CSP/build audit |
| Checkout / portal / seat update / cancel | Pricing/Profile billing clients | Stripe Checkout, portal and subscription APIs | Server catalogue and webhook state are authoritative; plan redirect payload cannot grant access | Stripe policy/idempotency/catalogue tests |
| Delete account | Profile danger zone and account API | Grace-period deletion job | Requires exact confirmation; ownership decisions are validated; worker job is resumable | Worker transaction and ownership audit |

## Form and modal result

The four application forms are `Auth`, `Contact`, `Careers`, and `NewsletterSignup`. Every form submit button is explicitly `type="submit"`. Auth mode-switch/resend controls and the critical Careers, asset, chat, integration, convert, export, AI and toolbar close controls are explicit non-submit buttons. Icon-only close actions patched in this release have accessible labels.

## Release evidence

- ESLint: pass.
- Root/client tests: 47 pass.
- Contract tests: 13 pass.
- API/server tests: 46 pass.
- Admin tests: 1 pass.
- Browser matrix: 37 pass across desktop, mobile portrait and mobile landscape; 2 desktop-only Core Web Vitals cases skipped on mobile by design.
- Production build, bundle budgets and 10,000-object canvas benchmarks: pass.

