// ─── Canvas search index ─────────────────────────────────────────────────────
// Cached searchable text per object. Objects are immutable between edits (they
// are replaced on change), so a WeakMap keyed by object reference acts as a
// self-invalidating index — no rescanning of unchanged objects per keystroke.

const cache = new WeakMap();

const TYPE_WORDS = {
  sticky: "sticky note",
  textbox: "text box",
  doc: "document doc",
  sheet: "spreadsheet sheet table",
  checklist: "checklist list",
  code: "code block snippet",
  graph: "chart graph",
  timeline: "timeline roadmap",
  task: "task todo",
  image: "image picture photo",
  video: "video",
  voicenote: "voice note audio recording",
  group: "group section",
  shape: "shape",
  pdf: "pdf document file paper",
};

const strip = (html) => (html || "").replace(/<[^>]+>/g, " ");

export function searchableText(o) {
  if (cache.has(o)) return cache.get(o);
  const parts = [TYPE_WORDS[o.type] || o.type || ""];
  if (o.type === "widget") parts.push(o.widgetType === "poll" ? "poll widget vote" : o.widgetType === "timer" ? "timer widget" : "widget");
  if (o.type === "shape") parts.push(o.shapeType || "");
  if (o.title) parts.push(o.title);
  if (o.text) parts.push(o.text);
  if (o.content) parts.push(strip(o.content));
  if (o.code) parts.push(o.code);
  if (o.language) parts.push(o.language);
  if (o.transcript) parts.push(o.transcript);
  if (o.question) parts.push(o.question);
  if (o.description) parts.push(o.description);
  if (o.assignee) parts.push(o.assignee);
  if (o.label) parts.push(o.label);
  if (o.src) {
    try { parts.push(decodeURIComponent(String(o.src).split("/").pop().split("?")[0])); } catch {}
  }
  // PDF annotations: searchable with page context ("page 3: note text")
  (o.annotations || []).forEach(a => { if (a?.text) parts.push(`page ${a.page}: ${a.text}`); });
  (o.items || []).forEach(i => parts.push(typeof i === "string" ? i : (i?.text || "")));
  (o.subtasks || []).forEach(s => parts.push(s?.text || ""));
  (o.tags || []).forEach(t => parts.push(typeof t === "string" ? t : (t?.name || t?.label || "")));
  (o.options || []).forEach(op => parts.push(typeof op === "string" ? op : (op?.text || "")));
  (o.milestones || []).forEach(m => parts.push(m?.title || ""));
  (o.rows || []).forEach(r => (r || []).forEach(c => {
    const v = (c && typeof c === "object") ? c.value : c;
    if (v !== "" && v != null) parts.push(String(v));
  }));
  const text = parts.filter(Boolean).join(" \n ");
  cache.set(o, text);
  return text;
}

export function runSearch(objects, query, opts = {}) {
  const q0 = (query || "").trim();
  if (!q0) return [];
  const { matchCase, exact, selectionOnly, selectedIds = [], visibleOnly, viewport, includeHidden, extraTexts } = opts;
  const q = matchCase ? q0 : q0.toLowerCase();

  let exactRe = null;
  if (exact) {
    try { exactRe = new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`); } catch {}
  }
  const tokens = q.split(/\s+/).filter(Boolean);

  return objects.filter(o => {
    if (o.type === "drawing" || o.type === "pincomment") return false;
    if (o.x == null) return false;
    if (!includeHidden && o.hidden) return false;
    if (selectionOnly && !selectedIds.includes(o.id)) return false;
    if (visibleOnly && viewport) {
      const w = Math.abs(o.w || 100), h = Math.abs(o.h || 60);
      if (o.x > viewport.x + viewport.w || o.x + w < viewport.x || o.y > viewport.y + viewport.h || o.y + h < viewport.y) return false;
    }
    let text = searchableText(o);
    // Extra out-of-object corpus (e.g. extracted PDF text) keyed by object id
    if (extraTexts && extraTexts[o.id]) text += " \n " + extraTexts[o.id];
    if (!matchCase) text = text.toLowerCase();
    if (exactRe) return exactRe.test(text);
    return tokens.every(tok => text.includes(tok));
  });
}