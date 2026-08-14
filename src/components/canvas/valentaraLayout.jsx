// ─── Valentara AI layout + spec → canvas-object engine ───────────────────────
// The AI returns lightweight "specs". We expand each into a real canvas object.
// Specs may carry an optional grid position { gx, gy } so the AI can arrange a
// whole scene (e.g. a workout plan) instead of stacking everything in one place.
// Layout is SIZE-AWARE: columns are as wide as their widest object and rows as
// tall as their tallest object, with comfortable gaps — so nothing overlaps and
// connector lines drawn between objects stay visible with a decent length.
// We also support "line"/"connector" specs that visually link two other specs
// by their index, and a dedicated horizontal "timeline" scene layout.

// Default sizes per type (used for layout math + object creation)
import { defaultSizeFor } from "./objectSizeRegistry.js";
const SIZE = {
  sticky: defaultSizeFor("sticky"), textbox: defaultSizeFor("textbox"), doc: defaultSizeFor("doc"),
  sheet: defaultSizeFor("sheet"), checklist: defaultSizeFor("checklist"), code: defaultSizeFor("code"),
  graph: defaultSizeFor("graph"), timeline: defaultSizeFor("timeline"), timer: defaultSizeFor("widget", "timer"),
  poll: defaultSizeFor("widget", "poll"), task: defaultSizeFor("task"), image: defaultSizeFor("image"),
};

// Comfortable gaps between objects — enough room for connector lines to be
// clearly visible, but not huge empty wastelands.
const COL_GAP = 90;  // horizontal gap between columns
const ROW_GAP = 80;  // vertical gap between rows

function sizeFor(type) {
  const t = (type || "").toLowerCase();
  if (t === "text") return SIZE.textbox;
  if (t === "document") return SIZE.doc;
  if (t === "spreadsheet" || t === "table") return SIZE.sheet;
  if (t === "chart") return SIZE.graph;
  if (t === "roadmap") return SIZE.timeline;
  return SIZE[t] || SIZE.sticky;
}

const isConnector = (spec) => {
  const t = (spec?.type || "").toLowerCase();
  return t === "line" || t === "connector" || t === "arrow";
};

