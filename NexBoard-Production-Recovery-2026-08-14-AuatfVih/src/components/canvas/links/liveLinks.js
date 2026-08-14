// ─── Live-linked objects: connection types + sync engine ─────────────────────
// A live link is an ObjectRelationship record with relationship_type "live_link"
// and metadata { kind, refresh: "auto" | "manual" }. The sync engine computes
// target-object updates from the source object; updates are only produced when
// values actually differ, which prevents infinite update loops.

export const KIND_LABELS = {
  sheet_to_graph: "Spreadsheet data → Chart",
  poll_to_graph: "Poll results → Chart",
  checklist_to_task: "Checklist progress → Task completion",
  task_to_task: "Task status → Task status",
  task_to_timeline: "Task → Timeline milestone",
};

const PALETTE = ["#7c3aed", "#3b82f6", "#22c55e", "#f97316", "#ec4899", "#06b6d4"];

// Build chart data + series from a spreadsheet's rows (first row = headers)
export function sheetToGraphData(sheet) {
  const rows = sheet.rows || [];
  if (rows.length < 2) return null;
  const headers = (rows[0] || []).map(h => String(h ?? "").trim());
  const numericCols = [];
  for (let c = 1; c < headers.length; c++) {
    if (!headers[c]) continue;
    const hasNum = rows.slice(1).some(r => r?.[c] !== "" && r?.[c] != null && !isNaN(parseFloat(r[c])));
    if (hasNum) numericCols.push(c);
  }
  if (!numericCols.length) return null;
  const data = rows.slice(1)
    .filter(r => String(r?.[0] ?? "").trim() !== "")
    .map(r => {
      const d = { name: String(r[0]) };
      numericCols.forEach(c => { d[headers[c]] = parseFloat(r[c]) || 0; });
      return d;
    });
  if (!data.length) return null;
  const series = numericCols.map((c, i) => ({ key: headers[c], name: headers[c], color: PALETTE[i % PALETTE.length] }));
  return { data, series };
}

// Which live-link kinds are possible between two objects (both directions)
export function inferLinkKinds(a, b) {
  if (!a || !b) return [];
  const kinds = [];
  const pair = (x, y, kind) => kinds.push({ kind, sourceId: x.id, targetId: y.id });
  const test = (x, y) => {
    if (x.type === "sheet" && y.type === "graph") pair(x, y, "sheet_to_graph");
    if (x.type === "widget" && x.widgetType === "poll" && y.type === "graph") pair(x, y, "poll_to_graph");
    if (x.type === "checklist" && y.type === "task") pair(x, y, "checklist_to_task");
    if (x.type === "task" && y.type === "timeline") pair(x, y, "task_to_timeline");
  };
  test(a, b);
  test(b, a);
  if (a.type === "task" && b.type === "task") { pair(a, b, "task_to_task"); pair(b, a, "task_to_task"); }
  return kinds;
}

// Compute the changes the target needs to stay in sync (null = already in sync)
export function computeSyncChanges(kind, source, target) {
  try {
    if (kind === "sheet_to_graph") {
      const g = sheetToGraphData(source);
      if (!g) return null;
      const sameData = JSON.stringify(target.data || []) === JSON.stringify(g.data);
      const sameSeries = JSON.stringify((target.series || []).map(s => s.key)) === JSON.stringify(g.series.map(s => s.key));
      return (sameData && sameSeries) ? null : g;
    }
    if (kind === "poll_to_graph") {
      const data = (source.options || []).map(o => ({ name: o.text || "", votes: o.votes || 0 }));
      if (JSON.stringify(target.data || []) === JSON.stringify(data)) return null;
      return { data, series: [{ key: "votes", name: "Votes", color: "#7c3aed" }] };
    }
    if (kind === "checklist_to_task") {
      const items = source.items || [];
      const pct = items.length ? Math.round((items.filter(i => i.done).length / items.length) * 100) : 0;
      const changes = {};
      if ((target.completion || 0) !== pct) changes.completion = pct;
      if (pct === 100 && target.status !== "complete") { changes.status = "complete"; changes.completed = true; }
      return Object.keys(changes).length ? changes : null;
    }
    if (kind === "task_to_task") {
      const changes = {};
      ["status", "priority", "due_date", "completion"].forEach(f => {
        if ((source[f] ?? "") !== (target[f] ?? "")) changes[f] = source[f];
      });
      if (changes.status != null) changes.completed = changes.status === "complete";
      return Object.keys(changes).length ? changes : null;
    }
    if (kind === "task_to_timeline") {
      const ms = target.milestones || [];
      const idx = ms.findIndex(m => (m.title || "").toLowerCase() === (source.title || "").toLowerCase());
      if (idx === -1) return null;
      const wanted = {
        ...ms[idx],
        ...(source.due_date ? { date: source.due_date } : {}),
        ...(source.status === "complete" ? { status: "done" } : {}),
      };
      if (JSON.stringify(wanted) === JSON.stringify(ms[idx])) return null;
      return { milestones: ms.map((m, i) => (i === idx ? wanted : m)) };
    }
  } catch {
    return null;
  }
  return null;
}

export function parseLinkMeta(link) {
  try { return JSON.parse(link?.metadata || "{}"); } catch { return {}; }
}

// All pending updates for auto-refresh links
export function computeAllSync(objects, links) {
  const byId = {};
  objects.forEach(o => { byId[o.id] = o; });
  const updates = [];
  for (const link of links || []) {
    if (link.relationship_type !== "live_link") continue;
    const meta = parseLinkMeta(link);
    if (meta.refresh !== "auto") continue;
    const source = byId[link.source_object_id];
    const target = byId[link.target_object_id];
    if (!source || !target) continue;
    const changes = computeSyncChanges(meta.kind, source, target);
    if (changes) updates.push({ id: target.id, changes });
  }
  return updates;
}