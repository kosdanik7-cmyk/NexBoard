// ─── Valentara AI operation engine ───────────────────────────────────────────
// Pure, synchronous computation of the next canvas state from an AI action
// (creations + organize groups + operations on existing objects). Returns the
// changed/created/deleted ids, relationship + memory side effects to persist,
// and an undo snapshot so the specific AI action can be reverted later.

import { buildObjectsFromSpecs, organizeExistingObjects } from "../valentaraLayout";
import { defaultSizeFor } from "../objectSizeRegistry.js";

const newId = () => Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);

// Defaults applied when converting an object to a new type in place
const CONVERT_DEFAULTS = {
  task: (o) => ({
    ...defaultSizeFor("task"), title: o.title || o.text || "Task", description: o.description || "",
    status: "not_started", priority: "normal", assignee: "", due_date: "", start_date: "",
    completion: 0, completed: false, tags: [], subtasks: [], dependencies: [], attachments: [],
  }),
  sticky: (o) => ({ ...defaultSizeFor("sticky"), text: o.text || o.title || "", color: o.color || "#fef9c3" }),
  textbox: (o) => ({ ...defaultSizeFor("textbox"), text: o.text || o.title || "", fontSize: 16, color: "#111827", align: "left" }),
  doc: (o) => ({ ...defaultSizeFor("doc"), title: o.title || (o.text ? o.text.slice(0, 40) : "Document"), content: o.content || (o.text ? `<p>${o.text}</p>` : "") }),
  checklist: (o) => ({
    ...defaultSizeFor("checklist"), title: o.title || (o.text ? o.text.slice(0, 40) : "Checklist"),
    items: o.items || (Array.isArray(o.subtasks) ? o.subtasks.map(s => ({ text: s.text, done: !!s.done })) : []),
  }),
};

const isConnectorSpec = (s) => ["line", "arrow", "connector"].includes((s?.type || "").toLowerCase());

// Human-readable step list shown in the approval card
export function summarizePlan({ operations = [], objects = [], groups = [] }) {
  const steps = [];
  const creations = (objects || []).filter(s => !isConnectorSpec(s));
  const connectors = (objects || []).length - creations.length;
  const byType = {};
  creations.forEach(s => {
    const t = (s.type || "object").toLowerCase();
    if (t === "mindmap") {
      const n = 1 + (s.branches || []).reduce((a, b) => a + 1 + (b.children || []).length, 0);
      steps.push(`Build a mind map with ${n} connected nodes`);
    } else if (t === "timeline-scene") {
      steps.push(`Build a timeline with ${(s.points || []).length} points`);
    } else {
      byType[t] = (byType[t] || 0) + 1;
    }
  });
  Object.entries(byType).forEach(([t, n]) => steps.push(`Create ${n} ${t}${n > 1 ? "s" : ""}`));
  if (connectors > 0) steps.push(`Draw ${connectors} connector${connectors > 1 ? "s" : ""}`);
  const count = (op) => operations.filter(o => o?.op === op).length;
  const upd = count("update") + count("move"); if (upd) steps.push(`Update ${upd} existing object${upd > 1 ? "s" : ""}`);
  const del = count("delete"); if (del) steps.push(`Delete ${del} object${del > 1 ? "s" : ""}`);
  const conv = count("convert"); if (conv) steps.push(`Convert ${conv} object${conv > 1 ? "s" : ""}`);
  const conn = count("connect"); if (conn) steps.push(`Connect ${conn} pair${conn > 1 ? "s" : ""} of related items`);
  const grps = operations.filter(o => o?.op === "group");
  if (grps.length) steps.push(`Group ${grps.reduce((a, g) => a + (g.ids?.length || 0), 0)} objects into ${grps.length} group${grps.length > 1 ? "s" : ""}`);
  const ung = count("ungroup"); if (ung) steps.push(`Ungroup ${ung} group${ung > 1 ? "s" : ""}`);
  const layers = count("layer"); if (layers) steps.push(`Change the layer of ${layers} object${layers > 1 ? "s" : ""}`);
  if ((groups || []).length) steps.push(`Arrange ${groups.reduce((a, g) => a + (g.ids?.length || 0), 0)} objects into ${groups.length} organized section${groups.length > 1 ? "s" : ""}`);
  const rem = count("remember"); if (rem) steps.push(`Save ${rem} memor${rem > 1 ? "ies" : "y"}`);
  const forg = count("forget"); if (forg) steps.push(`Forget ${forg} memor${forg > 1 ? "ies" : "y"}`);
  return steps;
}

// How many objects an action touches + whether it is destructive
export function countAffected({ operations = [], objects = [], groups = [] }) {
  let affected = 0;
  (objects || []).forEach(s => {
    const t = (s.type || "").toLowerCase();
    if (t === "mindmap") affected += 1 + (s.branches || []).reduce((a, b) => a + 1 + (b.children || []).length, 0);
    else if (t === "timeline-scene") affected += (s.points || []).length + 1;
    else affected += 1;
  });
  operations.forEach(o => {
    if (!o?.op) return;
    if (o.op === "group") affected += (o.ids || []).length;
    else if (o.op !== "remember" && o.op !== "forget") affected += 1;
  });
  (groups || []).forEach(g => { affected += (g.ids || []).length; });
  const deletes = operations.filter(o => o?.op === "delete" || o?.op === "ungroup").length;
  const converts = operations.filter(o => o?.op === "convert").length;
  return { affected, deletes, converts };
}

