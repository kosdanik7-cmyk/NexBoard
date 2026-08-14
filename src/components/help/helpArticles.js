// Full Help Center article content. Each category holds articles with a title
// and a detailed body (markdown-lite: **bold**, "**Heading**" lines, "- " bullets,
// "1. " numbered steps, and blank-line paragraphs).
import { PLAN_CATALOGUE } from "@nexboard/contracts";

export const helpCategories = [
  {
    id: "getting-started",
    icon: "BookOpen",
    title: "Getting Started",
    desc: "Create your first workspace, learn the canvas, and invite your team.",
    articles: [
      {
        title: "Creating your first NexBoard workspace",
        body: `A workspace in NexBoard is a single infinite canvas where you and your team think, plan, and build together. Everything you create — sticky notes, drawings, documents, voice notes, milestones — lives inside a workspace, and you can have as many as your plan allows.

**Step-by-step: create a workspace**

1. Sign in and go to your **Dashboard** — this is your home screen listing every workspace you own or collaborate on.
2. Click the **"New Workspace"** button in the top-right corner.
3. Give it a name your team will recognize, like "Q3 Roadmap," "Design Sprint," or "Onboarding Flow." You can always rename it later.
4. Choose a starting point: a **blank canvas** for full freedom, or one of the **built-in templates** (brainstorming, roadmap, retrospective, and more) that pre-populate the canvas with a proven structure.
5. Click Create — you'll land directly on your new canvas, ready to work.

**Choosing between blank and template**

Templates are ideal when you want structure fast: a retrospective template already has "Went well / Didn't go well / Actions" columns; a roadmap template has swimlanes and a timeline. A blank canvas is better for freeform thinking, sketching, or when you have your own structure in mind. Nothing in a template is locked — you can move, edit, or delete any of it.

**Naming, renaming, and organizing**

You can rename a workspace at any time from the Dashboard: click the three-dot menu on its card and choose **"Rename."** Use consistent naming conventions if your team has many boards — for example, prefixing with the team or quarter ("DES — Homepage Redesign," "2026-Q3 Planning") makes search much easier later.

Star your most-used workspaces by clicking the star icon on their card. Starred workspaces are pinned to the top of your Dashboard so you never have to hunt for them.

**What counts toward your workspace limit**

Free includes **${PLAN_CATALOGUE.free.workspaceLimit} workspace** and up to **${PLAN_CATALOGUE.free.projectLimit} projects**. Pro and Ultra remove those fixed workspace and project limits. Only workspaces you own count against your account allocation; boards shared with you do not. Deleted projects enter the recycle window before permanent cleanup, so export anything you need to keep.

**Common questions**

- **Can I duplicate a workspace?** Copy the content you want into a new workspace, or save a group of objects as a reusable template from the canvas.
- **Can someone else own my workspace?** Yes. An administrator can transfer ownership to another eligible active member. NexBoard updates the owner record and owner membership together so the project is never left without an owner.

**Next steps**

Once your workspace is created, open it and try adding your first sticky note by double-clicking anywhere on the canvas. Then explore the left toolbar — pencil, shapes, text, media — and open the built-in tutorial if you'd like a guided tour.`,
      },
      {
        title: "Understanding the canvas: tools, panels, and navigation",
        body: `The canvas is the heart of NexBoard. It's an infinite surface — there are no page boundaries, so you can keep expanding in any direction as your thinking grows. This guide walks through every major region of the interface.

**The toolbar (left side)**

The vertical toolbar on the left holds all your creation tools:

- **Select/move (V)** — click objects to select them, drag to move, drag on empty canvas to box-select multiple objects.
- **Drawing tools** — pencil, pen, marker, and highlighter, each with its own stroke feel, color, and size settings.
- **Eraser** — remove whole strokes or erase pixel-by-pixel.
- **Shapes** — rectangles, circles, diamonds, arrows, and more for diagrams and flowcharts.
- **Sticky notes (S)** — the fastest way to capture an idea.
- **Text boxes (T)** — free-positioned text anywhere on the canvas.
- **Media upload** — drop in images and videos.

Click a tool to activate it; your cursor changes to reflect the active tool. Press **V** or Escape to return to the select tool at any time.

**The header (top)**

The top header holds project-level controls, roughly left to right:

- The **project name** (click to rename) and back-to-Dashboard navigation.
- **Undo / redo** and **zoom controls**.
- **Version history** (the clock icon) — browse and restore past snapshots.
- The **Asset Library** — every image and video you've uploaded, reusable across projects.
- **Valentara AI** (the ✦ sparkle) — your canvas-aware AI assistant.
- **ClickUp** and **Google Drive** integration panels.
- **Export** — download as PNG, JPEG, WebP, or PDF, or save to Drive.
- **Share** and **collaborator presence** — invite teammates and see who's live.

**Navigating an infinite canvas**

- **Scroll** to zoom in and out, centered on your cursor.
- Hold **Space and drag**, or use two fingers on a trackpad, to pan.
- Use the **MiniMap** in the corner for a bird's-eye view — click anywhere on it to jump to that region.
- Press **"fit to screen"** to frame everything on your canvas at once.
- Click a **collaborator's avatar** to snap your view to where they're working.

**Panels and floating sheets**

Several features open as side panels or floating sheets — version history, AI chat, team chat, ClickUp, and settings. They open alongside the canvas rather than covering it, and the canvas stays fully interactive underneath. You can keep the AI panel pinned open while you work, for example, and keep manipulating objects.

**Canvas settings**

From the settings panel you can switch the background between plain, **grid**, **dot**, and **lined** patterns — helpful for alignment and a more structured feel. Settings are per-workspace, so your roadmap can use a grid while your sketchpad stays clean.

**Tips for staying oriented**

- Zoom out periodically to see the whole board and keep related clusters visually grouped.
- Use large text labels as "region headers" for different areas of the canvas.
- Group finished diagrams so they move as one unit and don't get accidentally scattered.`,
      },
      {
        title: "Inviting teammates and setting up collaboration",
        body: `NexBoard is built for real-time teamwork. Inviting people to a workspace takes seconds, and once they're in, everything syncs live.

**Step-by-step: send an invite**

1. Open the workspace you want to share.
2. Click the **Share** button in the top-right header.
3. Enter your teammate's **email address** and send.
4. They receive an email with a direct link to the canvas.

**If they're new to NexBoard**

If the person doesn't have an account yet, the invite link prompts them to create a **free account** first. As soon as they sign in, they automatically join your workspace — no second invite needed. The whole flow typically takes under a minute.

**What collaborators can do**

Collaborators have full editing access to the shared workspace: they can add and edit objects, draw, use voice notes, chat, and see version history. What they can't do is delete the workspace — that's reserved for the owner.

**Working together in real time**

When collaborators are active you'll see:

- Their **live cursors** moving on the canvas with name labels and a unique color per person.
- Their **avatars** in the header, with a green ring when they're actively focused on the canvas.
- Every change appearing instantly — moves, edits, new objects, deletions — typically within a few hundred milliseconds.

Click any avatar to jump your view to exactly where that person is working. This is great for walkthroughs: "follow me" becomes one click.

**Managing access**

From the **Dashboard**, click the three-dot menu on a project card and choose **"Manage Collaborators"** to see everyone with access. Remove a person there and their access is revoked immediately — they can no longer open the workspace.

**Collaboration limits by plan**

The Free plan supports collaboration with a small team per workspace; Pro and Ultra raise those limits for larger groups. Check the Pricing page for current numbers.

**Troubleshooting invites**

- **The invite email didn't arrive** — ask them to check spam, and confirm the address was typed correctly. You can re-send from the Share panel.
- **They see "no access"** — they may have signed in with a different email than the one you invited. The invite is tied to the exact address.
- **You can't see their cursor** — cursors only show while the other person has the canvas tab focused. If they switch tabs, their presence ring fades until they return.`,
      },
      {
        title: "Keyboard shortcuts and productivity tips",
        body: `Learning a handful of shortcuts dramatically speeds up your canvas workflow. NexBoard ships with sensible defaults and lets you remap most of them to fit your muscle memory.

**Tool shortcuts**

- **V** — Select/move tool
- **P** — Pencil
- **T** — Text box
- **S** — Sticky note

**Editing shortcuts**

- **Cmd/Ctrl + Z** — Undo
- **Cmd/Ctrl + Shift + Z** — Redo
- **Cmd/Ctrl + C / V** — Copy / paste (paste lands at your current viewport, so you can copy in one region and paste in another)
- **Cmd/Ctrl + D** — Duplicate the selection in place
- **Delete / Backspace** — Remove the selected object(s)

**Navigation shortcuts**

- **Space + drag** — Pan the canvas
- **Scroll** — Zoom toward the cursor
- **Fit to screen** — Frame everything at once (from the zoom controls)

**Customizing your shortcuts**

Open the **Shortcuts panel** from the canvas to view every binding and remap the ones you use most. A few core editing shortcuts are fixed to prevent conflicts, but the rest are yours to change. Your customizations are saved to your browser, so they follow you across all your workspaces on that device.

**Selection techniques**

- Drag a box on empty canvas to **multi-select** everything inside it.
- Hold **Shift** and click to add or remove individual objects from a selection.
- With multiple objects selected, drag any of them to move the whole set together, or right-click to **group** them permanently.

**Speed tips that add up**

- **Double-click empty canvas** to drop a sticky note instantly — no tool switch needed.
- Use **alignment guides** — they appear as you drag and snap objects into place for clean rows and columns.
- **Duplicate instead of recreate** — copy a styled sticky note or shape and just change the text.
- Keep the **AI panel pinned** while writing-heavy work is happening; asking Valentara to "rewrite this shorter" is faster than editing by hand.
- Save recurring structures (a kanban column set, a meeting-notes block) as an **asset template** so you can drop them onto any canvas in one click.

**A note on trackpads vs mice**

Trackpad users get two-finger pan and pinch-zoom natively, which many people find faster than Space-drag. Mouse users may prefer holding Space and dragging with a higher zoom-scroll speed. Try both and keep what feels fluid.`,
      },
      {
        title: "Importing content from other tools",
        body: `You don't have to start from scratch. NexBoard makes it easy to bring existing content — images, files, documents, and text — onto the canvas from wherever it lives today.

**Images and media**

Upload images and videos directly using the **media tool** in the toolbar, or simply **drag files from your computer** straight onto the canvas — they're placed exactly where you drop them. Supported everyday formats include PNG, JPEG, WebP, GIF, and common video formats.

Every upload is also saved to your **Asset Library**, so you can reuse the same logo, screenshot, or diagram across projects without re-uploading.

**Google Drive**

Connect Google Drive to import files directly from your Drive without downloading them first:

1. Open the **Drive panel** from the canvas header.
2. Authorize your Google account (one-time, secure OAuth flow).
3. Browse or search your Drive with the file picker.
4. Select a file — NexBoard places it on your canvas.

Images arrive as resizable image objects; other files are added as document references you can open. See the Integrations category for a full guide.

**Paste from anywhere**

Copy text or images from other apps — a doc, a spreadsheet, a website, a chat — and **paste directly onto the canvas** (Cmd/Ctrl + V). Pasted text becomes an editable text object; pasted images become image objects. This is often the fastest migration path: copy section by section, paste, arrange.

**Migrating structured notes and documents**

For longer, formatted content from tools like Notion, Google Docs, or Confluence, use **floating documents** on the canvas. They support rich text formatting — headings, lists, bold/italic, and more — so your content keeps its structure instead of collapsing into plain text. Create a floating doc, then paste your content in.

**Migrating task lists**

If your tasks live in ClickUp, connect the **ClickUp integration** and map canvas milestones to your existing tasks rather than re-typing them — changes then stay in sync both ways.

**Practical migration tips**

- Bring content over **in themes, not all at once** — one canvas region per source document keeps things navigable.
- Add a large text label above each imported cluster so the origin is obvious.
- Once imported, ask **Valentara AI** to summarize or reorganize the imported material — it reads everything on the canvas, so it can turn a wall of pasted notes into a clean structure for you.`,
      },
    ],
  },
  {
    id: "canvas-drawing",
    icon: "Layout",
    title: "Canvas & Drawing",
    desc: "Everything about drawing tools, objects, and canvas controls.",
    articles: [
      {
        title: "Using drawing tools: pencil, pen, marker, highlighter",
        body: `NexBoard includes four freehand drawing tools, each tuned for a different job. Understanding when to reach for each one makes your boards clearer and faster to produce.

**The four tools**

- **Pencil** — A clean, precise line with consistent width. Best for sketching diagrams, wireframes, and quick annotations where accuracy matters.
- **Pen** — A smooth, slightly weighted stroke that responds to your movement, ideal for handwriting, signatures, and organic sketches.
- **Marker** — A bolder, fully opaque stroke for emphasis, headers, and bold shapes that need to read from a distance (or a zoomed-out view).
- **Highlighter** — A semi-transparent stroke that layers **over** other content without hiding it — perfect for calling attention to notes, circling clusters, and marking up screenshots.

**Adjusting color and stroke size**

When a drawing tool is active, a popup appears letting you change the **color** and **stroke size**. Your last-used settings are remembered **per tool**, so your highlighter can stay yellow and thick while your pencil stays black and thin. Switching tools never resets your choices.

**Drawing technique tips**

- Zoom in before drawing detail — strokes scale with the canvas, so drawing at higher zoom gives you finer control.
- For straighter freehand lines, draw faster; slow strokes capture every wobble.
- Layer highlighter **after** the content it emphasizes so the transparency effect reads correctly.
- Use marker sparingly for hierarchy: if everything is bold, nothing is.

**Erasing**

The eraser has two modes:

- **Stroke erase** — click any stroke to remove it entirely. Fast for cleaning up whole lines.
- **Pixel erase** — drag to erase parts of strokes, like a physical eraser. Useful for trimming the end of a line or splitting one stroke into two.

The eraser works correctly at every zoom level — its effective size is relative to what you see on screen.

**Drawings are objects too**

Finished strokes behave like any other canvas object: select them with the select tool (V), move them, group them with related notes, copy-paste them, and undo/redo changes. Grouping a hand-drawn diagram with its labels keeps everything together when you rearrange the board.

**Collaboration and drawing**

In a live session, teammates see your strokes appear in real time as you draw. Combined with voice notes or team chat, sketching live is one of the fastest ways to explain an idea remotely.`,
      },
      {
        title: "Adding and editing sticky notes",
        body: `Sticky notes are the fastest way to capture ideas on the canvas — and the backbone of most brainstorms, retrospectives, and planning sessions.

**Adding a note**

There are two ways:

1. Select the **sticky note tool (S)** in the toolbar and click anywhere on the canvas.
2. Or simply **double-click any empty canvas** — a note appears instantly, ready for typing. This works regardless of which tool is active, making it the fastest capture method in the app.

**Editing text**

Click into a note to edit its text. Notes **auto-size to fit their content**, so you never have to manually resize to avoid clipped text. Keep notes short — one idea per note is the golden rule. If a note is turning into a paragraph, it probably wants to be a text box or floating document instead.

**Using color deliberately**

Use the color options to categorize notes. Common patterns that work well:

- **One color per theme** — e.g., yellow for ideas, pink for risks, green for decisions.
- **One color per person** — everyone picks a color at the start of a brainstorm, making authorship visible at a glance.
- **One color per status** — e.g., blue for "to discuss," green for "agreed."

Announce your color convention with a small legend in the corner of the canvas so newcomers can decode the board.

**Moving and organizing**

Drag notes anywhere. Select several at once (drag a box around them, or Shift-click) and move them as a set, or right-click to **group** them into a permanent cluster. **Alignment guides** appear as you drag, snapping notes into clean rows and columns — great for affinity mapping and kanban-style layouts.

**Sticky notes + Valentara AI**

Because Valentara AI reads your canvas, sticky notes become raw material: ask it to "cluster these notes by theme," "summarize the sticky notes in the top-left area," or "turn these notes into a checklist." Select a single note to use the **AI Context Toolbar** for quick actions like Expand or Rewrite.

**Collaboration**

In a live session, notes other people add appear instantly, and you can see who's editing what through their cursor position. During a rapid-fire brainstorm, expect the canvas to feel like a shared wall of ideas building in real time.

**Tips**

- Double-click → type → Escape → double-click again is the fastest capture loop.
- Duplicate a styled note (Cmd/Ctrl + D) and just change the text to keep colors consistent.
- After a brainstorm, drag notes into labeled columns before the meeting ends — organized boards get revisited, chaotic ones get abandoned.`,
      },
      {
        title: "Working with shapes and connectors",
        body: `Shapes give structure to diagrams, flowcharts, and frameworks. Combined with text and connectors, they turn a freeform canvas into precise, shareable visuals.

**Adding shapes**

Open the **shape tool** in the toolbar to pick from rectangles, circles, diamonds, arrows, and more. Then **click and drag** on the canvas to draw the shape at exactly the size you want. Release, and the shape is placed and selected, ready for styling.

**Styling shapes**

With a shape selected you can:

- **Recolor** it — fill and stroke colors are adjustable.
- **Resize** it using the handles at the corners and edges.
- **Rotate** it using the rotation handle to angle it precisely.

Shapes support the same copy, paste, duplicate, and group operations as every other object, so building a row of identical process boxes is one drag plus a few duplicates.

**Adding text to diagrams**

Pair shapes with **text boxes** layered on top for labels. Group each shape with its label so they move as one unit — this is the single biggest tidiness win when building flowcharts.

**Connectors and arrows**

Use **arrow shapes** to connect related items — the visual language of flowcharts, dependency maps, and user journeys. Position an arrow between two objects to show the relationship, and rotate it to point precisely. For elbow-style flows, chain multiple arrows.

**Building common diagram types**

- **Flowchart** — rectangles for steps, diamonds for decisions, arrows for flow. Keep a consistent left-to-right or top-to-bottom direction.
- **Dependency map** — one shape per workstream, arrows showing what blocks what.
- **Venn-style overlaps** — two or three circles with reduced-opacity fills.
- **Frameworks (2x2s, funnels)** — rectangles plus text labels; enable the background grid for clean quadrant alignment.

**Precision tips**

- **Alignment guides** snap shape edges and centers to nearby objects while you drag — release when the guide appears for pixel-clean layouts.
- Turn on the **grid background** from canvas settings when building anything with rows and columns.
- Zoom in for fine positioning; small nudges are easier at higher zoom.
- **Group finished diagrams** so a stray drag never disassembles an hour of work.

**Shapes + AI**

Valentara AI can arrange existing content into structured layouts for you — ask it to "lay these out as a flowchart" or "organize this into a 3-column grid" and refine from there.`,
      },
      {
        title: "Creating and formatting text boxes",
        body: `Text boxes are for longer or free-positioned text that isn't tied to a sticky note — labels, headings, paragraphs, and annotations that live anywhere on the canvas.

**Adding text**

Select the **text tool (T)** and click where you want the text to start, then type. Text boxes **grow as you type**, so you don't need to pre-size them. Press Escape or click away when you're done; click back into the box any time to keep editing.

**Formatting options**

With a text box selected you can adjust:

- **Font size** — from small annotations to large section headers.
- **Weight** — regular for body text, bold for emphasis and headings.
- **Alignment** — left, center, or right, depending on the layout around it.

**When to use a text box vs a sticky note vs a document**

- **Sticky note** — one atomic idea, part of a brainstorm or cluster. Auto-sizes, colored, feels like a card.
- **Text box** — labels, headings, captions, and freeform paragraphs that annotate the canvas itself.
- **Floating document** — long-form, richly formatted content: meeting notes, specs, briefs. Supports headings, lists, and full rich-text styling, and scrolls internally instead of sprawling across the canvas.

A good rule: if it's a title or annotation, text box; if it's an idea among many, sticky note; if it has sections, document.

**Positioning and layering**

Text boxes can be placed anywhere and layered above or below other objects — so you can caption an image, label a region of the canvas, or headline a cluster of notes. Drag to reposition, and use **alignment guides** to keep labels lined up with the content they describe.

**Large text as canvas structure**

One of the most effective canvas habits: use very large text boxes as **region headers** ("IDEAS," "IN PROGRESS," "DECISIONS") so anyone landing on the board understands its geography instantly, even fully zoomed out.

**Text + AI**

Select any text box and the **AI Context Toolbar** appears — use it to expand a stub into full detail, rewrite for tone or length, summarize, or convert prose into a checklist without retyping anything.`,
      },
      {
        title: "Zooming, panning, and navigating large canvases",
        body: `Because the canvas is infinite, good navigation habits are what keep a big board feeling manageable instead of overwhelming. NexBoard gives you several complementary tools.

**Zooming**

- **Scroll** to zoom, centered on your cursor — point at what you want to inspect and scroll in.
- Use the **zoom controls in the header** for precise, stepped levels.
- **"Fit to screen"** frames every object on the canvas at once — your instant orientation reset.

Zoom level affects more than visibility: drawing at higher zoom gives finer stroke control, and reading dense documents is easier zoomed in.

**Panning**

- Hold **Space and drag** with the mouse.
- Or use a **two-finger trackpad gesture**.

Both methods move your view without selecting or disturbing anything. Panning while a drawing tool is active is safe — Space temporarily overrides the tool.

**The MiniMap**

The **MiniMap** shows a thumbnail of your entire canvas with a viewport indicator marking where you currently are. Click anywhere on it to jump directly to that region. On canvases with hundreds of objects spread across a large area, the MiniMap becomes your primary way to move between zones — think of it as the board's world map.

**Presence navigation**

Click a **collaborator's avatar** in the header to snap your view to where they're working. During reviews and walkthroughs this replaces "scroll down… no, more… to the left" with a single click.

**Strategies for organizing large canvases**

- **Zone your canvas** — dedicate regions to purposes (ideation left, decisions right, archive bottom) and label each zone with a large text header.
- **Cluster and group** related content so it moves together and reads as a unit on the MiniMap.
- **Archive, don't delete** — move outdated content to a far corner labeled "Archive" instead of deleting it; version history has your back, but visible archives are quicker to consult.
- Periodically **fit-to-screen** and tidy: a 30-second cleanup after each session keeps the board legible for months.

**Performance note**

NexBoard is built to handle large boards, but extremely media-heavy canvases (dozens of videos, huge images) render fastest when you keep the zoom close to your working area rather than viewing everything at once.`,
      },
      {
        title: "Snapping, alignment guides, and the grid",
        body: `NexBoard helps you build clean, aligned layouts automatically — no manual pixel-nudging required. Three systems work together: alignment guides, background patterns, and grouping.

**Alignment guides**

As you drag any object, **smart guides** appear when its edges or center line up with nearby objects — vertical and horizontal lines flash to show the alignment. Release while a guide is showing and the object **snaps** into perfect alignment.

Guides work for:

- **Edge alignment** — lining up the left, right, top, or bottom edges of neighboring objects.
- **Center alignment** — matching horizontal or vertical centers, ideal for stacking labels over shapes.

This is how you build clean rows of sticky notes, evenly-edged kanban columns, and tidy diagrams at drag speed.

**Background patterns: grid, dots, lines**

From **canvas settings**, choose a background:

- **Grid** — full squares; the strongest visual scaffold for diagrams, 2x2 frameworks, and table-like layouts.
- **Dots** — subtle reference points without visual noise; the popular middle ground.
- **Lined** — horizontal rules, nice for handwriting-heavy boards.
- **Plain** — nothing; maximum focus on content.

The background is a per-workspace setting and purely visual — it helps you eyeball spacing and keep things orderly.

**Consistent spacing at scale**

For layouts bigger than a few objects:

1. Place and align the **first row** carefully using guides.
2. **Select the whole row** and duplicate it (Cmd/Ctrl + D) to create the next row with identical spacing.
3. **Group** completed sections so their internal alignment can never be accidentally disturbed.

Duplicating aligned structures is dramatically faster and cleaner than aligning each new object from scratch.

**When to let go of alignment**

Not everything needs to be square. Brainstorms and sketches often benefit from organic, loose placement — alignment matters most for artifacts others will read: roadmaps, diagrams, presentations, and exports. Align the deliverables; let the thinking stay messy.

**Related AI shortcut**

If a region has grown chaotic, ask **Valentara AI** to reorganize it — "arrange these notes into a grid" or "lay this out as a timeline" — then fine-tune with guides.`,
      },
    ],
  },
  {
    id: "collaboration",
    icon: "Users",
    title: "Collaboration",
    desc: "Real-time collaboration, presence, and sharing.",
    articles: [
      {
        title: "Inviting collaborators to a workspace",
        body: `Sharing a workspace lets others view and edit the canvas with you in real time. Here's everything about how invites work.

**How to invite someone**

1. Open the workspace and click the **Share** button in the canvas header (top-right).
2. Enter your teammate's **email address**.
3. Send — they receive an email with a direct link to the canvas.

New users are prompted to create a **free account** when they open the link; existing users land straight on the canvas. Either way, they're added to the workspace automatically on first open.

**What collaborators get**

Full editing access: they can create and edit every object type, draw, record voice notes, use team chat, view version history, and use Valentara AI within the workspace. Collaborators cannot **delete** the workspace — only the owner can.

**Who can invite**

The workspace owner and existing collaborators can invite others, depending on how the project is set up. If you want tight control over membership, keep inviting in your own hands and periodically review the collaborator list.

**Checking who has access**

From the **Dashboard**, open the three-dot menu on the project card and choose **"Manage Collaborators."** You'll see everyone with access, listed by email.

**Removing access**

From the same Manage Collaborators view, remove any person — their access is revoked **immediately**. They can no longer open the workspace, and their live session (if any) ends. Content they created remains on the canvas; removal affects access, not history.

**Invite etiquette that saves headaches**

- Invite with the **email your teammate actually uses** — access is tied to the exact address.
- For recurring teams, invite everyone at project kickoff so presence and chat history build in one place.
- Before sharing widely, do a quick pass for anything draft-quality you'd rather clean up — collaborators see everything on the canvas.

**Troubleshooting**

- **"They didn't get the email"** — check spam, verify spelling, re-send from the Share panel.
- **"They signed up but can't see the board"** — they likely registered with a different email than the invited one. Re-invite the address they registered with.
- **"I hit my collaborator limit"** — plan limits apply per workspace; upgrading to Pro or Ultra raises them immediately.`,
      },
      {
        title: "Understanding live cursors and presence indicators",
        body: `Presence is what makes NexBoard feel alive during collaboration — you always know who's here, where they are, and what they're touching.

**Live cursors**

When teammates are active on the same canvas, you see their cursors move in **real time**, each labeled with their **name** and rendered in a **unique color** assigned per person. Cursor movement is smooth and near-instant, so pointing at things works naturally: "this one" plus a hovering cursor is often all the communication a review needs.

**Presence avatars in the header**

The header shows an avatar for every collaborator currently in the workspace:

- A **green ring** means they're actively focused on the canvas tab right now.
- The ring **fades** when they switch to another tab or go idle — they're still "in" the workspace, just not looking at it.

Avatars use profile pictures when set, otherwise initials on the person's presence color. Encourage teammates to set profile pictures — busy sessions with six cursors are much easier to parse.

**Click-to-snap navigation**

Click any avatar to **jump your view to where that person is working**. Use cases where this shines:

- **Walkthroughs** — the presenter says "follow me," everyone clicks their avatar.
- **Pairing** — jump to your partner's region instantly after a break.
- **Big-board reviews** — hop between reviewers' areas without hunting.

**How changes propagate**

Every edit — moving a note, typing text, drawing a stroke, deleting an object — syncs to all participants within a few hundred milliseconds. Simultaneous edits are merged intelligently rather than one silently overwriting the other.

**Presence and privacy**

Presence only exists inside workspaces you've been invited to, and only shows activity **on that canvas**. Nobody can see what you're doing elsewhere, and closing the tab removes your active presence.

**Troubleshooting presence**

- **A cursor froze** — the person likely lost connection or switched tabs; their ring will fade shortly.
- **You appear offline to others** — check your connection; presence heartbeats require the tab to stay open and focused.
- **Wrong name showing** — display names come from each user's profile; they can update theirs on the Profile page.`,
      },
      {
        title: "Using the in-canvas team chat",
        body: `Team chat keeps the conversation right next to the work — no switching to Slack and losing the context of what "that one in the corner" means.

**Opening chat**

Open the **chat panel** from the canvas header. It slides in alongside the canvas, which stays fully interactive — you can chat and move objects at the same time.

**How chat works**

- Messages are **tied to the workspace**, so each board has its own conversation history and the context stays with the canvas.
- Everyone with access to the workspace can read and send messages.
- Messages appear in real time for everyone with the panel open.

**What chat is best for**

- **Live coordination** — "look at the top-left cluster," "I'll take the roadmap section," "done with my column."
- **Async notes** — leave a message for teammates in other time zones; they'll see it next time they open the board.
- **Lightweight decisions** — quick yes/no calls that don't warrant a meeting.

**What chat is not for**

Chat is ephemeral coordination, not documentation. For decisions you want to **preserve**, capture them on the canvas itself — a sticky note in a "Decisions" zone or a line in a floating document. The canvas is the artifact people revisit; chat is the hallway conversation around it.

**Combining chat with other collaboration tools**

- **Chat + presence** — say "look here" and let teammates click your avatar to jump to you.
- **Chat + voice notes** — when a message is getting long, record a voice note on the canvas instead; it stays anchored to the relevant work and can be AI-transcribed.
- **Chat + AI** — paste AI-generated summaries into a document rather than chat if they need to persist.

**Etiquette for busy boards**

- Prefix messages with an area when the board is large: "(roadmap) can someone re-check Q3?"
- Batch small comments rather than sending six one-word messages during someone's presentation.`,
      },
      {
        title: "Sharing a canvas as a view-only link",
        body: `Sometimes you want stakeholders to see a canvas without being able to change it — leadership reviewing a roadmap, a client checking design progress, or documentation readers exploring a diagram.

**Creating a view-only share**

Use the **Share menu** in the canvas header to generate a link for people outside your editing team. Viewers can **pan and zoom freely** but can't add, move, edit, or delete anything. Their exploration doesn't disturb your work, and your live edits are visible to them.

**When view-only links shine**

- **Roadmap reviews** — leadership explores the full plan at their own pace instead of squinting at screenshots.
- **Client design reviews** — clients see real, current work without the risk of accidental edits.
- **Documentation** — link a live architecture diagram from your docs; it stays current as you update the canvas.
- **All-hands and demos** — share the link in chat so everyone can follow along on their own screen.

**View-only vs inviting a collaborator**

- Use a **view-only link** when the audience should look, not touch, or when adding them as collaborators is impractical.
- Use a **collaborator invite** when the person needs to contribute — editing, commenting via chat, adding notes.

**Exporting as an alternative**

If you'd rather send a **static snapshot** — something that won't change after you send it — export instead:

- **PNG / JPEG / WebP** for images (with 1x/2x/4x scaling for print and high-DPI screens).
- **PDF** for multi-page documents.
- Export the **full canvas or a selected region**, and optionally save straight to **Google Drive**.

A common pattern: share the view-only link for ongoing visibility and attach a PDF export for the formal record at each milestone.

**Managing shared links**

Treat view-only links like any shared URL — anyone with the link can view. For sensitive boards, prefer collaborator invites (which are tied to specific accounts) and share exports selectively.`,
      },
      {
        title: "Managing collaborator permissions",
        body: `Control who can access and change each workspace — and understand exactly what each role can do.

**The two roles**

- **Owner** — the person who created the workspace. Full control: editing, inviting, removing collaborators, and the exclusive ability to **delete** the workspace. The workspace counts against the owner's plan limits.
- **Collaborator** — invited members. Full **editing** access: all object types, drawing, chat, voice notes, AI, and version history. They can't delete the workspace, and it doesn't count against their own workspace limit.

**Viewing collaborators**

From the **Dashboard**, open the three-dot menu on a project card and choose **"Manage Collaborators"** to see everyone with access, listed by email.

**Removing people**

Remove a collaborator from the same view to instantly revoke their access. Effects:

- They can no longer open or edit the workspace.
- Any live session they had ends.
- Content they created **stays on the canvas** — removal changes access, not history.

Do a quick access review whenever a project wraps up or someone changes teams; stale access is the most common sharing hygiene gap.

**Ownership and handoffs**

Ownership stays with the creator. If you need to hand a board off:

- Keep collaborating — collaborators have full editing rights, so day-to-day work rarely requires an ownership change.
- For a true handoff, the new owner can create a fresh workspace and you can copy content across (or export/import), then archive or delete the original.

**Deleting a workspace**

Only the owner can delete, and deletion is **permanent** — the canvas, documents, voice notes, and history go with it. Export anything worth keeping first (PNG, PDF, or Google Drive). Deleting immediately frees a workspace slot on your plan.

**Permission-related troubleshooting**

- **"A collaborator says the board is read-only"** — if the owner downgraded plans and exceeded the new workspace limit, extra workspaces become read-only until the owner upgrades or reduces their count.
- **"Someone I removed still appears in history"** — version history and past chat messages are records of what happened; removal prevents future access but doesn't rewrite the past.`,
      },
    ],
  },
  {
    id: "valentara-ai",
    icon: "Zap",
    title: "Valentara AI",
    desc: "Getting the most out of the AI assistant.",
    articles: [
      {
        title: "Introduction to Valentara AI",
        body: `Valentara AI is the intelligent assistant built into every NexBoard canvas. Unlike a generic chatbot bolted onto the side of an app, it can read and understand what's actually on your board — and act on it.

**What makes it different**

Valentara AI has **full canvas context**. When you ask it to "summarize the plan," it reads your real sticky notes, documents, checklists, and diagrams — not just the text you typed into the chat. That context changes everything: answers are about *your* work, not generic advice.

**The three ways to use it**

1. **The AI side panel** — a full chat opened from the ✦ button in the header. Best for extended conversations, generation, and canvas-wide requests.
2. **The AI Context Toolbar** — appears when you select an object. One-click actions like Expand, Rewrite, Summarize, and Turn into a checklist.
3. **Voice note intelligence** — every voice note recorded on the canvas can be AI-transcribed and summarized.

**What it can do**

- **Summarize and organize** — condense a wall of brainstorm notes into themes, extract decisions from meeting scribbles, answer "what's the status of X?" based on board content.
- **Generate content** — documents, checklists, outlines, code snippets, and structured plans, placed directly onto your canvas as real objects you can edit.
- **Arrange the canvas** — reorganize scattered objects into structured layouts: mind maps, grids, timelines, and columns.
- **Answer questions** — about anything on the canvas, with the board itself as the source of truth.

**What it deliberately doesn't do**

Valentara AI never acts without being asked, and it doesn't change your canvas silently. It's designed to feel like a thoughtful colleague — helpful when you call on it, invisible when you don't.

**Privacy**

Your canvas content is processed only to generate the response you asked for. It is **not used to train AI models** and is not retained beyond the interaction. See the Privacy Policy for full details.

**Where to go next**

Read "How to use the AI side panel" for the main workflow, and "Prompting tips for better AI results" to get dramatically better output from the same tool.`,
      },
      {
        title: "How to use the AI side panel",
        body: `The AI side panel is your main way to have an extended conversation with Valentara AI — and to put it to work generating and organizing content on your canvas.

**Opening the panel**

Click the **✦ (sparkle) button** in the top-right of the canvas header. The panel opens **alongside** your canvas, not over it — you can keep it pinned open while you work, and the canvas stays fully interactive.

**Having a conversation**

Type a request and send. The AI reads your canvas for context and responds in the panel. Within a session it **remembers earlier messages**, so conversations flow naturally:

- "Summarize the roadmap on this board."
- "Now make it three bullet points."
- "Add a risks section."

No re-explaining needed between turns.

**Acting on the canvas**

Beyond chatting, Valentara AI can **change your canvas** when you ask:

- **Generate and place objects** — "create a checklist for launching the beta," "draft a one-page brief about the ideas in the top cluster" — the output lands on the canvas as real, editable objects.
- **Reorganize existing content** — "arrange these sticky notes into a grid," "turn this cluster into a mind map," "lay the milestones out as a timeline."

Everything the AI places or moves is a normal canvas object afterward — edit, restyle, or undo like anything else.

**Attachments**

You can **attach files** to a message to give the AI extra context — a spec, a screenshot, a data file — and ask questions or generate content based on them.

**Session flow that works well**

1. Start with a broad request ("summarize what's on this board").
2. Refine iteratively ("shorter," "more formal," "focus on risks").
3. When you're happy, ask for it **on the canvas** ("put that in a document next to the roadmap").

**Usage allowance**

AI messages count against your plan's monthly allowance (see "AI usage limits by plan"). The panel is the primary consumer of that allowance, so save it for tasks where canvas context matters — that's where it beats any external chatbot.

**Troubleshooting**

- **Responses feel generic** — point the AI at specifics: name the cluster, region, or object you mean.
- **Hit your limit** — allowances reset each billing month; upgrading raises the cap immediately.`,
      },
      {
        title: "Using the AI Context Toolbar on selected objects",
        body: `The AI Context Toolbar is the fastest way to run AI actions on a single object — no chat, no typing a prompt, one click.

**How it works**

Select any content object on the canvas — a **sticky note, text box, or document** — and a small floating toolbar appears near it with AI quick actions. Pick one; the AI processes just that object and applies the result.

**Available actions**

- **Expand this** — flesh out a brief note into fuller detail. A five-word sticky becomes a proper paragraph of explanation.
- **Rewrite this** — rephrase or improve the wording: clearer, tighter, more professional.
- **Summarize** — condense long content into its key points. Ideal for pasted-in walls of text.
- **Turn into a checklist** — convert prose into actionable items, ready to check off.

**When to use it vs the side panel**

- **Context toolbar** — quick, single-object transformations. You know exactly what you want done to exactly one thing.
- **Side panel** — anything spanning multiple objects or the whole canvas, anything requiring back-and-forth refinement, or generation of brand-new content.

Rule of thumb: one object + one verb = toolbar; everything else = panel.

**Workflow patterns that shine**

- **Brainstorm enrichment** — after a rapid session of terse sticky notes, walk through the keepers and hit **Expand** on each to build them out.
- **Note-to-action pipeline** — paste rough meeting notes into a text box, **Summarize**, then **Turn into a checklist** — minutes to action items in three clicks.
- **Polish pass** — before sharing a board with stakeholders, **Rewrite** the roughest notes for clarity.

**Good to know**

- Toolbar actions count toward your monthly AI allowance like panel messages.
- Results replace or augment the object's content — and **undo (Cmd/Ctrl + Z)** works if you don't like the result.
- If the toolbar doesn't appear, make sure you've selected a text-bearing object (it doesn't apply to shapes or drawings without text).`,
      },
      {
        title: "Prompting tips for better AI results",
        body: `The quality of Valentara AI's output depends a lot on how you ask. These techniques consistently produce better results — most of them exploit the fact that the AI can see your canvas.

**Be specific about the output**

Instead of "write something about our product," try:

- "Write a **3-paragraph executive summary** of the product roadmap on this canvas, **aimed at leadership**."

Name the format, the length, and the audience. Specificity in equals quality out.

**Reference the canvas directly**

Because Valentara AI can see your board, point at it the way you'd point for a colleague:

- "Summarize the sticky notes in the **top-left cluster**."
- "Turn the **checklist next to the roadmap** into a timeline."
- "What risks are mentioned anywhere on this board?"

Spatial references ("top-left," "next to the diagram") and content references ("the notes about pricing") both work.

**Iterate instead of perfecting the first prompt**

Start broad, then refine — the AI remembers the thread within a session:

1. "Draft a project brief from the ideas on this canvas."
2. "Make it more concise."
3. "Add a section on risks."
4. "Now place it as a document next to the roadmap."

Three quick refinements beat one paragraph-long mega-prompt almost every time.

**Ask for structure explicitly**

For visual output, name the layout you want:

- "Arrange these ideas as a **mind map**."
- "Lay this out as a **3-column grid**."
- "Organize the milestones into a **timeline**."

**Give it a role or tone when it matters**

- "Rewrite this as if explaining to a new team member."
- "Make this formal enough for a client deliverable."

**Common prompt patterns worth stealing**

- **The digest** — "Summarize everything added to this board since the last review as 5 bullets."
- **The gap-finder** — "Looking at this plan, what's missing or underspecified?"
- **The converter** — "Turn these meeting notes into a checklist of action items with owners where mentioned."
- **The kickstarter** — "Generate 10 ideas for [topic] as sticky notes I can sort."

**When results disappoint**

- Add the missing constraint (length, audience, format) and re-ask.
- Point more precisely at the content you mean.
- Break big asks into steps — outline first, then expand sections.
- Remember undo works on canvas changes the AI makes.`,
      },
      {
        title: "AI usage limits by plan",
        body: `Valentara AI usage is tiered by plan, so teams that rely on it heavily can scale up while casual users pay nothing.

**How usage is counted**

Your AI activity counts against a **monthly allowance** that resets each billing month. Requests that count include AI panel messages, Context Toolbar actions, and voice note transcriptions/summaries.

**Free**

Includes **${PLAN_CATALOGUE.free.aiMonthlyRequests} requests per month** for discussion and canvas actions. Normal uploads are included; attaching a stored file to AI analysis is a paid AI feature.

**Pro**

Includes **${PLAN_CATALOGUE.pro.aiMonthlyRequests} requests per month**, AI file analysis, image generation, and the Pro processing profile.

**Ultra**

Includes **${PLAN_CATALOGUE.ultra.aiMonthlyRequests} requests per month**, the Ultra processing profile, and the larger plan token allowance.

**Tracking your usage**

Usage accrues over the billing month and resets automatically at the start of the next one. If you find yourself hitting the ceiling regularly, that's the clearest signal the next tier will pay for itself.

**If you hit your limit**

- Your existing canvas content is never affected — only new AI requests wait until the reset.
- **Upgrading to Pro or Ultra raises your allowance immediately**, mid-cycle, no waiting.

**Making your allowance go further**

- Prefer the **Context Toolbar** for single-object edits — precise requests waste fewer follow-ups.
- Refine with short follow-ups ("shorter," "add risks") rather than re-running big prompts from scratch.
- Batch related questions into one message where it makes sense.

See the **Pricing page** for current allowance numbers and plan pricing — figures there are always the source of truth.`,
      },
    ],
  },
  {
    id: "integrations",
    icon: "Plug",
    title: "Integrations",
    desc: "Connect NexBoard with ClickUp, Google Drive, and more.",
    articles: [
      {
        title: "Connecting your ClickUp account",
        body: `NexBoard integrates with ClickUp so your canvas planning stays in sync with your task tracker — plan visually in NexBoard, execute in ClickUp, and never copy statuses between the two by hand.

**Step-by-step: connect**

1. Open any canvas and click the **ClickUp** button in the header to open the ClickUp panel.
2. Click **Connect** — a secure authorization window opens.
3. Sign in to ClickUp (if needed) and **approve** the requested access.
4. You're returned to NexBoard with the connection active.

The authorization is a standard OAuth flow: NexBoard never sees your ClickUp password, and access can be revoked at any time from either side.

**Choosing where tasks go**

After connecting, the panel walks you through picking your **ClickUp workspace → space → list**. This target list is where NexBoard creates new tasks when you sync a milestone. You can change the target later — new synced milestones will use the new list; already-synced ones keep their existing task links.

**What the connection enables**

- **Two-way milestone sync** — canvas milestones map to ClickUp tasks; changes flow both directions (see the dedicated sync article).
- **Task creation from the canvas** — spin up ClickUp tasks without leaving your planning board.
- **One-click jump** — every synced milestone links directly to its ClickUp task.

**Per-user connection**

The ClickUp connection is **yours** — each teammate connects their own ClickUp account, so tasks are created and updated with proper attribution on the ClickUp side.

**Disconnecting**

You can disconnect at any time from the same panel. Disconnecting:

- Stops all syncing immediately.
- **Leaves your canvas milestones intact** — nothing on the board is deleted.
- Leaves existing ClickUp tasks untouched — they simply stop receiving updates from NexBoard.

Reconnecting later lets you resume syncing.

**Troubleshooting**

- **Authorization window blocked** — allow popups for NexBoard and retry.
- **Your list doesn't appear** — confirm your ClickUp account has access to that space, then reopen the target picker.
- **Connection seems stale** — disconnect and reconnect from the panel to refresh authorization.`,
      },
      {
        title: "Syncing canvas milestones with ClickUp tasks",
        body: `Milestones on your canvas can be mapped to ClickUp tasks and kept in sync **two ways** — the canvas stays your visual planning surface while ClickUp remains the execution tracker, and neither goes stale.

**Creating a synced milestone**

1. Create a **milestone** on the canvas with a name, and optionally a description, status, priority, and due date.
2. Enable **syncing** for it.
3. NexBoard creates a matching **ClickUp task** in your chosen target list and links the two permanently.

From that moment, the pair stays in lockstep.

**What syncs, in both directions**

- **Name / title**
- **Description**
- **Status** — canvas statuses (To Do, In Progress, Review, Done) map to your ClickUp status groups.
- **Priority** — Urgent, High, Normal, Low map to ClickUp priorities.
- **Due date**

Update any of these on the canvas and the ClickUp task updates; change them in ClickUp and the milestone follows.

**How conflicts are resolved**

NexBoard tracks the **last update time on each side**. When both sides changed, the more recent change wins — so the system always converges on whatever was edited last, rather than silently dropping one side's edits.

**Jumping between tools**

Each synced milestone carries a **direct link to its ClickUp task** — one click takes you from the visual plan to the task's comments, assignees, and checklists in ClickUp.

**Working patterns that fit well**

- **Plan → execute** — sketch the quarter as milestones on canvas during planning, sync them all, and let the delivery team live in ClickUp.
- **Status radiator** — keep the canvas open during standups; ClickUp status changes appear on your visual timeline automatically.
- **Selective sync** — not everything needs syncing. Keep exploratory milestones unsynced until they're real commitments.

**Pausing and stopping sync**

Disable sync on a milestone to stop updates flowing for that item — both the milestone and the ClickUp task remain, now independent. Disconnecting ClickUp entirely stops all syncing but deletes nothing on either side.

**Troubleshooting**

- **Changes not appearing** — confirm sync is enabled on that milestone and your ClickUp connection is active in the panel.
- **Status doesn't map** — heavily customized ClickUp status groups map to the nearest equivalent group; check how your list's statuses are grouped in ClickUp.`,
      },
      {
        title: "Connecting Google Drive",
        body: `Connect Google Drive to move files between your Drive and your canvas seamlessly — import without downloading, and export without the download-reupload dance.

**Step-by-step: connect**

1. Open the **Drive panel** from the canvas header.
2. Click to connect — a secure Google authorization window opens.
3. Choose your Google account and **approve** the access.
4. You're returned to NexBoard, connected and ready.

NexBoard requests **only the access it needs** to pick files you choose, import them, and save exports — it's a standard OAuth flow, and your Google password is never shared with NexBoard.

**What you can do once connected**

- **Import files from Drive** directly onto the canvas using the file picker — no local download step. Images arrive as canvas image objects; other files as document references.
- **Save canvas exports straight to Drive** — export as PNG, JPEG, WebP, or PDF and choose Drive as the destination; you get a link to the uploaded file.

Each capability has its own detailed article in this category.

**Per-user connection**

The Drive connection is tied to **your** account — each teammate connects their own Google account, keeping file access and permissions correct on the Google side. A collaborator can't browse your Drive through NexBoard.

**Disconnecting**

Revoke access at any time in two ways:

- Disconnect from the Drive panel in NexBoard, or
- Remove NexBoard's access from your **Google account security settings** (Google Account → Security → Third-party access).

Either way, your canvas content is unaffected — imported files already on canvases stay there; only the live Drive link is severed.

**Troubleshooting**

- **Authorization popup blocked** — allow popups for NexBoard and retry the connect flow.
- **Wrong Google account connected** — disconnect, then reconnect and pick the right account in Google's account chooser.
- **Picker shows no files** — confirm you approved access during authorization; reconnecting refreshes permissions.`,
      },
      {
        title: "Importing files from Google Drive onto the canvas",
        body: `Bring documents, images, and files from Drive into your workspace without downloading them first — the fastest path from "it's in our Drive somewhere" to "it's on the board."

**Step-by-step: import**

1. With Google Drive connected, open the **Drive panel** from the canvas header.
2. The **file picker** opens — browse folders or search by name, exactly like in Drive itself.
3. Select the file you want.
4. NexBoard imports it and **places it on your canvas**.

**What different file types become**

- **Images** (PNG, JPEG, etc.) — placed as full **image objects** you can resize, reposition, layer, and group like any canvas image.
- **Other file types** — added as **document references** you can open, keeping the source material one click away from the discussion about it.

**Imported files are shared context**

Once on the canvas, imported content is part of the workspace — **collaborators see it immediately** in a live session, and it's included in exports and version history like everything else. Note this means importing effectively shares that file's content with everyone on the board — import accordingly.

**Great uses for Drive import**

- **Design reviews** — pull the latest mockups from the shared Drive folder straight onto the review board.
- **Research synthesis** — import source screenshots and report pages, then arrange and annotate them.
- **Meeting prep** — drop the agenda doc and supporting files onto the meeting canvas beforehand.

**Import vs paste vs upload**

- **Drive import** — the file already lives in Drive; keeps you out of the download folder entirely.
- **Direct upload / drag-drop** — the file is on your computer.
- **Paste** — the content is on your clipboard (a screenshot, copied text).

All three end in the same place: normal canvas objects.

**Troubleshooting**

- **Picker won't open** — check the Drive connection status in the panel; reconnect if needed, and allow popups.
- **Can't find a file** — the picker sees what your Google account can see; confirm the file is in (or shared with) the connected account.
- **Import seems slow** — very large files take longer to transfer; the object appears when the import completes.`,
      },
      {
        title: "Saving canvas exports to Google Drive",
        body: `Instead of downloading exports to your computer and re-uploading them to a shared folder, send them straight to Google Drive in one step.

**Step-by-step: export to Drive**

1. Open the **export panel** from the canvas header.
2. Configure your export as usual — **format** (PNG, JPEG, WebP, or PDF), full canvas or a **selected region**, and **scale/quality** settings.
3. Choose **Google Drive** as the save destination.
4. NexBoard renders the export and **uploads it to your Drive**, then gives you a **link** to the uploaded file.

If you haven't connected Drive yet, you'll be prompted to authorize before the upload — a one-time step.

**Why it's useful**

- **Keeps deliverables organized** — exports land in Drive where your team already keeps project files, instead of scattering across personal download folders.
- **Skips the download-reupload step** — one action instead of three.
- **Instantly shareable** — anyone with Drive access to the destination can open the export immediately; paste the link in chat or an email and you're done.

**Workflow patterns**

- **Milestone snapshots** — export the board to Drive at each project milestone, building a visual history of how the plan evolved alongside your other project documents.
- **Client deliverables** — export the polished region of the canvas as a high-scale PNG or PDF directly into the client-shared folder.
- **Meeting artifacts** — after a workshop, export the outcome board to the meeting notes folder while everyone's still on the call.

**Choosing the right format**

- **PNG** — the default for crisp screenshots of the board; use 2x or 4x scale for print or high-DPI displays.
- **JPEG / WebP** — smaller files when photographic content dominates; quality is adjustable.
- **PDF** — the formal-document option, and the right choice when the export will be printed or archived.

**Troubleshooting**

- **Upload fails** — check your Drive connection in the panel and your Google storage quota, then retry.
- **Can't find the file in Drive** — use the link NexBoard provides right after upload; it takes you straight there.`,
      },
      {
        title: "Recording and transcribing voice notes",
        body: `Voice notes let you capture spoken thoughts directly on the canvas — faster than typing, richer in nuance, and anchored exactly where they're relevant.

**Recording a voice note**

1. Use the **voice note tool** on the canvas.
2. Allow microphone access if your browser asks (first time only).
3. Record your message.
4. The note is placed as a **player object** at the spot you choose — right next to the mockup, milestone, or cluster it's about.

That spatial anchoring is the point: instead of "see my comment somewhere in the thread," feedback sits physically on the work it describes.

**Playback**

Anyone with access to the workspace can:

- **Play** the note back.
- **Adjust playback speed** — listen at higher speed to get through long notes quickly.
- **Scrub** through the recording via the progress bar.
- Adjust **volume** independently of their system volume.

**AI transcription and summaries**

Each voice note can be processed by **Valentara AI**:

- **Transcription** — the full spoken content converted to text, making the note **searchable and skimmable**.
- **Summary** — a concise digest of what was said, ideal for long notes where teammates just need the gist.

This turns a quick spoken idea into written, searchable documentation with zero typing. Transcription requests count toward your monthly AI allowance.

**Best uses for voice notes**

- **Design feedback** — record reactions while looking at the mockup; tone carries nuance that typed comments lose.
- **Async context** — leave a spoken walkthrough for teammates in other time zones: "here's where this is at and what I need from you."
- **Idea capture** — record the thought before it evaporates; transcribe it later if it survives scrutiny.
- **Meeting fragments** — capture a key verbal decision right on the relevant part of the board.

**Managing voice notes**

Voice notes are canvas objects — move them, and delete them when obsolete. Audio counts toward your storage, so prune old notes on long-lived boards occasionally.

**Troubleshooting**

- **No microphone access** — grant permission in your browser's site settings and reload.
- **Transcript quality is off** — background noise and crosstalk hurt accuracy; quieter recordings transcribe noticeably better.`,
      },
    ],
  },
  {
    id: "billing",
    icon: "CreditCard",
    title: "Billing & Plans",
    desc: "Subscriptions, upgrades, invoices, and cancellations.",
    articles: [
      {
        title: "What's included in each plan (Free, Pro, Ultra)",
        body: `NexBoard has three plans designed to scale with your team — from trying the product solo to running your whole team's visual work on it daily.

**Free — for individuals and small experiments**

- **${PLAN_CATALOGUE.free.workspaceLimit} workspace** with up to **${PLAN_CATALOGUE.free.projectLimit} projects**
- **Unlimited drawing tools and canvas objects** — the core canvas is never feature-gated
- Real-time collaboration with up to **${PLAN_CATALOGUE.free.collaboratorLimit} collaborators**
- **${PLAN_CATALOGUE.free.aiMonthlyRequests} Valentara AI requests per month**
- Normal board uploads up to **${Math.round(PLAN_CATALOGUE.free.maxFileBytes / 1024 / 1024)} MB per file** and **${Math.round(PLAN_CATALOGUE.free.storageBytes / 1024 / 1024)} MB total storage**
- Export to **PNG and PDF**
- **${PLAN_CATALOGUE.free.versionRetentionDays} days** of version history

The Free plan has no time limit — it's genuinely useful indefinitely, not a trial.

**Pro — for regular team use**

Everything in Free, plus:

- No fixed workspace or project limit
- Up to **${PLAN_CATALOGUE.pro.collaboratorLimit} collaborators** and **${PLAN_CATALOGUE.pro.storageBytes / 1024 ** 3} GB storage**
- **${PLAN_CATALOGUE.pro.aiMonthlyRequests} AI requests per month**, including AI file analysis and image generation
- Protected links, guest review, private templates, larger files, and longer history
- **${PLAN_CATALOGUE.pro.versionRetentionDays} days** of version history

Pro is the right fit when NexBoard becomes part of your weekly workflow — recurring planning boards, living roadmaps, and regular AI use.

**Ultra — for teams that live in NexBoard**

Everything in Pro, plus:

- **${PLAN_CATALOGUE.ultra.aiMonthlyRequests} AI requests per month**, **${PLAN_CATALOGUE.ultra.storageBytes / 1024 ** 3} GB storage**, and up to **${PLAN_CATALOGUE.ultra.collaboratorLimit} collaborators**
- Public client portals, workspace templates, 4K export, and larger collaboration limits
- **Unlimited version history** — every snapshot, forever

Ultra suits teams where the canvas is the primary work surface and history/AI ceilings must never be a consideration.

**How limits behave in practice**

- Workspace limits count **boards you own** — boards you're invited to don't count.
- AI allowances reset **monthly** on your billing date.
- Version history windows are rolling — Pro keeps the last 90 days of snapshots, for example.

**Choosing between monthly and annual**

Both Pro and Ultra offer monthly or **annual billing at a discount**. Annual makes sense once you're confident in the fit; you can switch cycles when changing plans.

**Where to see current numbers**

Exact prices, team-size limits, and AI allowance figures live on the **Pricing page**, which is always the source of truth. This article describes the structure; the Pricing page has today's numbers.`,
      },
      {
        title: "Upgrading or downgrading your plan",
        body: `You can change plans at any time — upgrades apply instantly, and downgrades are handled gracefully so you never lose data.

**Upgrading**

1. Go to the **Pricing page**, or your **Profile → subscription** section.
2. Choose **Pro or Ultra**, and pick **monthly or annual** billing.
3. Complete checkout — payment is handled securely through **Stripe**.
4. Your new limits and features take effect **immediately** after payment: higher AI allowance, lifted workspace limits, longer version history, all live within moments.

Upgrading mid-cycle is prorated by the billing system, so you're never double-charged for overlapping time.

**Downgrading**

Downgrade from your **subscription settings**. Key mechanics:

- Your current plan's features remain active **until the end of the billing period you've paid for**.
- At period end, the lower plan's limits apply.
- If you then exceed the lower plan's workspace limit, **extra workspaces become read-only** — you can still view and export them, but not edit — until you upgrade again or reduce your count to the limit. **Nothing is deleted.**

**Switching between monthly and annual**

You can switch billing cycles when changing plans — moving to annual applies the discount going forward. If you know you'll use NexBoard all year, annual is straightforwardly cheaper.

**Which trigger points suggest an upgrade**

- You keep bumping into the **3-workspace limit** and archiving boards you'd rather keep active.
- You regularly **exhaust your AI allowance** before month's end.
- Your team outgrows the per-workspace collaboration limits.
- You need **version history** beyond 30 days for compliance or long-lived projects.

**Which is right: Pro or Ultra?**

Start with **Pro** — it removes the limits most teams actually hit. Move to **Ultra** when AI usage or version-history depth become the binding constraint, which is a usage pattern you'll recognize clearly if it happens.

**Getting help with plan changes**

Billing questions get priority handling — email **support@nexboard.ca** and mention "billing" in the subject; we typically respond within a few hours on billing issues.`,
      },
      {
        title: "Managing your payment method",
        body: `Your billing details are managed through a secure customer portal — you're always a couple of clicks from updating a card, checking upcoming charges, or fixing a failed payment.

**Opening the billing portal**

From your **Profile → subscription settings**, open the **billing portal**. It's a secure page hosted by Stripe, our payment processor, where all payment management lives.

**What you can do in the portal**

- **Update your payment method** — replace an expired or cancelled card.
- **View upcoming charges** — see what your next invoice will be and when it lands.
- **Change billing information** — company name, billing address, tax details (these appear on future invoices).
- **View and download past invoices** and receipts.

**Security: how your card is handled**

NexBoard uses **Stripe** — the payment infrastructure behind millions of businesses — to process all payments. Your full card details are entered on and stored by Stripe; they **never touch NexBoard's servers**. We see only what's needed to manage your subscription (e.g., card brand and last four digits).

**Failed payments and the grace period**

If a renewal payment fails (expired card, insufficient funds, bank decline):

1. You're **notified** by email.
2. You get a **grace period** to update your payment method — your plan features keep working in the meantime.
3. Payment is retried; once a charge succeeds, everything continues normally.
4. Only if payment can't be collected after the grace period does your plan change take effect — and even then, your data is never deleted; workspaces over the Free limit simply become read-only.

**Common tasks, quickly**

- **New card** — portal → payment methods → add/replace card. Takes a minute.
- **Company name on invoices** — portal → billing information → add your details; future invoices include them.
- **"Why was I charged this amount?"** — portal → invoices shows the exact breakdown including proration and taxes.

For anything the portal doesn't cover, email **support@nexboard.ca** — billing emails get our fastest responses.`,
      },
      {
        title: "Understanding your invoice",
        body: `Every payment generates an invoice you can access, download, and file at any time — here's how to read one and how to get your company details onto it.

**Where to find invoices**

Open the **billing portal** from your subscription settings. The invoices section lists **every past invoice and receipt**, each viewable and downloadable as a PDF — handy for expense reports and bookkeeping.

**What's on an invoice**

- **Plan** — which subscription (Pro or Ultra) the charge covers.
- **Billing period** — the exact date range, monthly or annual.
- **Amount charged** — the plan price, plus any **proration** if you changed plans mid-cycle (upgrades are credited for unused time on the old plan).
- **Taxes** — applicable taxes based on your billing address.
- **Payment method** — card brand and last four digits used.

**Understanding proration line items**

If you upgraded mid-cycle, the invoice may show two lines: a **credit** for the unused remainder of the old plan, and a **charge** for the new plan from the change date. The net is what your card was charged. This is normal and means you never pay twice for the same days.

**Adding company details (VAT, address, company name)**

Need invoices addressed to your company for accounting or tax purposes?

1. Open the **billing portal**.
2. Go to **billing information**.
3. Add your **company name, address, and VAT/tax number**.
4. All **future invoices** include these details automatically.

Details are applied going forward — set them up before your next renewal for cleanest records.

**Annual vs monthly invoicing**

Annual plans generate one invoice per year for the full (discounted) amount; monthly plans generate twelve smaller ones. Finance teams that hate paperwork tend to prefer annual for this reason alone.

**Questions about a specific charge**

If a line item doesn't make sense, email **support@nexboard.ca** with the invoice number — billing questions are prioritized and typically answered within a few hours.`,
      },
      {
        title: "Cancelling your subscription",
        body: `You're free to cancel whenever you like — no phone calls, no retention hoops, and no data hostage-taking.

**How to cancel**

1. Open your **subscription settings** (Profile → subscription).
2. Choose **cancel**.
3. Confirm — that's it.

**What happens immediately**

Nothing disruptive. Your paid features remain fully active **until the end of the current billing period** — you've paid for that time, and you keep it. You won't be charged again.

**What happens at period end**

Your account moves to the **Free plan**:

- Workspaces within the Free limit (${PLAN_CATALOGUE.free.workspaceLimit}) remain fully editable.
- Workspaces **beyond** the limit become **read-only** — you can still open, view, and **export** them (PNG, PDF, or to Google Drive), you just can't edit until you either upgrade again or reduce your owned-workspace count to the limit.
- Version history retention adjusts to the Free plan's 30-day window going forward.
- AI usage drops to the Free allowance.

**Nothing is deleted.** Cancelling changes limits, not data. This is deliberate: your work stays yours.

**Before you cancel — a quick checklist**

- **Export** anything you want guaranteed static copies of.
- Decide which ${PLAN_CATALOGUE.free.workspaceLimit} workspace should stay editable, and consider consolidating content into it.
- Let collaborators know if shared boards will become read-only.

**Coming back**

If you return, upgrading **instantly restores** your full limits — read-only workspaces become editable again the moment your plan is active. Nothing needs to be rebuilt.

**Cancelling an annual plan**

If your situation changed mid-year on an annual plan, email **support@nexboard.ca** — see the Refund policy article; we review annual cancellations case by case and aim to be fair.

**Feedback welcome**

If something drove you away, we genuinely want to know — a one-line reply to the cancellation email helps us fix it for the next person (and maybe for your return).`,
      },
      {
        title: "Refund policy",
        body: `We aim to be fair and straightforward about refunds — no fine-print gymnastics.

**Requesting a refund**

If something went wrong with a charge — a billing error, an accidental renewal, a double charge — email **support@nexboard.ca** with:

- The **email address** on the account
- The approximate **date and amount** of the charge
- A sentence on what happened

Billing issues are prioritized: we typically respond **within a day**, often within hours.

**How refunds are processed**

Approved refunds are returned to your **original payment method** through Stripe. Once issued on our side, the money typically appears within a **few business days**, depending on your bank or card issuer — the delay after issuance is on the banking side, not ours.

**Situations we handle routinely**

- **Accidental renewal** — you meant to cancel but the renewal fired first. Contact us promptly and we'll sort it out.
- **Duplicate or erroneous charges** — refunded once verified, full stop.
- **Charged after cancellation** — shouldn't happen; if it does, we fix it and refund.

**Annual plans**

If you cancel an annual plan partway through, reach out and we'll **review your situation individually**. We don't promise a formula here on purpose — circumstances differ, and we'd rather make things right than lose your trust over a rigid policy.

**What refunds don't cover**

Simply having forgotten to use the product during a period you were subscribed isn't ordinarily refundable — the plan was active and available. That said, if there are extenuating circumstances, tell us; humans read these emails.

**Disputes and chargebacks**

Please contact us **before** opening a bank dispute — direct resolution is faster for you (days vs weeks) and lets us fix root causes. We investigate every billing complaint we receive.

Contact **support@nexboard.ca** for any billing or refund question.`,
      },
    ],
  },
  {
    id: "settings",
    icon: "Settings",
    title: "Settings & Account",
    desc: "Profile, notifications, security, and account management.",
    articles: [
      {
        title: "Updating your profile and display name",
        body: `Your profile controls how you appear to teammates across NexBoard — on cursors, avatars, chat messages, and version history. A clear profile makes collaboration smoother for everyone.

**Where your profile appears**

- **Live cursor labels** — your display name floats next to your cursor during collaboration.
- **Presence avatars** — the header of every shared canvas shows your picture (or initials).
- **Team chat** — messages carry your name and color.
- **Version history** — snapshots record who made them.

**Editing your profile**

1. Open your **Profile page** from the app.
2. Update your **display name** — this takes effect everywhere immediately.
3. Upload a **profile picture** if you'd like one.

**Display name tips**

Use the name your teammates actually call you. In larger organizations, "Sam K." beats a bare "Sam" when two Sams share a board. Avoid team names or roles as display names — presence colors and pictures do the distinguishing work better.

**Profile pictures**

Upload an image and it shows on your avatar throughout the app. If you don't set one, your **initials** are displayed on your assigned presence color — perfectly functional, but in busy sessions with several collaborators, faces are parsed faster than letter pairs. A simple headshot or recognizable avatar noticeably improves the "who's who" experience for your team.

**Your presence color**

Each user gets a distinct color used for their cursor and initial-avatar. This keeps every collaborator visually distinct on a shared canvas.

**Why it matters more than it seems**

In a six-person working session, the canvas has six moving cursors, chat messages scrolling, and version snapshots accumulating. Teams where everyone has a clear name and picture coordinate measurably faster — "follow Priya's cursor" only works if everyone knows which one is Priya's.

**Privacy note**

Your profile is visible to people you share workspaces with — it isn't a public profile. Only collaborators on your boards see your name and picture in context.`,
      },
      {
        title: "Changing your password",
        body: `Account sign-in is handled securely by the platform, and password changes flow through a verified email reset — no old-password-in-a-form weak points.

**Resetting your password**

1. Go to the **sign-in screen**.
2. Choose the **password reset** option.
3. Enter your account email — a **secure reset link** is sent to it.
4. Open the link and set your **new password**.

The link is time-limited and single-use. If it expires before you use it, just request a fresh one.

**If the reset email doesn't arrive**

- Check your **spam/junk** folder — reset emails occasionally land there.
- Confirm you entered the **exact email** your account uses (a common miss when you have multiple addresses).
- Wait a couple of minutes — delivery is usually near-instant but can briefly queue.
- Still nothing? Contact **support@nexboard.ca**.

**Choosing a strong password**

- Make it **long** — length beats complexity; a passphrase of several random words is both stronger and more memorable than "P@ssw0rd1".
- Make it **unique** — never reuse a password across sites. If another service is breached, reused passwords are the first thing attackers try everywhere else.
- Use a **password manager** — it solves both length and uniqueness without memory burden, and autofills correctly only on the real site (a quiet anti-phishing bonus).

**If you suspect unauthorized access**

1. **Reset your password immediately** using the flow above.
2. Review your workspaces for unexpected changes — **version history** shows who changed what and when.
3. Check your collaborator lists for entries you don't recognize.
4. Contact **support@nexboard.ca** so we can review the account with you.

**Good session hygiene**

Sign out on shared or public computers, and prefer your own devices for account management tasks like billing and password changes.`,
      },
      {
        title: "Deleting your account and exporting your data",
        body: `You're always in control of your data — including the right to take it with you and delete everything. Here's how to do both safely.

**Step 1: Export everything you want to keep**

Deletion is permanent, so export first. For each canvas worth keeping:

1. Open it and use the **export panel**.
2. Choose **PNG** (visual snapshot), **PDF** (document-style), or export **straight to Google Drive**.
3. For large canvases, use 2x scale so text remains readable in the export.

Don't forget less-obvious content:

- **Voice notes** — their transcripts can be preserved by generating them before export.
- **Documents** on canvases — included in full-canvas exports, but you may also want to copy critical text out separately.
- **Version history** — historical states can be restored and exported individually if you need a specific past version preserved.

**Step 2: Delete your account**

1. Go to your **account settings**.
2. Choose **delete account**.
3. Confirm — this action is **permanent**.

**What happens after deletion**

All of your data — workspaces, canvases, documents, uploaded assets, and voice notes — is **permanently deleted within 30 days** and cannot be recovered. This includes:

- Every workspace you own (collaborators lose access to them too).
- Your uploaded files and asset library.
- Your profile and account records.

If you had an active paid subscription, deletion ends it — no further charges.

**What deletion doesn't do**

- It doesn't remove content you contributed to **other people's workspaces** — those boards belong to their owners, and your past contributions remain part of them (attributed edits are historical records).

**Alternatives to consider first**

- **Downgrading to Free** keeps your account and data at zero cost — workspaces over the limit go read-only, nothing is lost.
- **Just walking away** is fine too — Free accounts don't expire.

Delete when you specifically want the data gone; downgrade when you just want to stop paying.

**Need help mid-process?**

Contact **support@nexboard.ca** before confirming deletion if anything is unclear — after the fact, there's nothing we can restore.`,
      },
      {
        title: "Understanding data retention after account deletion",
        body: `We're clear about what happens to your data when you leave — no vague "we may retain some information" hand-waving.

**The deletion timeline**

When you delete your account:

1. Deletion is **scheduled immediately** — your account becomes inaccessible right away.
2. All content is **permanently removed within 30 days**. The window exists for safe, orderly deletion across systems, not as a recovery period.
3. After that, the data is **gone** — it cannot be recovered by you or by us.

**What's removed**

- **Workspaces and canvases** you own — including all objects, drawings, and layouts.
- **Documents** and their contents.
- **Uploaded assets** — images, videos, files in your asset library.
- **Voice notes** — audio and any transcripts.
- **Your profile** and account records.

**What about backups?**

Operational backups exist for disaster recovery and cycle out on their own schedule; deleted data ages out of them and is never used to resurrect deleted accounts.

**What's not removed**

- **Contributions to other people's workspaces** — content you added to boards owned by others belongs to those boards' history and remains there. Deleting your account removes *your* data, not the collaborative record of shared work.
- **Legally required records** — minimal billing records may be retained where financial regulations require it, as with any business.

**Our privacy commitments, restated**

- We **do not sell your data**. Ever, to anyone.
- We **do not use your canvas content to train AI models**. Valentara AI processes your inputs only to generate the response you asked for in the moment.
- Data is **encrypted in transit (TLS 1.3) and at rest**.
- Access to production data is restricted to a small number of authorized personnel with multi-factor authentication.

For the complete legal detail, see our **Privacy Policy** — this article is the plain-language version, and the policy is the binding one.

**Questions?**

Privacy questions get real answers from real humans: **support@nexboard.ca**.`,
      },
    ],
  },
];
