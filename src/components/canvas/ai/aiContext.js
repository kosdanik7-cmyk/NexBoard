// ─── Valentara AI canvas context builder ─────────────────────────────────────
// Serializes the whole board — objects (with full text/purpose), positions,
// sizes, selection, viewport visibility, groups, relationships and memories —
// into a rich textual context the LLM can reason over.

const strip = (html) => (html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clean = (t, n = 60) => (t || "").replace(/\s+/g, " ").trim().slice(0, n);

export function describeObject(o, detailed = false) {
  const t = o.type;
  if (t === "sticky") return `sticky note "${clean(o.text, 70)}"`;
  if (t === "textbox") return `text box "${clean(o.text, 70)}"`;
  if (t === "doc") return `document "${o.title || "Untitled"}" — ${clean(strip(o.content), 100)}`;
  if (t === "sheet") {
    const rows = o.rows || [];
    const headers = rows[0] ? rows[0].filter(Boolean).slice(0, 6).join(" / ") : "";
    const excerpt = detailed && rows.length ? ` | sample: ${rows.slice(0, 8).map((row) => row.slice(0, 8).map((cell) => clean(String(cell ?? ""), 35)).join(" | ")).join(" / ")}` : "";
    return `spreadsheet "${o.title || "Sheet"}" (${rows.length} rows${headers ? `, headers: ${headers}` : ""})${excerpt}`;
  }
  if (t === "checklist") {
    const items = o.items || [];
    return `checklist "${o.title || "Checklist"}" (${items.filter(i => i.done).length}/${items.length} done — ${clean(items.slice(0, 5).map(i => i.text).join("; "), 90)})`;
  }
  if (t === "code") return `code block "${o.title || "Code"}" (${o.language || "javascript"})`;
  if (t === "graph") return `chart "${o.title || "Chart"}" (${o.chartType || "bar"})`;
  if (t === "timeline") {
    const items = o.projectPlanItems || o.roadmapItems || o.milestones || [];
    const excerpt = detailed ? ` | ${items.slice(0, 12).map((item) => `${clean(item.title || item.name || "Item", 45)} [${item.status || item.type || "item"}${item.startDate ? ` ${item.startDate}` : ""}${item.endDate ? `..${item.endDate}` : ""}]`).join("; ")}` : "";
    return `Planner "${o.title || "Planner"}" (${items.length} items)${excerpt}`;
  }
  if (t === "task") {
    const bits = [`status:${o.status || "not_started"}`, `priority:${o.priority || "normal"}`];
    if (o.assignee) bits.push(`assignee:${o.assignee}`);
    if (o.due_date) bits.push(`due:${o.due_date}`);
    bits.push(`${o.completion || 0}%`);
    return `task "${o.title || "Task"}" [${bits.join(" ")}]${o.description ? ` — ${clean(o.description, 60)}` : ""}`;
  }
  if (t === "widget") return `${o.widgetType || "widget"} "${clean(o.title || o.question, 50)}"`;
  if (t === "image") return "image";
  if (t === "pdf") return `PDF "${o.title || o.name || "PDF"}"${detailed && (o.extractedText || o.text) ? ` — ${clean(o.extractedText || o.text, 500)}` : ""}`;
  if (t === "presentation") {
    const slides = o.slides || [];
    return `presentation "${o.title || "Presentation"}" (${slides.length} slides)${detailed ? ` | ${slides.slice(0, 15).map((slide, index) => `slide ${index + 1}: ${clean(slide.title || strip(slide.content) || "Untitled", 60)}`).join("; ")}` : ""}`;
  }
  if (t === "video") return "video";
  if (t === "voicenote") return `voice note${o.transcript ? ` (transcript: ${clean(o.transcript, 80)})` : ""}`;
  if (t === "group") return `group${o.label ? ` "${o.label}"` : ""} of ${(o.childIds || []).length} objects`;
  if (t === "shape") return `${o.shapeType || "shape"}`;
  return t;
}

export function buildCanvasContext({ project, objects, selectedIds = [], pan, zoom, activeTool = "select", comments = [], meetingMessages = [], relationships = [], projectMemories = [], globalMemories = [] }) {
  const counts = objects.reduce((acc, o) => { acc[o.type] = (acc[o.type] || 0) + 1; return acc; }, {});
  let ctx = `Project: "${project?.name || "Untitled"}" | Objects: ${objects.length} (${Object.entries(counts).map(([t, n]) => `${n} ${t}`).join(", ") || "empty"})\nActive canvas tool: ${activeTool || "select"}`;

  // Viewport (what the user can currently see)
  let vp = null;
  const el = typeof document !== "undefined" ? document.querySelector("[data-canvas-bg]") : null;
  const rect = el?.getBoundingClientRect();
  if (rect && pan && zoom) {
    vp = { x: -pan.x / zoom, y: -pan.y / zoom, w: rect.width / zoom, h: rect.height / zoom };
    ctx += `\nViewport: user currently sees x:${Math.round(vp.x)}..${Math.round(vp.x + vp.w)}, y:${Math.round(vp.y)}..${Math.round(vp.y + vp.h)} (zoom ${zoom.toFixed(2)})`;
  }
  const isVisible = (o) => {
    if (!vp || o.x == null) return false;
    const w = Math.abs(o.w || 100), h = Math.abs(o.h || 60);
    return !(o.x > vp.x + vp.w || o.x + w < vp.x || o.y > vp.y + vp.h || o.y + h < vp.y);
  };

  // Group membership map
  const groupOf = {};
  objects.filter(o => o.type === "group").forEach(g => (g.childIds || []).forEach(id => { groupOf[id] = g.id; }));

  // Full inventory with ids, positions, sizes, flags
  const placeable = objects.filter(o => o.type !== "drawing").sort((a, b) => {
    const priority = (object) => selectedIds.includes(object.id) ? 0 : isVisible(object) ? 1 : object.type === "timeline" ? 2 : 3;
    return priority(a) - priority(b);
  });
  if (placeable.length > 0) {
    const lines = placeable.slice(0, 90).map(o => {
      const pos = (Number.isFinite(o.x) && Number.isFinite(o.y)) ? ` @(${Math.round(o.x)},${Math.round(o.y)}) ${Math.round(Math.abs(o.w || 0))}x${Math.round(Math.abs(o.h || 0))}` : "";
      const flags = [
        selectedIds.includes(o.id) ? "SELECTED" : "",
        isVisible(o) ? "VISIBLE" : "",
        o.locked ? "locked" : "",
        groupOf[o.id] ? `in group ${groupOf[o.id]}` : "",
      ].filter(Boolean);
      return `- id:${o.id} | ${describeObject(o, selectedIds.includes(o.id) || isVisible(o) || o.type === "timeline")}${pos}${flags.length ? ` [${flags.join(", ")}]` : ""}`;
    });
    ctx += `\n\nFULL OBJECT INVENTORY (exact ids, content, positions, sizes — use these ids for update/delete/convert/connect/group operations and organizing):\n${lines.join("\n")}`;
  }

  if (selectedIds.length > 0) {
    ctx += `\n\nCURRENTLY SELECTED: ${selectedIds.length} object(s) — ids: ${selectedIds.slice(0, 30).join(", ")}. When the user says "these"/"this"/"the selected", they mean these objects.`;
  }

  if (relationships.length > 0) {
    ctx += `\n\nOBJECT RELATIONSHIPS (structured links between objects):\n${relationships.slice(0, 40).map(r => `- ${r.source_object_id} → ${r.target_object_id} (${r.relationship_type})`).join("\n")}`;
  }

  if (comments.length > 0) {
    ctx += `\n\nAUTHORISED PROJECT COMMENTS (cite with kind comment, commentId and objectId when attached):\n${comments.slice(-30).map((comment) => `- commentId:${comment.id} objectId:${comment.object_id || "board"} by ${clean(comment.user_name || comment.author_name || comment.user_email || "collaborator", 45)}: ${clean(comment.body || comment.text, 240)}`).join("\n")}`;
  }

  if (meetingMessages.length > 0) {
    ctx += `\n\nCURRENT JOINED MEETING TRANSCRIPT (authorised participant context):\n${meetingMessages.slice(-40).map((message) => `- ${clean(message.user_name || message.kind || "participant", 45)}: ${clean(message.text, 260)}`).join("\n")}`;
  }

  // Spatial extent
  const placed = objects.filter(o => Number.isFinite(o.x) && Number.isFinite(o.y));
  if (placed.length > 0) {
    const minX = Math.min(...placed.map(o => o.x)), maxX = Math.max(...placed.map(o => o.x + Math.abs(o.w || 200)));
    const minY = Math.min(...placed.map(o => o.y)), maxY = Math.max(...placed.map(o => o.y + Math.abs(o.h || 160)));
    ctx += `\n\nBOARD EXTENT: occupied area spans x:${Math.round(minX)}..${Math.round(maxX)}, y:${Math.round(minY)}..${Math.round(maxY)}.`;
  }

  if (projectMemories.length > 0) {
    ctx += `\n\nPROJECT MEMORY (remembered from earlier conversations in THIS project — honour these):\n${projectMemories.slice(0, 25).map(m => `- ${m.pinned ? "[pinned] " : ""}${m.content}`).join("\n")}`;
  }
  if (globalMemories.length > 0) {
    ctx += `\n\nUSER PREFERENCES (cross-project memories — general preferences only, never project content):\n${globalMemories.slice(0, 15).map(m => `- ${m.pinned ? "[pinned] " : ""}${m.content}`).join("\n")}`;
  }

  return ctx;
}
