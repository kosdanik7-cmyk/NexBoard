import { PLAN_CATALOGUE } from "@nexboard/contracts";

const freeStorageMb = Math.round(PLAN_CATALOGUE.free.storageBytes / (1024 ** 2));

export const PUBLIC_FAQS = [
  ["What is NexBoard?", "NexBoard is an infinite visual workspace for drawings, notes, documents, spreadsheets, presentations, code, files, tasks and live collaboration."],
  ["Is NexBoard free?", `Yes. Free includes one workspace, ${PLAN_CATALOGUE.free.projectLimit} projects, ${freeStorageMb} MB of storage and ${PLAN_CATALOGUE.free.aiMonthlyRequests} Valentara requests per month.`],
  ["Can Free users upload files?", "Yes. Ordinary uploads are available on every plan within that plan's storage, file-size and security limits."],
  ["Which AI file features require Pro or Ultra?", "Attaching a stored file to an AI message, extracting its contents for AI context, AI OCR and AI file summarisation require an entitled paid plan. Screenshots and normal uploads remain available on Free."],
  ["Can projects be private?", "Yes. Private projects require explicit project membership and are filtered from unrelated workspace members."],
  ["What happens when a share code is regenerated?", "The previous code and active guest grants created under its secret version are invalid immediately."],
  ["Can guests comment without an account?", "A share owner can enable a guest comment or review mode and optionally request a visitor name or email."],
  ["Does NexBoard work offline?", "Supported canvas operations are queued in IndexedDB and retried after reconnecting."],
  ["Which files are supported?", "NexBoard supports common image, video, audio, PDF, Word, spreadsheet, presentation, code, text and Board Package formats within plan limits."],
];

export const PUBLIC_GUIDE_META = [
  ["/product", "Product overview", "One canvas for visual work, files, data and decisions", "NexBoard combines an infinite canvas with documents, spreadsheets, presentations, code, media, tasks, meetings and collaboration."],
  ["/offline-work", "Offline work", "Keep editing when the connection drops", "NexBoard queues canvas operations locally and retries them safely after reconnecting."],
  ["/private-projects", "Private projects", "Make project access explicit", "Private projects are discoverable only by their explicit members and remain protected across files, search, exports and AI context."],
  ["/guest-review", "Guest review", "Share work for focused review without exposing the workspace", "Create expiring view, comment, approval or client-portal links with immediate revocation."],
  ["/file-support", "Files and documents", "Upload files on every plan", "Images, video, audio, PDFs, Office files, spreadsheets, code and text can be stored on a board within plan limits."],
  ["/teams", "Teams", "Coordinate people without losing the board context", "Roles, presence, comments and meetings keep collaborative work attached to the project."],
  ["/design", "Design work", "Arrange visual systems with precise canvas controls", "Smooth movement, spatial selection, alignment guides, layers and responsive export tools support visual planning and design review."],
  ["/security", "Security", "Security is enforced at the API and database boundaries", "NexBoard combines authenticated sessions, row-level security, scoped roles, private storage and auditable sensitive actions."],
  ["/accessibility", "Accessibility", "Keyboard, motion and mobile behaviour are part of the product", "NexBoard supports visible focus, semantic controls, reduced motion, responsive navigation and accessible status text."],
  ["/docs", "Documentation", "Get from account creation to a shared project", "A concise path through accounts, projects, uploads, collaboration and protected sharing."],
  ["/glossary", "Glossary", "NexBoard product terms in plain language", "Definitions for boards, projects, workspaces, operations, guests, branches and structured views."],
  ["/faq", "Frequently asked questions", "Direct answers about NexBoard", "Clear answers about pricing, uploads, AI files, privacy, sharing, offline work and file support."],
  ["/compare/visual-collaboration", "Product comparison guide", "How to evaluate a visual collaboration workspace", "A factual checklist for comparing canvas performance, files, permissions, offline recovery and guest review."],
];

export const PUBLIC_GUIDE_PATHS = PUBLIC_GUIDE_META.map(([path]) => path);
