import React, { useState, useMemo } from "react";
import { X, BarChart2, Check } from "lucide-react";
import GraphRenderer from "./GraphRenderer";
import GraphDataTab from "./GraphDataTab";
import { GRAPH_TYPES, GRAPH_CATEGORIES, PALETTES, defaultSpec, applyPalette, typeCompatible } from "./graphSpec";

const TABS = ["Data", "Graph type", "Design"];

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between text-xs text-gray-600 cursor-pointer py-1">
      {label}
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="accent-purple-600 w-3.5 h-3.5" />
    </label>
  );
}

// Large professional Graph Builder: data → type → design, with a persistent live preview
export default function GraphBuilder({ objects, initial, onSave, onClose }) {
  const [spec, setSpec] = useState(() => {
    if (initial?.graphSpec) return JSON.parse(JSON.stringify(initial.graphSpec));
    const d = defaultSpec();
    // Adopt legacy graph object data if present
    if (initial?.data && initial?.series) {
      d.data = initial.data.map(r => ({ label: r.label ?? r.name, ...r }));
      d.series = initial.series;
      d.type = initial.chartType || "bar";
    }
    return d;
  });
  const [title, setTitle] = useState(initial?.title || "New chart");
  const [tab, setTab] = useState("Data");

  const patch = (p) => setSpec(s => ({ ...s, ...p, options: p.options ? { ...s.options, ...p.options } : s.options }));
  const o = spec.options || {};

  const validTypes = useMemo(() => GRAPH_TYPES.filter(t => typeCompatible(t, spec.series.length)), [spec.series.length]);
  const currentType = GRAPH_TYPES.find(t => t.id === spec.type);

  return (
    <div className="fixed inset-0 z-[85] bg-black/40 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-[980px] max-w-[96vw] h-[640px] max-h-[92vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden" style={{ animation: "popIn 0.2s cubic-bezier(0.34,1.56,0.64,1)" }}>
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-100 flex-shrink-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            <BarChart2 className="w-4 h-4 text-white" />
          </div>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Chart title"
            className="flex-1 text-sm font-bold text-gray-800 outline-none bg-transparent min-w-0" />
          <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${tab === t ? "bg-white text-purple-700 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
                {t}
              </button>
            ))}
          </div>
          <button onClick={() => onSave(spec, title)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold hover:shadow-md transition-all"
            style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            <Check className="w-3.5 h-3.5" /> {initial ? "Save chart" : "Add to canvas"}
          </button>
          <button onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Settings pane */}
          <div className="w-[430px] flex-shrink-0 border-r border-gray-100 p-4 overflow-y-auto">
            {tab === "Data" && <GraphDataTab spec={spec} objects={objects} onChange={patch} />}

            {tab === "Graph type" && (
              <div className="space-y-4">
                {GRAPH_CATEGORIES.map(cat => (
                  <div key={cat}>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">{cat}</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {GRAPH_TYPES.filter(t => t.cat === cat).map(t => {
                        const ok = validTypes.includes(t);
                        return (
                          <button key={t.id} onClick={() => ok && patch({ type: t.id })} disabled={!ok}
                            title={!ok ? `Needs at least ${t.minSeries} series — add more in the Data tab` : t.note || ""}
                            className={`px-2 py-2 rounded-xl border text-[11px] font-semibold text-left transition-all disabled:opacity-35 ${
                              spec.type === t.id ? "border-purple-400 bg-purple-50 text-purple-700" : "border-gray-100 text-gray-600 hover:border-gray-200 hover:bg-gray-50"
                            }`}>
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {currentType?.note && <p className="text-[10px] text-gray-400 italic">{currentType.note}</p>}
              </div>
            )}

            {tab === "Design" && (
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Color palette</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {Object.entries(PALETTES).map(([id, p]) => (
                      <button key={id} onClick={() => patch({ options: { palette: id }, series: applyPalette(spec.series, id) })}
                        className={`p-2 rounded-xl border text-left transition-all ${o.palette === id ? "border-purple-400 bg-purple-50" : "border-gray-100 hover:border-gray-200"}`}>
                        <div className="flex gap-0.5 mb-1">
                          {p.colors.slice(0, 6).map(c => <span key={c} className="w-4 h-4 rounded" style={{ background: c }} />)}
                        </div>
                        <p className="text-[10px] font-semibold text-gray-600">{p.name}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Elements</p>
                  <Toggle label="Grid lines" checked={o.showGrid !== false} onChange={v => patch({ options: { showGrid: v } })} />
                  <Toggle label="Legend" checked={o.showLegend !== false} onChange={v => patch({ options: { showLegend: v } })} />
                  {o.showLegend !== false && (
                    <div className="flex gap-1.5 mb-1">
                      {["bottom", "top"].map(pos => (
                        <button key={pos} onClick={() => patch({ options: { legendPos: pos } })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border capitalize ${((o.legendPos || "bottom") === pos) ? "border-purple-400 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-500"}`}>
                          {pos}
                        </button>
                      ))}
                    </div>
                  )}
                  <Toggle label="Data labels" checked={!!o.showLabels} onChange={v => patch({ options: { showLabels: v } })} />
                  <Toggle label="Animations" checked={o.animated !== false} onChange={v => patch({ options: { animated: v } })} />
                </div>

                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Number format</p>
                  <div className="flex gap-1.5">
                    {[{ id: "plain", l: "1,234" }, { id: "percent", l: "12%" }, { id: "currency", l: "$1,234" }].map(f => (
                      <button key={f.id} onClick={() => patch({ options: { numberFormat: { ...o.numberFormat, style: f.id } } })}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border ${(o.numberFormat?.style || "plain") === f.id ? "border-purple-400 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-500"}`}>
                        {f.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Subtitle</p>
                  <input value={o.subtitle || ""} onChange={e => patch({ options: { subtitle: e.target.value } })}
                    placeholder="Optional subtitle shown under the title"
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-purple-200" />
                </div>
              </div>
            )}
          </div>

          {/* Live preview */}
          <div className="flex-1 min-w-0 bg-gray-50/60 p-5 flex flex-col">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Live preview</p>
            <div className="flex-1 min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col">
              <p className="text-sm font-bold text-gray-800">{title}</p>
              {o.subtitle && <p className="text-[11px] text-gray-400">{o.subtitle}</p>}
              <div className="flex-1 min-h-0 mt-2">
                <GraphRenderer type={spec.type} data={spec.data} series={spec.series} options={o} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}