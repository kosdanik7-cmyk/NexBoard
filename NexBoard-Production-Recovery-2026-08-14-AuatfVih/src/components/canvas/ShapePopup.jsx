/**
 * ShapePopup — compact grid picker for all shapes with stroke/fill controls.
 */
import React, { useState } from "react";
import { SHAPE_TOOLS, SHAPE_ICONS } from "./ShapeRenderer.jsx";

const COLORS = [
  "#000000","#1e3a5f","#7c3aed","#ef4444","#f97316",
  "#eab308","#22c55e","#06b6d4","#ec4899","#6b7280",
  "#ffffff","#e5e7eb","#1d4ed8","#dc2626","#16a34a",
];

// No-fill indicator
function NoFillIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4">
      <rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="#d1d5db" strokeWidth="1.2"/>
      <line x1="2" y1="14" x2="14" y2="2" stroke="#ef4444" strokeWidth="1.2"/>
    </svg>
  );
}

export default function ShapePopup({ activeTool, onSelectShape, strokeColor, onStrokeColorChange, strokeWidth, onStrokeWidthChange, fillColor, onFillColorChange, onClose }) {
  const [tab, setTab] = useState("stroke"); // "stroke" | "fill"

  return (
    <div
      className="absolute left-[56px] bg-white rounded-2xl border border-gray-200 shadow-2xl z-50"
      style={{
        top: "50%", transform: "translateY(-50%)",
        width: 256,
        animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)",
      }}
      onPointerDown={e => e.stopPropagation()}
    >
      <style>{`@keyframes popIn{from{opacity:0;transform:scale(0.92) translateY(-50%)}to{opacity:1;transform:scale(1) translateY(-50%)}}`}</style>

      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100">
        <span className="text-xs font-bold text-gray-700">Shapes</span>
        <button onClick={onClose} className="text-gray-300 hover:text-gray-600 text-base leading-none px-1">×</button>
      </div>

      {/* Shape grid — icons only, tight layout */}
      <div className="p-2.5">
        <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(6, 1fr)" }}>
          {SHAPE_TOOLS.map(id => {
            const icon = SHAPE_ICONS[id];
            const isActive = activeTool === id;
            return (
              <button
                key={id}
                onClick={() => onSelectShape(id)}
                title={id.charAt(0).toUpperCase() + id.slice(1)}
                className={`flex items-center justify-center rounded-lg transition-all hover:scale-110 active:scale-95 ${
                  isActive
                    ? "bg-purple-100 text-purple-700 ring-1 ring-purple-400"
                    : "hover:bg-gray-100 text-gray-600"
                }`}
                style={{ width: 34, height: 34 }}
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5">
                  {icon}
                </svg>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-gray-100 mx-2.5" />

      {/* Tabs */}
      <div className="flex items-center gap-1 px-2.5 pt-2">
        {["stroke", "fill"].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-colors ${
              tab === t ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-100"
            }`}>
            {t}
          </button>
        ))}
      </div>

      <div className="px-2.5 pb-3 pt-2">
        {tab === "stroke" ? (
          <>
            {/* Stroke color */}
            <div className="grid gap-1.5 mb-3" style={{ gridTemplateColumns: "repeat(8, 1fr)" }}>
              {COLORS.map(c => (
                <button key={c} onClick={() => onStrokeColorChange(c)}
                  className="rounded-full border-2 transition-all hover:scale-125"
                  style={{
                    width: 22, height: 22,
                    background: c,
                    borderColor: strokeColor === c ? "#7c3aed" : c === "#ffffff" ? "#d1d5db" : "transparent",
                    boxShadow: strokeColor === c ? "0 0 0 2px #7c3aed44" : "none",
                  }} />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-400 font-medium">Custom</span>
              <input type="color" value={strokeColor} onChange={e => onStrokeColorChange(e.target.value)}
                className="w-6 h-6 rounded border border-gray-200 cursor-pointer p-0" />
              <span className="text-[10px] text-gray-400 font-medium ml-auto">Width {strokeWidth}px</span>
              <input type="range" min="1" max="12" value={strokeWidth}
                onChange={e => onStrokeWidthChange(Number(e.target.value))}
                className="w-20 accent-purple-600" />
            </div>
          </>
        ) : (
          <>
            {/* Fill color — "none" button first */}
            <div className="grid gap-1.5 mb-2" style={{ gridTemplateColumns: "repeat(8, 1fr)" }}>
              <button
                onClick={() => onFillColorChange("none")}
                className={`flex items-center justify-center rounded-full border-2 transition-all hover:scale-110 ${fillColor === "none" ? "border-purple-400" : "border-gray-200"}`}
                style={{ width: 22, height: 22 }}
                title="No fill"
              >
                <NoFillIcon />
              </button>
              {COLORS.map(c => (
                <button key={c} onClick={() => onFillColorChange(c)}
                  className="rounded-full border-2 transition-all hover:scale-125"
                  style={{
                    width: 22, height: 22,
                    background: c,
                    borderColor: fillColor === c ? "#7c3aed" : c === "#ffffff" ? "#d1d5db" : "transparent",
                    boxShadow: fillColor === c ? "0 0 0 2px #7c3aed44" : "none",
                  }} />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-400 font-medium">Custom</span>
              <input type="color" value={fillColor === "none" ? "#ffffff" : fillColor}
                onChange={e => onFillColorChange(e.target.value)}
                className="w-6 h-6 rounded border border-gray-200 cursor-pointer p-0" />
              {fillColor !== "none" && (
                <span className="text-[10px] text-gray-400 ml-auto">{fillColor}</span>
              )}
            </div>
            {/* White fill hint */}
            {fillColor === "#ffffff" && (
              <p className="text-[9px] text-amber-600 mt-1.5 leading-tight bg-amber-50 px-2 py-1 rounded-lg">
                White fill — stroke always visible
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}