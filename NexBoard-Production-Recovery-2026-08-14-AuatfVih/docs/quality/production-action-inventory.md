# NexBoard production action inventory

Audit date: 2026-08-09

This inventory is tied to the production contract in `packages/contracts/src/index.ts`, the renderer in `src/components/canvas/CanvasBoard.jsx`, the shared geometry registry in `src/components/canvas/objectSizeRegistry.js`, the export registry in `src/components/canvas/exportAdapters.js`, and the operation validator in `server/src/sync/operations.ts`.

## Canvas object matrix

`Yes` means the object participates in the shared selection, movement, layer ordering, history, offline operation queue, realtime persistence, and export pipeline. Editing behavior remains object-specific. Resize uses the central minimum-size/aspect policy unless noted.

| Contract type | Render/edit surface | Select/move | Resize | Export adapter | Sync/persistence | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `sticky` | Sticky editor | Yes | Free | Sticky | Yes | Text and colour remain editable. |
| `textbox` | Text editor | Yes | Free | Text box | Yes | Converts to other text-bearing tools. |
| `doc` | Floating document editor | Yes | Free | Document | Yes | Source upload and native editing share one object family. |
| `sheet` | Floating spreadsheet editor | Yes | Free | Spreadsheet | Yes | Table-style uploads normalize here. |
| `checklist` | Checklist editor | Yes | Free | Checklist | Yes | Items persist through object updates. |
| `image` | Image object | Yes | Aspect | Image | Yes | Asset reference stays server-owned. |
| `video` | Video player | Yes | Aspect | Video | Yes | Editor input keeps pointer/wheel ownership. |
| `widget` | Widget host | Yes | Free | Panel | Yes | Poll/timer-style widgets normalize to this contract family where applicable. |
| `timeline` | Project Plan v2 | Yes | Free | Project Plan | Yes | Timeline/list views; dependency validation is server-enforced. |
| `graph` | Graph renderer/builder | Yes | Free | Panel | Yes | Linked-data graph specifications are preserved. |
| `code` | Code workspace | Yes | Free | Code | Yes | Interactive preview remains isolated from board gestures. |
| `task` | Task card/details | Yes | Free | Task | Yes | Dates, owners, dependencies and checklist data persist. |
| `voicenote` | Voice recorder/player | Yes | Free | Audio | Yes | Upload and playback errors are visible. |
| `audio` | Audio player | Yes | Free | Audio | Yes | Imported audio uses the same asset pipeline. |
| `file` | Source-file preview | Yes | Shared fallback | Source preview | Yes | Unknown-but-valid source formats do not disappear. |
| `pdf` | PDF reader host | Yes | Free | Source preview | Yes | Reader input owns scroll while active. |
| `office` | Office source/editor host | Yes | Free | Source preview | Yes | Docs, workbook and compatible office imports normalize here when native conversion is unavailable. |
| `presentation` | Presentation editor/player | Yes | Aspect | Presentation | Yes | Presenter exit and board gesture isolation are explicit. |
| `codepreview` | Interactive code preview | Yes | Free | Code | Yes | Preview can be moved/layered like every other object. |
| `group` | Structural group | Yes | Free | Structural only | Yes | Exports children in z-order; the group itself intentionally paints no pixels. |
| `drawing` | Vector stroke layer | Yes | Geometry bounds | Drawing | Yes | Movement stores a container offset instead of rewriting every point; selection uses stroke bounds. |
| `shape` | SVG shape layer | Yes | Free | Shape | Yes | Negative dimensions are normalized so selection/resize outlines stay attached. |

Legacy `pincomment` objects are intentionally not part of the production contract. Migration `20260809050619` converts them to the first-class `project_comments` model and tombstones the old objects in one database transaction.

## Critical action matrix

| User action | Production behavior | Failure behavior | Evidence |
| --- | --- | --- | --- |
| Email sign up/sign in | Supabase Auth, same-origin app callback, account bootstrap and Dashboard return | Inline error; no Base44 or localhost redirect | Browser auth tests; `/auth/callback`; auth contract test |
| Google sign in | Supabase-owned Google OAuth flow | Provider error remains on NexBoard auth UI | Browser test asserts no Base44 handoff |
| Offline edit and reconnect | IndexedDB-backed operation queue, idempotency keys, revision merge and reconnect flush | Conflict is retained and recoverable | convergence, tombstone and compaction tests |
| Manual save | Flushes pending operations and reports user-requested result | Save error remains visible | sync client and Canvas save path |
| Upload any plan | File type/size validation, resumable transport and durable asset record | Upload progress and actionable error remain visible | upload contracts, classification and quota tests |
| AI file attachment | Server-derived Pro/Ultra/Business/Enterprise entitlement | Upgrade message; ordinary board uploads remain free | plan catalogue and capability tests |
| Share/invite | Atomic invitation, role checks, seat capacity and revocation | UI does not claim success after a failed request | invitation API, `ShareMenu`, `SharedWithMe` |
| Public review link | Access capability is independent from project visibility | Revocation immediately removes access | guest-link migration and public metadata whitelist test |
| Meeting join/leave/end | Presence heartbeat, participant state and meeting persistence | Fixed, dismissible meeting error banner; retryable heartbeat | meeting API and `useMeeting`/`MeetingLayer` |
| Export board/selection | Explicit adapter for every production object; drawings included | Unknown future type receives a labelled preview | `tests/exportAdapters.test.js` |
| Import/export `.nexboard` | ZIP v2, SHA-256 entry checks and optional AES-256-GCM password protection | Modified or unsafe packages are rejected before writes | Board Package server tests |
| Billing checkout | Server-owned price lookup, idempotency and webhook-derived access | Paid controls disabled when Stripe is unavailable | billing policy/capability tests and live pricing status |
| Google Drive/ClickUp | Only shown as connectable when the complete provider configuration exists | Public page says not currently available; no fake connect action | `/api/v1/capabilities` and live page QA |
| Valentara action | Plan-aware local/provider engine, grounded board sources and approval for destructive edits | Useful local fallback if no provider key; source IDs validated | Valentara server and schema tests |

## Release evidence

- `npm run typecheck:all`: passed.
- `npm run lint -- --no-warn-ignored`: passed.
- `npm run test:all`: 90 passed.
- `npm run test:browser`: 37 passed across desktop, mobile portrait and mobile landscape; 2 desktop-only performance cases intentionally skipped on mobile projects.
- `npm run build:all`: passed; 54 public routes prerendered.
- `npm run report:bundle`: all budgets passed.
- `npm run benchmark:core`: all 10,000-object and operation-compaction budgets passed.
- Remote Supabase migration parity: 19 local / 19 remote.
- Remote Supabase `public` schema lint: no errors.
