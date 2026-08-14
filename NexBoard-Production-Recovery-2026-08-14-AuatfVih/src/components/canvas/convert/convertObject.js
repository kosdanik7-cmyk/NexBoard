// ─── Universal object conversion ─────────────────────────────────────────────
// Converts supported canvas objects into other types, preserving content and
// position. Supports replace / keep / archive handling of the originals.

import { sheetToGraphData } from "../links/liveLinks";
import { defaultSizeFor } from "../objectSizeRegistry.js";

const nid = () => Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
const strip = (html) => (html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export const TARGETS = {
  sticky: ["task", "textbox", "doc", "checklist"],
  textbox: ["sticky", "task", "doc", "checklist"],
  doc: ["sticky", "textbox", "task", "checklist"],
  checklist: ["task", "tasks", "doc", "textbox", "sticky"],
  task: ["sticky", "checklist", "textbox", "doc"],
  sheet: ["graph", "doc", "checklist"],
  voicenote: ["doc", "task", "textbox", "sticky"],
  widget: ["sticky", "textbox", "doc", "task"],
  code: ["doc", "textbox", "sticky"],
  office: ["doc", "textbox", "sticky", "task"],
  graph: ["doc", "textbox", "sticky"],
  timeline: ["doc", "checklist", "task", "textbox"],
  pdf: ["doc", "textbox", "task"],
  image: ["doc", "textbox", "task"],
};

export const TARGET_LABELS = {
  task: "Task",
  tasks: "Individual tasks (one per item)",
  sticky: "Sticky note",
  textbox: "Text box",
  doc: "Document",
  checklist: "Checklist",
  graph: "Chart",
};

// Targets valid for ALL selected objects
export function validTargets(objs) {
  if (!objs.length) return [];
  return objs.reduce((acc, o) => acc.filter(t => (TARGETS[o.type] || []).includes(t)), [...(TARGETS[objs[0].type] || [])]);
}

const textOf = (o) => {
  if (o.text) return o.text;
  if (o.transcript) return o.transcript;
  if (strip(o.content)) return strip(o.content);
  if (o.type === "checklist") return (o.items || []).map((item) => item.text || "").filter(Boolean).join("\n");
  if (o.type === "sheet") return (o.rows || []).map((row) => (row || []).join("\t")).join("\n");
  if (o.type === "timeline") return (o.items || o.events || []).map((item) => item.title || item.text || item.label || "").filter(Boolean).join("\n");
  if (o.type === "code") return [o.title || "Code", o.code || o.content || ""].filter(Boolean).join("\n\n");
  if (o.type === "widget") return [o.title, o.label, o.value].filter(Boolean).join(": ");
  return o.title || o.originalFilename || o.alt || o.caption || "";
};

const taskFrom = (o, title) => ({
  id: nid(), type: "task", x: o.x, y: o.y, ...defaultSizeFor("task"),
  title: (title || textOf(o) || "Task").slice(0, 120),
  description: o.description || (o.type === "doc" ? strip(o.content).slice(0, 400) : o.type === "voicenote" ? (o.transcript || "").slice(0, 400) : ""),
  status: "not_started", priority: "normal", assignee: "", due_date: "", start_date: "",
  completion: 0, completed: false, tags: [], subtasks: [], dependencies: [], attachments: [],
  created_at: new Date().toISOString(),
  zIndex: o.zIndex,
});

// Convert one object → array of new objects (positioned at/near the original)
export function convertOne(o, target) {
  if (target === "task") {
    const t = taskFrom(o);
    if (o.type === "checklist") {
      t.title = o.title || "Task";
      t.subtasks = (o.items || []).map((it, i) => ({ id: "s" + i, text: it.text || "", done: !!it.done }));
      const done = t.subtasks.filter(s => s.done).length;
      t.completion = t.subtasks.length ? Math.round((done / t.subtasks.length) * 100) : 0;
    }
    return [t];
  }
  if (target === "tasks" && o.type === "checklist") {
    return (o.items || []).filter(it => (it.text || "").trim()).map((it, i) => ({
      ...taskFrom(o, it.text),
      x: o.x, y: o.y + i * 170,
      status: it.done ? "complete" : "not_started",
      completed: !!it.done, completion: it.done ? 100 : 0,
    }));
  }
  if (target === "sticky") {
    return [{ id: nid(), type: "sticky", x: o.x, y: o.y, ...defaultSizeFor("sticky"), text: textOf(o).slice(0, 400), color: o.color || "#fef9c3", zIndex: o.zIndex }];
  }
  if (target === "textbox") {
    return [{ id: nid(), type: "textbox", x: o.x, y: o.y, ...defaultSizeFor("textbox"), text: textOf(o).slice(0, 400), fontSize: 16, color: "#111827", align: "left", zIndex: o.zIndex }];
  }
  if (target === "doc") {
    const body = o.content || (o.transcript ? `<p>${o.transcript}</p>` : "") ||
      (o.type === "checklist" ? `<ul>${(o.items || []).map(it => `<li>${it.done ? "✅ " : ""}${it.text || ""}</li>`).join("")}</ul>` : `<p>${textOf(o)}</p>`);
    return [{ id: nid(), type: "doc", x: o.x, y: o.y, ...defaultSizeFor("doc"), title: (o.title || textOf(o).slice(0, 50) || "Document"), content: body, zIndex: o.zIndex }];
  }
  if (target === "checklist") {
    const items = o.type === "task"
      ? (o.subtasks || []).map(s => ({ text: s.text, done: !!s.done }))
      : textOf(o).split("\n").map(l => l.trim()).filter(Boolean).map(l => ({ text: l, done: false }));
    return [{ id: nid(), type: "checklist", x: o.x, y: o.y, ...defaultSizeFor("checklist"), title: o.title || textOf(o).slice(0, 40) || "Checklist", items, zIndex: o.zIndex }];
  }
  if (target === "graph" && o.type === "sheet") {
    const g = sheetToGraphData(o);
    return [{ id: nid(), type: "graph", x: o.x, y: o.y, ...defaultSizeFor("graph"), title: o.title || "Chart", chartType: "bar", zIndex: o.zIndex, ...(g || {}) }];
  }
  return [];
}

// handling: "replace" | "keep" | "archive"
export function performConversion(prevObjects, ids, target, handling) {
  const originals = prevObjects.filter(o => ids.includes(o.id) && o.x != null);
  if (!originals.length) return { next: prevObjects, newIds: [] };

  let next = [...prevObjects];
  const newIds = [];
  const allCreated = [];

  originals.forEach(o => {
    const created = convertOne(o, target);
    if (!created.length) return;
    if (handling === "keep") {
      // Place converted copies to the right of the original
      created.forEach(c => { c.x = (c.x || 0) + Math.abs(o.w || 220) + 50; });
    }
    created.forEach(c => { newIds.push(c.id); allCreated.push(c); });
  });
  if (!allCreated.length) return { next: prevObjects, newIds: [] };

  if (handling === "replace") {
    next = next.filter(o => !ids.includes(o.id));
  } else if (handling === "archive") {
    // Move the originals below the selection and wrap them in an "Archive" group
    const minY = Math.min(...originals.map(o => o.y));
    const maxY = Math.max(...originals.map(o => o.y + Math.abs(o.h || 100)));
    const shift = (maxY - minY) + 220;
    next = next.map(o => ids.includes(o.id) ? { ...o, x: o.x, y: o.y + shift } : o);
    const moved = next.filter(o => ids.includes(o.id));
    const pad = 14;
    const bx = Math.min(...moved.map(o => o.x)) - pad;
    const by = Math.min(...moved.map(o => o.y)) - pad;
    const bw = Math.max(...moved.map(o => o.x + Math.abs(o.w || 100))) + pad - bx;
    const bh = Math.max(...moved.map(o => o.y + Math.abs(o.h || 100))) + pad - by;
    next.push({ id: "group_" + nid(), type: "group", childIds: moved.map(o => o.id), x: bx, y: by, w: bw, h: bh, label: "Archive" });
  }

  next = [...next, ...allCreated];
  return { next, newIds };
}