const changeTypesOf = ({ operations = [], objects = [], groups = [] }) => {
  const set = new Set();
  if (objects.length) set.add("create");
  if (groups.length) set.add("organize");
  operations.forEach(o => { if (o?.op && o.op !== "remember" && o.op !== "forget") set.add(o.op); });
  return [...set];
};
export { changeTypesOf };

// The core: compute the next objects array. Pure — safe to run inside a state updater.
export function computeNextObjects({ prevObjects, specs = [], groups = [], operations = [], center }) {
  let next = [...prevObjects];
  const changedIds = [], createdIds = [], deletedIds = [];
  const relationships = [], memoryOps = [];
  const undo = { modified: [], deleted: [], createdIds };

  const findById = (id) => next.find(o => o.id === id);
  const centerOf = (o) => ({ x: (o.x || 0) + Math.abs(o.w || 100) / 2, y: (o.y || 0) + Math.abs(o.h || 60) / 2 });

  // 1. Creations (reuses the existing spec → scene engine: mindmaps, grids, timelines)
  if (specs.length) {
    const created = buildObjectsFromSpecs(specs, center);
    created.forEach(o => { next.push(o); createdIds.push(o.id); });
  }

  // 2. Organize existing objects into sections/columns
  if (groups.length) {
    const updates = organizeExistingObjects(groups, next, center);
    const posMap = {};
    updates.forEach(u => { posMap[u.id] = u; });
    next = next.map(o => {
      if (!posMap[o.id]) return o;
      undo.modified.push({ ...o });
      changedIds.push(o.id);
      return { ...o, x: posMap[o.id].x, y: posMap[o.id].y };
    });
  }

  // 3. Targeted operations on existing objects
  for (const raw of operations) {
    const op = raw?.op;
    if (!op) continue;

    if (op === "remember" || op === "forget") {
      if (raw.content) memoryOps.push({ op, content: raw.content, scope: raw.scope === "global" ? "global" : "project" });
      continue;
    }

    if (op === "update" || op === "move") {
      const idx = next.findIndex(o => o.id === raw.id);
      if (idx === -1) continue;
      undo.modified.push({ ...next[idx] });
      const changes = { ...(raw.changes || {}) };
      delete changes.id;
      delete changes.type; // retype only via convert
      next[idx] = { ...next[idx], ...changes, updated_at: new Date().toISOString() };
      changedIds.push(raw.id);

    } else if (op === "delete") {
      const obj = findById(raw.id);
      if (!obj) continue;
      undo.deleted.push({ ...obj });
      next = next.filter(o => o.id !== raw.id);
      deletedIds.push(raw.id);

    } else if (op === "convert") {
      const idx = next.findIndex(o => o.id === raw.id);
      if (idx === -1) continue;
      const o = next[idx];
      undo.modified.push({ ...o });
      const changes = { ...(raw.changes || {}) };
      const newType = changes.type || o.type;
      const defaults = CONVERT_DEFAULTS[newType] ? CONVERT_DEFAULTS[newType](o) : {};
      next[idx] = { ...defaults, ...changes, id: o.id, x: o.x, y: o.y, type: newType };
      changedIds.push(o.id);
      relationships.push({ source_object_id: o.id, target_object_id: o.id, relationship_type: `converted_from_${o.type}` });

    } else if (op === "connect") {
      const a = findById(raw.fromId), b = findById(raw.toId);
      if (!a || !b || a.x == null || b.x == null) continue;
      const ca = centerOf(a), cb = centerOf(b);
      const conn = {
        id: newId(), type: "shape", shapeType: raw.style === "arrow" ? "arrow" : "line",
        x: ca.x, y: ca.y, w: cb.x - ca.x, h: cb.y - ca.y,
        strokeColor: "#94a3b8", fillColor: "none", strokeWidth: 2,
      };
      next = [conn, ...next];
      createdIds.push(conn.id);
      relationships.push({ source_object_id: raw.fromId, target_object_id: raw.toId, relationship_type: raw.label || "related" });

    } else if (op === "group") {
      const children = (raw.ids || []).map(findById).filter(o => o && o.x != null && o.type !== "group");
      if (children.length < 2) continue;
      const pad = 14;
      const bx = Math.min(...children.map(o => o.x)) - pad;
      const by = Math.min(...children.map(o => o.y)) - pad;
      const bw = Math.max(...children.map(o => o.x + (o.w || 100))) + pad - bx;
      const bh = Math.max(...children.map(o => o.y + (o.h || 100))) + pad - by;
      const grp = { id: "group_" + newId(), type: "group", childIds: children.map(o => o.id), x: bx, y: by, w: bw, h: bh, label: raw.label || "" };
      next.push(grp);
      createdIds.push(grp.id);

    } else if (op === "ungroup") {
      const grp = next.find(o => o.id === raw.id && o.type === "group");
      if (!grp) continue;
      undo.deleted.push({ ...grp });
      next = next.filter(o => o.id !== raw.id);
      deletedIds.push(raw.id);
    } else if (op === "layer") {
      const idx = next.findIndex(o => o.id === raw.id);
      if (idx === -1) continue;
      const levels = next.map((object, index) => Number(object.zIndex) || index * 10);
      const direction = raw.changes?.direction || raw.direction || "front";
      const current = Number(next[idx].zIndex) || idx * 10;
      const zIndex = direction === "back" ? Math.min(...levels) - 10 : direction === "backward" ? current - 11 : direction === "forward" ? current + 11 : Math.max(...levels) + 10;
      undo.modified.push({ ...next[idx] });
      next[idx] = { ...next[idx], zIndex };
      changedIds.push(raw.id);
    }
  }

  return { next, changedIds, createdIds, deletedIds, relationships, memoryOps, undo };
}
