import React, { useCallback } from "react";
import { X, BarChart2, Settings2, RefreshCw, Zap } from "lucide-react";
import GraphRenderer from "./graphs/GraphRenderer";
import { resolveSpecData, computeSourceData } from "./graphs/graphSpec";

const SOURCE_LABELS = { sheet: "Spreadsheet", poll: "Poll", tasks: "Tasks", checklist: "Checklist", timeline: "Timeline" };

// Canvas graph object. New graphs carry a full `graphSpec`; legacy graphs
// (chartType/data/series) render through the same engine.
export default function GraphObject({ object, allObjects, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd, onOpenGraphBuilder }) {
  const spec = object.graphSpec || {
    type: object.chartType || "bar",
    data: (object.data || []).map(r => ({ label: r.label ?? r.name, ...r })),
    series: object.series || [],
    options: {
      showGrid: object.showGrid !== false,
      showLegend: object.showLegend !== false,
      animated: object.animated !== false,
    },
    source: { kind: "manual" },
  };
  const { data, series } = resolveSpecData(spec, allObjects || []);
  const o = spec.options || {};
  const connected = spec.source && spec.source.kind !== "manual";
  const title = object.title || "Chart";
  const w = object.w || 440;
  const h = object.h || 340;

  const handleDrag = useCallback((e) => {
    if (locked) return;
    e.stopPropagation(); e.preventDefault(); onSelect(); onDragStart?.();
    let lx = e.clientX, ly = e.clientY, cx = object.x, cy = object.y;
    const mv = e2 => { cx += (e2.clientX - lx) / zoom; cy += (e2.clientY - ly) / zoom; lx = e2.clientX; ly = e2.clientY; onUpdate({ x: cx, y: cy }); };
    const up = () => { onDragEnd?.(); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }, [locked, zoom, object.x, object.y, onUpdate, onSelect, onDragStart, onDragEnd]);

  const refreshNow = (e) => {
    e.stopPropagation();
    const live = computeSourceData(spec.source, allObjects || [], o.palette);
    if (live) onUpdate({ graphSpec: { ...spec, data: live.data, series: live.series }, __immediate: true });
  };

  return (
    <div data-canvas-obj="true"
      style={{
        position: "absolute", left: object.x, top: object.y, width: w, height: h,
        outline: selected ? "2px solid #7c3aed" : hovered ? "1.5px solid #a78bfa" : "none",
        outlineOffset: 2, borderRadius: 14,
        boxShadow: selected ? "0 0 0 4px #7c3aed18, 0 12px 40px rgba(0,0,0,0.15)" : "0 4px 20px rgba(0,0,0,0.08)",
        background: "#fff", overflow: "hidden", zIndex: selected ? 10 : 2, display: "flex", flexDirection: "column",
        transition: "box-shadow 0.15s",
      }}
      onClick={e => { e.stopPropagation(); onSelect(); }}
      onDoubleClick={e => { e.stopPropagation(); if (!locked) onOpenGraphBuilder?.(object.id); }}
    >
      {/* Header */}
      <div onPointerDown={handleDrag} className="flex items-center gap-2 px-3 py-2 flex-shrink-0 border-b border-gray-100 touch-none" style={{ cursor: locked ? "default" : "grab" }}>
        <BarChart2 className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <input value={title} onChange={e => onUpdate({ title: e.target.value })} onMouseDown={e => e.stopPropagation()}
            disabled={locked}
            className="w-full text-sm font-bold text-gray-800 outline-none min-w-0 bg-transparent" />
          {o.subtitle && <p className="text-[10px] text-gray-400 truncate -mt-0.5">{o.subtitle}</p>}
        </div>
        {connected && (
          <span className="flex items-center gap-1 text-[9px] font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded-full flex-shrink-0"
            title={spec.source.refresh === "auto" ? "Updates automatically from the source" : "Connected — refresh manually"}>
            <Zap className="w-2.5 h-2.5" /> {SOURCE_LABELS[spec.source.kind] || "Live"}
          </span>
        )}
        {connected && spec.source.refresh !== "auto" && !locked && (
          <button onMouseDown={e => e.stopPropagation()} onClick={refreshNow} title="Refresh data"
            className="p-1 rounded-lg hover:bg-indigo-50 text-gray-300 hover:text-indigo-500 transition-colors flex-shrink-0">
            <RefreshCw className="w-3 h-3" />
          </button>
        )}
        {!locked && (
          <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onOpenGraphBuilder?.(object.id); }}
            title="Open Graph Builder"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-purple-600 hover:bg-purple-50 transition-colors flex-shrink-0">
            <Settings2 className="w-3 h-3" /> Edit
          </button>
        )}
        {!locked && (
          <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onDelete(); }}
            className="p-1 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-400 transition-colors flex-shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Chart */}
      <div className="flex-1 overflow-hidden p-3">
        {data.length && series.length ? (
          <GraphRenderer type={spec.type} data={data} series={series} options={o} />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-gray-300">
            <BarChart2 className="w-8 h-8" />
            <p className="text-xs">No data yet</p>
            {!locked && (
              <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onOpenGraphBuilder?.(object.id); }}
                className="px-3 py-1.5 rounded-xl text-white text-[11px] font-bold" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Set up chart
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
