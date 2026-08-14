// ─── Graph system: type registry, palettes, formatting, live data sources ───
import { sheetToGraphData } from "../links/liveLinks";

export const PALETTES = {
  vivid: { name: "Vivid", colors: ["#7c3aed", "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899", "#f97316", "#8b5cf6", "#14b8a6"] },
  business: { name: "Business", colors: ["#1e3a5f", "#c8a24a", "#4a7ba6", "#7d9471", "#a65d57", "#5c6b7a", "#8e7cc3", "#b08968"] },
  calm: { name: "Calm", colors: ["#94a3b8", "#a5b4fc", "#86efac", "#fcd34d", "#fca5a5", "#7dd3fc", "#f9a8d4", "#d6bcfa"] },
  colorblind: { name: "Accessible", colors: ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#56B4E9", "#D55E00", "#F0E442", "#999999"] },
  mono: { name: "Monochrome", colors: ["#312e81", "#4338ca", "#6366f1", "#818cf8", "#a5b4fc", "#c7d2fe", "#e0e7ff", "#94a3b8"] },
  dark: { name: "Presentation", colors: ["#a78bfa", "#60a5fa", "#4ade80", "#fbbf24", "#f87171", "#22d3ee", "#f472b6", "#fb923c"] },
};

export const GRAPH_TYPES = [
  // Comparison
  { id: "bar", label: "Bar chart", cat: "Comparison" },
  { id: "hbar", label: "Horizontal bar", cat: "Comparison" },
  { id: "stackedBar", label: "Stacked bar", cat: "Comparison", minSeries: 2 },
  { id: "stackedBar100", label: "100% stacked bar", cat: "Comparison", minSeries: 2 },
  { id: "lollipop", label: "Lollipop chart", cat: "Comparison" },
  { id: "combo", label: "Bar + line combo", cat: "Comparison", minSeries: 2 },
  // Trend
  { id: "line", label: "Line chart", cat: "Trend" },
  { id: "spline", label: "Smoothed line", cat: "Trend" },
  { id: "step", label: "Step chart", cat: "Trend" },
  { id: "area", label: "Area chart", cat: "Trend" },
  { id: "stackedArea", label: "Stacked area", cat: "Trend", minSeries: 2 },
  { id: "area100", label: "100% stacked area", cat: "Trend", minSeries: 2 },
  // Proportion
  { id: "pie", label: "Pie chart", cat: "Proportion" },
  { id: "doughnut", label: "Doughnut chart", cat: "Proportion" },
  { id: "semiDoughnut", label: "Semi doughnut", cat: "Proportion" },
  { id: "funnel", label: "Funnel chart", cat: "Proportion" },
  { id: "waterfall", label: "Waterfall chart", cat: "Proportion" },
  // Relationship
  { id: "scatter", label: "Scatter plot", cat: "Relationship", minSeries: 2, note: "First series = X, second = Y" },
  { id: "bubble", label: "Bubble chart", cat: "Relationship", minSeries: 3, note: "Series: X, Y, bubble size" },
  { id: "radar", label: "Radar chart", cat: "Relationship" },
  { id: "polarArea", label: "Polar area", cat: "Relationship" },
  // Progress & metrics
  { id: "kpi", label: "KPI card", cat: "Progress" },
  { id: "progressBar", label: "Progress bars", cat: "Progress" },
  { id: "radialProgress", label: "Radial progress", cat: "Progress", note: "Uses the first row's first value as a percentage" },
  { id: "gauge", label: "Gauge", cat: "Progress", note: "Uses the first row's first value as a percentage" },
];

export const GRAPH_CATEGORIES = ["Comparison", "Trend", "Proportion", "Relationship", "Progress"];

export function typeCompatible(t, seriesCount) {
  return seriesCount >= (t.minSeries || 1);
}

export function formatNumber(v, fmt = {}) {
  if (v == null || isNaN(Number(v))) return v;
  const n = Number(v);
  const decimals = fmt.decimals ?? (Math.abs(n) < 10 && n % 1 !== 0 ? 1 : 0);
  let s = n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  if (fmt.style === "percent") s += "%";
  if (fmt.style === "currency") s = "$" + s;
  return (fmt.prefix || "") + s + (fmt.suffix || "");
}

export function defaultSpec() {
  return {
    type: "bar",
    data: [
      { label: "Jan", s0: 42 }, { label: "Feb", s0: 58 }, { label: "Mar", s0: 35 },
      { label: "Apr", s0: 71 }, { label: "May", s0: 63 }, { label: "Jun", s0: 82 },
    ],
    series: [{ key: "s0", name: "Value", color: PALETTES.vivid.colors[0] }],
    options: {
      showGrid: true, showLegend: true, legendPos: "bottom", showLabels: false,
      animated: true, palette: "vivid", numberFormat: { style: "plain" },
      subtitle: "",
    },
    source: { kind: "manual" },
  };
}

export function applyPalette(series, paletteId) {
  const colors = (PALETTES[paletteId] || PALETTES.vivid).colors;
  return series.map((s, i) => ({ ...s, color: colors[i % colors.length] }));
}

// ── Live data sources: compute {data, series} from real canvas objects ───────
export function computeSourceData(source, objects, paletteId = "vivid") {
  if (!source || source.kind === "manual") return null;
  const colors = (PALETTES[paletteId] || PALETTES.vivid).colors;
  const obj = source.objectId ? (objects || []).find(o => o.id === source.objectId) : null;
  try {
    if (source.kind === "sheet") {
      if (!obj || obj.type !== "sheet") return null;
      const g = sheetToGraphData(obj);
      if (!g) return null;
      return { data: g.data.map(d => ({ label: d.name, ...d })), series: g.series.map((s, i) => ({ ...s, color: colors[i % colors.length] })) };
    }
    if (source.kind === "poll") {
      if (!obj || obj.type !== "widget" || obj.widgetType !== "poll") return null;
      return {
        data: (obj.options || []).map(op => ({ label: op.text || "", s0: op.votes || 0 })),
        series: [{ key: "s0", name: "Votes", color: colors[0] }],
      };
    }
    if (source.kind === "tasks") {
      const tasks = (objects || []).filter(o => o.type === "task");
      if (!tasks.length) return null;
      const groupBy = source.groupBy || "status";
      const labelOf = (t) => {
        if (groupBy === "status") return (t.status || "not_started").replace(/_/g, " ");
        if (groupBy === "priority") return t.priority || "normal";
        if (groupBy === "assignee") return t.assignee || "Unassigned";
        return "Tasks";
      };
      const groups = {};
      tasks.forEach(t => { const l = labelOf(t); groups[l] = (groups[l] || 0) + 1; });
      return {
        data: Object.entries(groups).map(([label, count]) => ({ label, s0: count })),
        series: [{ key: "s0", name: "Tasks", color: colors[0] }],
      };
    }
    if (source.kind === "checklist") {
      if (!obj || obj.type !== "checklist") return null;
      const items = obj.items || [];
      const done = items.filter(i => i.done).length;
      return {
        data: [{ label: "Done", s0: done }, { label: "Remaining", s0: items.length - done }],
        series: [{ key: "s0", name: obj.title || "Checklist", color: colors[0] }],
      };
    }
    if (source.kind === "timeline") {
      if (!obj || obj.type !== "timeline") return null;
      const ms = obj.milestones || [];
      const byMonth = {};
      ms.forEach(m => {
        const d = m.date ? new Date(m.date) : null;
        const label = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { month: "short", year: "2-digit" }) : "No date";
        byMonth[label] = (byMonth[label] || 0) + 1;
      });
      return {
        data: Object.entries(byMonth).map(([label, count]) => ({ label, s0: count })),
        series: [{ key: "s0", name: "Milestones", color: colors[0] }],
      };
    }
  } catch {
    return null;
  }
  return null;
}

// Resolve a spec's live data (auto refresh) or fall back to stored data
export function resolveSpecData(spec, objects) {
  if (spec?.source?.refresh === "auto") {
    const live = computeSourceData(spec.source, objects, spec.options?.palette);
    if (live) return live;
  }
  return { data: spec?.data || [], series: spec?.series || [] };
}

// Parse pasted CSV / TSV into {data, series}
export function parseCSV(text, paletteId = "vivid") {
  const colors = (PALETTES[paletteId] || PALETTES.vivid).colors;
  const sep = text.includes("\t") ? "\t" : ",";
  const rows = text.trim().split(/\r?\n/).map(r => r.split(sep).map(c => c.trim()));
  if (rows.length < 2) return null;
  const headers = rows[0];
  const series = headers.slice(1).map((h, i) => ({ key: "s" + i, name: h || `Series ${i + 1}`, color: colors[i % colors.length] }));
  const data = rows.slice(1).filter(r => r[0] !== "").map(r => {
    const d = { label: r[0] };
    series.forEach((s, i) => { d[s.key] = parseFloat(r[i + 1]) || 0; });
    return d;
  });
  return data.length && series.length ? { data, series } : null;
}
