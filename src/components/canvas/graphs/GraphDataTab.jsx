import React, { useState } from "react";
import { Plus, Trash2, X, RefreshCw, Zap } from "lucide-react";
import { computeSourceData, parseCSV, PALETTES } from "./graphSpec";

const SOURCES = [
  { id: "manual", label: "Manual data" },
  { id: "sheet", label: "Spreadsheet", objType: "sheet" },
  { id: "poll", label: "Poll results", objType: "poll" },
  { id: "tasks", label: "Tasks" },
  { id: "checklist", label: "Checklist", objType: "checklist" },
  { id: "timeline", label: "Timeline", objType: "timeline" },
  { id: "csv", label: "Paste CSV" },
];

const objName = (o) => o.title || o.question || o.text?.slice(0, 30) || o.type;

export default function GraphDataTab({ spec, objects, onChange }) {
  const [csvText, setCsvText] = useState("");
  const [csvError, setCsvError] = useState(false);
  const { data, series, source = { kind: "manual" } } = spec;
  const colors = (PALETTES[spec.options?.palette] || PALETTES.vivid).colors;

  const candidates = (objType) => (objects || []).filter(o =>
    objType === "poll" ? (o.type === "widget" && o.widgetType === "poll") : o.type === objType);

  const setSource = (patch) => {
    const next = { ...source, ...patch };
    const live = computeSourceData(next, objects, spec.options?.palette);
    onChange({ source: next, ...(live ? { data: live.data, series: live.series } : {}) });
  };

  const pickKind = (kind) => {
    if (kind === "manual" || kind === "csv") {
      if (kind === "manual") onChange({ source: { kind: "manual" } });
      setCsvMode(kind === "csv");
      return;
    }
    setCsvMode(false);
    const objType = SOURCES.find(s => s.id === kind)?.objType;
    const first = objType ? candidates(objType)[0] : null;
    setSource({ kind, objectId: first?.id || null, refresh: "auto", groupBy: kind === "tasks" ? "status" : undefined });
  };
  const [csvMode, setCsvMode] = useState(false);
  const activeKind = csvMode ? "csv" : (source.kind || "manual");

  // ── Manual grid helpers ──
  const setCell = (ri, key, val) => onChange({ data: data.map((r, i) => i === ri ? { ...r, [key]: key === "label" ? val : (parseFloat(val) || 0) } : r) });
  const addRow = () => {
    const row = { label: `Row ${data.length + 1}` };
    series.forEach(s => { row[s.key] = 0; });
    onChange({ data: [...data, row] });
  };
  const addSeries = () => {
    const key = "s" + series.length + "_" + Date.now().toString(36).slice(-3);
    onChange({
      series: [...series, { key, name: `Series ${series.length + 1}`, color: colors[series.length % colors.length] }],
      data: data.map(r => ({ ...r, [key]: 0 })),
    });
  };

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Source picker */}
      <div>
        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Data source</p>
        <div className="flex flex-wrap gap-1.5">
          {SOURCES.map(s => {
            const disabled = s.objType && candidates(s.objType).length === 0;
            return (
              <button key={s.id} disabled={disabled} onClick={() => pickKind(s.id)}
                title={disabled ? `No ${s.label.toLowerCase()} on this canvas yet` : ""}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all disabled:opacity-35 ${
                  activeKind === s.id ? "border-purple-400 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-500 hover:border-gray-300"
                }`}>
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Connected-source options */}
      {source.kind !== "manual" && !csvMode && (
        <div className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100 space-y-2">
          {SOURCES.find(s => s.id === source.kind)?.objType && (
            <select value={source.objectId || ""} onChange={e => setSource({ objectId: e.target.value })}
              className="w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none">
              {candidates(SOURCES.find(s => s.id === source.kind).objType).map(o => (
                <option key={o.id} value={o.id}>{objName(o)}</option>
              ))}
            </select>
          )}
          {source.kind === "tasks" && (
            <div className="flex gap-1.5">
              {["status", "priority", "assignee"].map(g => (
                <button key={g} onClick={() => setSource({ groupBy: g })}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border capitalize ${source.groupBy === g ? "border-purple-400 bg-white text-purple-700" : "border-transparent text-gray-500"}`}>
                  By {g}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-[11px] text-gray-600 cursor-pointer">
              <input type="checkbox" checked={source.refresh === "auto"} onChange={e => setSource({ refresh: e.target.checked ? "auto" : "manual" })} className="accent-purple-600" />
              <Zap className="w-3 h-3 text-amber-500" /> Update automatically when the source changes
            </label>
            <button onClick={() => setSource({})} className="flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:text-indigo-800">
              <RefreshCw className="w-3 h-3" /> Refresh now
            </button>
          </div>
        </div>
      )}

      {/* CSV paste */}
      {csvMode && (
        <div className="space-y-1.5">
          <textarea value={csvText} onChange={e => { setCsvText(e.target.value); setCsvError(false); }}
            placeholder={"Paste CSV or values copied from a spreadsheet…\nMonth,Revenue,Costs\nJan,120,80\nFeb,150,95"}
            rows={5} className="w-full text-xs font-mono border border-gray-200 rounded-xl px-2.5 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-purple-200" />
          {csvError && <p className="text-[10px] text-red-500">Couldn't read that — use a header row plus at least one data row.</p>}
          <button onClick={() => {
            const parsed = parseCSV(csvText, spec.options?.palette);
            if (parsed) { onChange({ data: parsed.data, series: parsed.series, source: { kind: "manual" } }); setCsvMode(false); }
            else setCsvError(true);
          }} className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-[11px] font-semibold hover:bg-purple-700">
            Import data
          </button>
        </div>
      )}

      {/* Data grid (editable for manual; read-only preview for connected) */}
      {!csvMode && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          {source.kind === "manual" && (
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5 flex-wrap">
                {series.map((s, si) => (
                  <span key={s.key} className="flex items-center gap-1 bg-gray-50 border border-gray-100 rounded-lg px-1.5 py-0.5">
                    <input type="color" value={s.color} onChange={e => onChange({ series: series.map((x, i) => i === si ? { ...x, color: e.target.value } : x) })} className="w-4 h-4 rounded cursor-pointer border-0 p-0" />
                    <input value={s.name} onChange={e => onChange({ series: series.map((x, i) => i === si ? { ...x, name: e.target.value } : x) })} className="text-[10px] font-semibold text-gray-700 outline-none bg-transparent w-16" />
                    {series.length > 1 && (
                      <button onClick={() => onChange({ series: series.filter((_, i) => i !== si), data: data.map(r => { const n = { ...r }; delete n[s.key]; return n; }) })} className="text-gray-300 hover:text-red-400"><Trash2 className="w-2.5 h-2.5" /></button>
                    )}
                  </span>
                ))}
              </div>
              <button onClick={addSeries} className="flex items-center gap-1 text-[10px] font-semibold text-purple-600 hover:text-purple-800 flex-shrink-0"><Plus className="w-3 h-3" /> Series</button>
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-auto border border-gray-100 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-gray-50 z-10">
                <tr>
                  <th className="text-left py-1.5 px-2 font-semibold text-gray-500 border-b border-gray-100">Label</th>
                  {series.map(s => <th key={s.key} className="text-left py-1.5 px-2 font-semibold border-b border-gray-100" style={{ color: s.color }}>{s.name}</th>)}
                  {source.kind === "manual" && <th className="w-6 border-b border-gray-100" />}
                </tr>
              </thead>
              <tbody>
                {data.map((row, ri) => (
                  <tr key={ri} className="hover:bg-gray-50 group">
                    <td className="py-1 px-2 border-b border-gray-50">
                      {source.kind === "manual"
                        ? <input value={row.label ?? ""} onChange={e => setCell(ri, "label", e.target.value)} className="w-full outline-none bg-transparent text-gray-700 font-medium" />
                        : <span className="text-gray-700 font-medium">{row.label}</span>}
                    </td>
                    {series.map(s => (
                      <td key={s.key} className="py-1 px-2 border-b border-gray-50">
                        {source.kind === "manual"
                          ? <input type="number" value={row[s.key] ?? 0} onChange={e => setCell(ri, s.key, e.target.value)} className="w-full outline-none bg-transparent text-gray-700" />
                          : <span className="text-gray-600">{row[s.key]}</span>}
                      </td>
                    ))}
                    {source.kind === "manual" && (
                      <td className="py-1 px-1 border-b border-gray-50">
                        <button onClick={() => onChange({ data: data.filter((_, i) => i !== ri) })} className="opacity-0 group-hover:opacity-100 text-red-400"><X className="w-3 h-3" /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {source.kind === "manual" && (
              <button onClick={addRow} className="w-full py-1.5 text-[10px] text-purple-600 hover:bg-purple-50 flex items-center justify-center gap-1"><Plus className="w-3 h-3" /> Add row</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}