function newId() {
  return Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

// Compute a top-left anchor for each non-connector spec.
// If the AI supplies grid coords (gx,gy) we honour them; otherwise we auto-grid.
// Cells are sized to fit their contents so large docs never overlap small notes.
// Everything is laid out around the current viewport center.
function computeAnchors(specs, center) {
  const c = center();
  const placeable = specs.map((s, i) => ({ s, i })).filter(({ s }) => !isConnector(s));

  // Resolve grid coords for every placeable spec (auto-grid the ones without).
  let autoIdx = 0;
  let maxGx = 0, maxGy = 0;
  const resolved = placeable.map(({ s, i }) => {
    const { w, h } = sizeFor(s.type);
    let gx = Number.isFinite(s.gx) ? s.gx : (autoIdx % 3);
    let gy = Number.isFinite(s.gy) ? s.gy : Math.floor(autoIdx / 3);
    if (!Number.isFinite(s.gx) && !Number.isFinite(s.gy)) autoIdx++;
    maxGx = Math.max(maxGx, gx);
    maxGy = Math.max(maxGy, gy);
    return { s, i, gx, gy, w, h };
  });

  // Per-column width = widest object in that column.
  // Per-row height   = tallest object in that row.
  const colW = {};
  const rowH = {};
  resolved.forEach(({ gx, gy, w, h }) => {
    colW[gx] = Math.max(colW[gx] || 0, w);
    rowH[gy] = Math.max(rowH[gy] || 0, h);
  });

  // Cumulative offsets (left edge of each column, top edge of each row).
  const colX = {};
  let accX = 0;
  for (let gx = 0; gx <= maxGx; gx++) {
    colX[gx] = accX;
    accX += (colW[gx] || 0) + COL_GAP;
  }
  const totalW = accX - COL_GAP;

  const rowY = {};
  let accY = 0;
  for (let gy = 0; gy <= maxGy; gy++) {
    rowY[gy] = accY;
    accY += (rowH[gy] || 0) + ROW_GAP;
  }
  const totalH = accY - ROW_GAP;

  // Center the whole scene around the viewport center.
  const originX = c.x - totalW / 2;
  const originY = c.y - totalH / 2;

  // Small deterministic jitter so a multi-object scene feels like an organic
  // thinking map rather than a rigid grid — but kept well within the gap padding
  // (≈⅓ of the gap) so objects never overlap and connectors stay clean.
  const jitter = (seed, range) => {
    const r = Math.sin(seed * 999.13) * 43758.5453;
    return ((r - Math.floor(r)) - 0.5) * 2 * range; // -range..range
  };
  const multiObject = resolved.length > 2;
  const JX = multiObject ? COL_GAP / 3 : 0;
  const JY = multiObject ? ROW_GAP / 3 : 0;

  const anchors = {}; // specIndex → { x, y, w, h, cx, cy }
  resolved.forEach(({ i, gx, gy, w, h }) => {
    // center object within its (variable-size) column/row cell
    const cellCx = originX + colX[gx] + (colW[gx] || 0) / 2 + jitter(i + 1, JX);
    const cellCy = originY + rowY[gy] + (rowH[gy] || 0) / 2 + jitter(i + 7, JY);
    const x = cellCx - w / 2;
    const y = cellCy - h / 2;
    anchors[i] = { x, y, w, h, cx: cellCx, cy: cellCy };
  });
  return anchors;
}

// Build one real canvas object from a spec, given its computed anchor.
function buildOne(spec, anchor) {
  const id = newId();
  const t = (spec.type || "").toLowerCase();
  const x = anchor.x, y = anchor.y;

  switch (t) {
    case "sticky":
      return { id, type: "sticky", x, y, w: anchor.w, h: anchor.h, text: spec.text || "", color: spec.color || "#fef9c3" };
    case "textbox":
    case "text":
      return { id, type: "textbox", x, y, w: anchor.w, h: anchor.h, text: spec.text || "", fontSize: spec.fontSize || 16, color: spec.color || "#111827", align: spec.align || "left" };
    case "doc":
    case "document":
      return { id, type: "doc", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Untitled Document", content: spec.content || "" };
    case "sheet":
    case "spreadsheet":
    case "table":
      return { id, type: "sheet", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Sheet", rows: Array.isArray(spec.rows) ? spec.rows : [] };
    case "checklist":
      return { id, type: "checklist", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Checklist",
        items: Array.isArray(spec.items) ? spec.items.map(it => typeof it === "string" ? { text: it, done: false } : { text: it.text || "", done: !!it.done }) : [] };
    case "code":
      return { id, type: "code", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Code",
        language: spec.language || "javascript", code: spec.code || "// Write your code here\n" };
    case "image":
      return { id, type: "image", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Valentara visual",
        src: spec.src || spec.url || "", fit: "contain", generatedBy: "valentara" };
    case "graph":
    case "chart": {
      const g = { id, type: "graph", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Chart", chartType: spec.chartType || "bar" };
      if (Array.isArray(spec.data) && spec.data.length) g.data = spec.data;
      if (Array.isArray(spec.series) && spec.series.length) {
        g.series = spec.series.map((s, i) => ({ key: s.key || `s${i}`, name: s.name || s.key || `Series ${i + 1}`, color: s.color || "#7c3aed" }));
      }
      return g;
    }
    case "timeline":
    case "roadmap":
      return { id, type: "timeline", x, y, w: anchor.w, h: anchor.h, title: spec.title || "Roadmap",
        scale: spec.scale || "months",
        milestones: Array.isArray(spec.milestones) ? spec.milestones : [],
        startDate: spec.startDate || new Date().toISOString().slice(0, 10),
        endDate: spec.endDate || new Date(new Date().getFullYear(), 11, 31).toISOString().slice(0, 10) };
    case "timer":
      return { id, type: "widget", widgetType: "timer", x, y, w: anchor.w, h: anchor.h,
        title: spec.title || spec.label || "Timer",
        duration: Math.max(1, Math.round(spec.duration || 300)), elapsed: 0, running: false, mode: spec.mode || "countdown" };
    case "task":
      return { id, type: "task", x, y, w: anchor.w, h: anchor.h,
        title: spec.title || spec.text || "New Task",
        description: spec.description || "",
        status: ["not_started", "in_progress", "blocked", "in_review", "complete"].includes(spec.status) ? spec.status : "not_started",
        priority: ["urgent", "high", "normal", "low"].includes(spec.priority) ? spec.priority : "normal",
        assignee: spec.assignee || "", due_date: spec.due_date || "", start_date: spec.start_date || "",
        completion: Math.max(0, Math.min(100, Math.round(spec.completion || 0))),
        completed: spec.status === "complete",
        tags: Array.isArray(spec.tags) ? spec.tags : [],
        subtasks: [], dependencies: [], attachments: [],
        created_at: new Date().toISOString() };
    case "poll":
      return { id, type: "widget", widgetType: "poll", x, y, w: anchor.w, h: anchor.h,
        question: spec.question || "What do you think?",
        options: Array.isArray(spec.options) ? spec.options.map((o, i) => ({ id: "o" + i, text: typeof o === "string" ? o : (o.text || ""), votes: 0 }))
          : [{ id: "o0", text: "Option A", votes: 0 }, { id: "o1", text: "Option B", votes: 0 }] };
    default:
      return null;
  }
}

// Build a connecting line/arrow shape between two anchors.
function buildConnector(spec, fromAnchor, toAnchor) {
  if (!fromAnchor || !toAnchor) return null;
  const sx = fromAnchor.cx, sy = fromAnchor.cy;
  const ex = toAnchor.cx, ey = toAnchor.cy;
  const t = (spec.type || "").toLowerCase();
  return {
    id: newId(),
    type: "shape",
    shapeType: t === "arrow" ? "arrow" : "line",
    x: sx, y: sy, w: ex - sx, h: ey - sy,
    strokeColor: spec.color || "#94a3b8",
    fillColor: "none",
    strokeWidth: spec.strokeWidth || 2,
  };
}

// ─── Dedicated horizontal timeline scene ─────────────────────────────────────
// When the AI sends a { type: "timeline-scene", points: [...] } spec we draw a
// real horizontal timeline: one straight line, evenly spaced dated points on it,
// and a note (sticky/textbox) for each point alternating ABOVE and BELOW the
// line — exactly like a hand-drawn timeline. `points` items:
//   { date, title, text, color?, position? ("above"|"below") }
function buildTimelineScene(spec, center) {
  const c = center();
  const points = Array.isArray(spec.points) ? spec.points : [];
  if (points.length === 0) return [];

  const NOTE_W = 200;
  const NOTE_H = 130;
  const STEP = NOTE_W + 80;          // horizontal spacing between points
  const lineLen = Math.max(STEP, (points.length - 1) * STEP);
  const lineY = c.y;                 // the timeline sits on the vertical center
  const startX = c.x - lineLen / 2;

  const objects = [];

  // The main straight horizontal line (an arrow so it reads as a flow of time).
  objects.push({
    id: newId(), type: "shape", shapeType: "arrow",
    x: startX - 50, y: lineY, w: lineLen + 100, h: 0,
    strokeColor: spec.color || "#475569", fillColor: "none", strokeWidth: 3,
  });

  // Optional title above the whole timeline.
  if (spec.title) {
    objects.push({
      id: newId(), type: "textbox",
      x: c.x - 200, y: lineY - 260, w: 400, h: 60,
      text: spec.title, fontSize: 24, color: "#0f172a", align: "center",
    });
  }

  points.forEach((p, idx) => {
    const px = points.length === 1 ? c.x : startX + idx * STEP;
    const above = p.position ? p.position === "above" : idx % 2 === 0;

    // The point marker on the line (a small dot).
    objects.push({
      id: newId(), type: "shape", shapeType: "ellipse",
      x: px - 9, y: lineY - 9, w: 18, h: 18,
      strokeColor: "#0f172a", fillColor: spec.color || "#475569", strokeWidth: 2,
    });

    // A short connector stub from the line to the note.
    const noteY = above ? lineY - 40 - NOTE_H : lineY + 40;
    const stubY1 = above ? lineY - 40 : lineY + 40;
    objects.push({
      id: newId(), type: "shape", shapeType: "line",
      x: px, y: lineY, w: 0, h: stubY1 - lineY,
      strokeColor: "#94a3b8", fillColor: "none", strokeWidth: 2,
    });

    // The dated note (sticky) for this point.
    const dateLabel = p.date ? `${p.date}\n\n` : "";
    const titleLabel = p.title ? `${p.title}\n` : "";
    objects.push({
      id: newId(), type: "sticky",
      x: px - NOTE_W / 2, y: noteY, w: NOTE_W, h: NOTE_H,
      text: `${dateLabel}${titleLabel}${p.text || ""}`.trim(),
      color: p.color || (above ? "#dbeafe" : "#dcfce7"),
    });
  });

  return objects;
}

// ─── Mind-map / brainstorming scene ──────────────────────────────────────────
// A real thinking map: ONE central hub object, with branches radiating OUTWARD
// in all directions (a sunburst). Each branch can carry child sub-nodes that
// continue further out along the same direction, so the board feels alive and
// spread in every direction — not a line or a grid. Every node is auto-connected
// back to its parent with a line, producing the classic web look.
//
// Spec shape:
//   { type: "mindmap", center: { ...nodeSpec }, branches: [ { ...nodeSpec, children?: [ {...nodeSpec}, ... ] }, ... ] }
// A nodeSpec is a normal object spec (sticky/textbox/doc/checklist/etc.) WITHOUT
// position — positions are computed here.
function buildMindMap(spec, center) {
  const c = center();
  const objects = [];
  const connectors = [];

  const centerSpec = spec.center || { type: "textbox", text: spec.title || "Idea", fontSize: 22, align: "center" };

  // Place the central hub at the viewport center.
  const hubSize = sizeFor(centerSpec.type);
  const hubAnchor = { x: c.x - hubSize.w / 2, y: c.y - hubSize.h / 2, w: hubSize.w, h: hubSize.h, cx: c.x, cy: c.y };
  const hubObj = buildOne(centerSpec, hubAnchor) || buildOne({ type: "textbox", text: "Idea" }, hubAnchor);
  objects.push(hubObj);

  const branches = Array.isArray(spec.branches) ? spec.branches : [];
  const n = Math.max(1, branches.length);

  // Radius of the first ring — large enough that big nodes never collide.
  const RING1 = 360;
  const RING2 = 300; // extra distance from a branch node to its children

  branches.forEach((branch, bi) => {
    // Evenly distribute branches around the full circle, starting at the top.
    const angle = (-Math.PI / 2) + (bi * 2 * Math.PI) / n;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    const bSize = sizeFor(branch.type);
    const bcx = c.x + dirX * RING1;
    const bcy = c.y + dirY * RING1;
    const bAnchor = { x: bcx - bSize.w / 2, y: bcy - bSize.h / 2, w: bSize.w, h: bSize.h, cx: bcx, cy: bcy };
    const bObj = buildOne(branch, bAnchor);
    if (!bObj) return;
    objects.push(bObj);

    // Connect hub → branch.
    connectors.push(buildConnector({ type: "line", color: branch.lineColor || "#cbd5e1" }, hubAnchor, bAnchor));

    // Children continue OUTWARD along the same direction, fanned slightly.
    const children = Array.isArray(branch.children) ? branch.children : [];
    const cn = children.length;
    children.forEach((child, ci) => {
      // Fan children in a small arc around the branch's outward direction.
      const spread = 0.5; // radians of total fan
      const childAngle = cn === 1 ? angle : angle - spread / 2 + (ci * spread) / (cn - 1);
      const cdirX = Math.cos(childAngle);
      const cdirY = Math.sin(childAngle);
      const chSize = sizeFor(child.type);
      const chcx = bcx + cdirX * RING2;
      const chcy = bcy + cdirY * RING2;
      const chAnchor = { x: chcx - chSize.w / 2, y: chcy - chSize.h / 2, w: chSize.w, h: chSize.h, cx: chcx, cy: chcy };
      const chObj = buildOne(child, chAnchor);
      if (!chObj) return;
      objects.push(chObj);
      connectors.push(buildConnector({ type: "line", color: child.lineColor || "#e2e8f0" }, bAnchor, chAnchor));
    });
  });

  return [...connectors, ...objects];
}

// Main entry: expand the AI's spec array into ready-to-place canvas objects.
// Returns objects in render order (connectors first so they sit behind).
export function buildObjectsFromSpecs(specs, center) {
  if (!Array.isArray(specs) || specs.length === 0) return [];

  // Mind-map scene shortcut.
  const mmScene = specs.find(s => (s?.type || "").toLowerCase() === "mindmap");
  if (mmScene) {
    return buildMindMap(mmScene, center);
  }

  // Timeline-scene shortcut: if any spec is a timeline-scene, build it directly.
  const tlScene = specs.find(s => (s?.type || "").toLowerCase() === "timeline-scene");
  if (tlScene) {
    return buildTimelineScene(tlScene, center);
  }

  const anchors = computeAnchors(specs, center);

  const objects = [];
  const connectors = [];

  specs.forEach((spec, i) => {
    if (isConnector(spec)) {
      const from = anchors[spec.from];
      const to = anchors[spec.to];
      const conn = buildConnector(spec, from, to);
      if (conn) connectors.push(conn);
    } else {
      const obj = buildOne(spec, anchors[i]);
      if (obj) objects.push(obj);
    }
  });

  // connectors behind content
  return [...connectors, ...objects];
}

// ─── Organizing engine ───────────────────────────────────────────────────────
// Re-arrange EXISTING canvas objects into clean, grouped columns. The AI returns
// "groups" — each group is a labelled list of existing object ids that belong
// together. We lay groups out as side-by-side columns, neatly stacking each
// group's objects vertically and aligning them. Returns an array of
// { id, x, y } position updates to apply to the live canvas.
export function organizeExistingObjects(groups, allObjects, center) {
  if (!Array.isArray(groups) || groups.length === 0) return [];

  const byId = {};
  allObjects.forEach(o => { byId[o.id] = o; });

  const G_COL_GAP = 90;   // horizontal gap between group columns
  const G_ROW_GAP = 50;   // vertical gap between objects in a column
  const c = center();

  // Resolve each group's real objects (skip ids that no longer exist)
  const resolved = groups
    .map(g => ({
      label: g.label || "",
      items: (Array.isArray(g.ids) ? g.ids : []).map(id => byId[id]).filter(Boolean),
    }))
    .filter(g => g.items.length > 0);

  if (resolved.length === 0) return [];

  // Column width = widest object in that group
  const colWidths = resolved.map(g => Math.max(...g.items.map(o => o.w || 220)));
  const totalW = colWidths.reduce((a, b) => a + b, 0) + G_COL_GAP * (resolved.length - 1);

  let startX = c.x - totalW / 2;
  const topY = c.y - 260; // start groups a bit above center so columns grow downward

  const updates = [];
  resolved.forEach((g, gi) => {
    const colW = colWidths[gi];
    const colCx = startX + colW / 2;
    let y = topY;
    g.items.forEach(o => {
      const w = o.w || 220;
      const h = o.h || 180;
      updates.push({ id: o.id, x: Math.round(colCx - w / 2), y: Math.round(y) });
      y += h + G_ROW_GAP;
    });
    startX += colW + G_COL_GAP;
  });

  return updates;
}
