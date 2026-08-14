// Public integration pages — only integrations that actually exist in NexBoard.

export const INTEGRATIONS = [
  {
    slug: "google-drive",
    name: "Google Drive",
    seoTitle: "NexBoard Google Drive Integration",
    seoDescription: "Connect Google Drive to NexBoard to import images and files onto your canvas and save board exports straight back to your Drive.",
    h1: "Google Drive + NexBoard",
    intro: "Bring your Drive files onto the canvas and send finished work back. The Google Drive integration lets you import images and files directly into a workspace and save canvas exports to any Drive folder.",
    capabilities: [
      "Import images and files from your Drive using the built-in file picker",
      "Save canvas exports (images, PDFs) directly to a Drive folder you choose",
      "Each user connects their own Google account — files stay in your Drive",
      "Access can be disconnected from your Google account settings at any time",
    ],
    permissions: "NexBoard requests limited, file-scoped Google Drive access: it can only open files you explicitly pick and save files you explicitly export. It cannot browse or read the rest of your Drive.",
    setup: [
      "Open a workspace and choose Import from Drive (or export with Save to Drive).",
      "Sign in with your Google account when prompted and grant access.",
      "Pick files to import, or choose a destination folder for exports.",
    ],
    limitations: [
      "Files are copied onto the canvas at import time — later Drive edits don't update the canvas copy.",
      "Google Workspace admin policies may restrict third-party access in some organisations.",
    ],
    privacy: "NexBoard never scans your Drive. Only files you explicitly select are transferred, and your Google tokens are used solely for the import/export actions you initiate.",
  },
  {
    slug: "clickup",
    name: "ClickUp",
    seoTitle: "NexBoard ClickUp Integration",
    seoDescription: "Connect NexBoard to ClickUp with independent OAuth and supported task actions when the provider is configured.",
    h1: "ClickUp + NexBoard",
    intro: "Plan visually in NexBoard and run supported ClickUp task actions through an independently authenticated connection. Availability is verified against the live deployment before a Connect button appears.",
    capabilities: [
      "Create ClickUp tasks from supported NexBoard project items in the list of your choice",
      "Update supported task fields and refresh linked task state on demand",
      "Open the linked ClickUp task directly from the canvas",
      "A dashboard tab summarises synced milestone health inside NexBoard",
    ],
    permissions: "Each user connects their own ClickUp account via OAuth. NexBoard accesses only the workspaces, spaces and lists your ClickUp account can access, and only to read and update the tasks you link.",
    setup: [
      "Open the ClickUp panel from the canvas toolbar and connect your account.",
      "Choose the ClickUp workspace, space, folder and list for the action.",
      "Create or update the supported task, then refresh the connection when you need current remote state.",
    ],
    limitations: [
      "The independent adapter supports explicit task, comment, time and attachment actions; it does not claim background two-way sync unless webhooks are configured and verified.",
      "Status mapping follows your ClickUp list's status groups.",
    ],
    privacy: "Your ClickUp token is used only for the sync actions you configure. NexBoard does not read unrelated ClickUp data.",
  },
];

export function getIntegration(slug) {
  return INTEGRATIONS.find((i) => i.slug === slug);
}
