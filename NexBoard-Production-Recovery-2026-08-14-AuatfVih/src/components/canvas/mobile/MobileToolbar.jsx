import React, { useState } from "react";
import { MousePointer2, Hand, Pencil, Eraser, Type, StickyNote, Square, Undo2, Redo2, Plus, ChevronDown, ChevronUp, SlidersHorizontal, ListChecks, PanelLeft, PanelRight } from "lucide-react";
import MobileToolDrawer from "./MobileToolDrawer";

const PRIMARY = [
  { id: "select", label: "Select", Icon: MousePointer2 },
  { id: "hand", label: "Pan", Icon: Hand },
  { id: "pen", label: "Pen", Icon: Pencil },
  { id: "eraser", label: "Erase", Icon: Eraser },
  { id: "rect", label: "Shape", Icon: Square },
];

// Touch-first bottom toolbar: large targets, safe-area padding, collapsible so
// the canvas stays usable, and a drawer that exposes every remaining tool.
export default function MobileToolbar({ tool, onToolChange, onAddSticky, onAddTextbox, onUndo, onRedo, canUndo, canRedo, drawerActions, drawColor, onColorChange, drawSize, onSizeChange, drawFillColor, onFillColorChange, eraserMode, onEraserModeChange, multiSelectMode, onToggleMultiSelect, onOpenProperties, canOpenProperties }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [side, setSide] = useState(() => localStorage.getItem("nexboard_mobile_toolbar_side") || "right");
  const isDrawing = ["pen", "pencil", "marker", "highlighter", "eraser"].includes(tool);
  const isShape = ["rect", "circle", "triangle", "diamond", "line", "arrow", "star", "hexagon"].includes(tool);

  return (
    <>
      <div
        data-side={side}
        className="mobile-canvas-toolbar absolute left-0 right-0 bottom-0 z-40 px-2 pt-2"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)" }}
      >
        <div className="mobile-canvas-toolbar-shell mx-auto max-w-xl rounded-2xl border border-gray-200 bg-white/95 backdrop-blur shadow-lg overflow-hidden">
          {styleOpen && (isDrawing || isShape) && (
            <div className="mobile-style-panel border-b border-gray-100 p-3">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-[10px] font-bold text-gray-500">Stroke<input type="color" value={drawColor || "#1e3a5f"} onChange={(event) => onColorChange?.(event.target.value)} className="h-9 w-11 rounded-lg border border-gray-200 bg-white p-1" /></label>
                {isShape && <label className="flex items-center gap-2 text-[10px] font-bold text-gray-500">Fill<input type="color" value={drawFillColor === "none" ? "#ffffff" : (drawFillColor || "#ffffff")} onChange={(event) => onFillColorChange?.(event.target.value)} className="h-9 w-11 rounded-lg border border-gray-200 bg-white p-1" /></label>}
                <label className="min-w-0 flex-1 text-[10px] font-bold text-gray-500">Size · {drawSize || 1}px<input type="range" min="1" max={tool === "highlighter" ? 40 : 24} value={drawSize || 1} onChange={(event) => onSizeChange?.(Number(event.target.value))} className="mt-1 block w-full accent-violet-600" /></label>
              </div>
              {tool === "eraser" && <div className="mt-2 grid grid-cols-2 gap-2">{[["immediate", "Whole stroke"], ["brush", "Brush erase"]].map(([id, label]) => <button key={id} onClick={() => onEraserModeChange?.(id)} className={`rounded-xl px-3 py-2 text-[10px] font-bold ${eraserMode === id ? "bg-violet-100 text-violet-700" : "bg-gray-100 text-gray-600"}`}>{label}</button>)}</div>}
            </div>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Show tools" : "Hide tools"}
            className="w-full flex items-center justify-center py-1 text-gray-400"
          >
            {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {!collapsed && (
            <div className="mobile-canvas-toolbar-items flex items-center gap-1 overflow-x-auto px-2 pb-2">
              {PRIMARY.map(({ id, label, Icon }) => (
                <ToolButton key={id} label={label} active={tool === id} onClick={() => onToolChange(id)} Icon={Icon} />
              ))}
              <ToolButton label="Multi" active={multiSelectMode} onClick={() => { onToolChange("select"); onToggleMultiSelect?.(); }} Icon={ListChecks} />
              <ToolButton label="Text" onClick={onAddTextbox} Icon={Type} />
              <ToolButton label="Note" onClick={onAddSticky} Icon={StickyNote} />
              <ToolButton label="Undo" onClick={onUndo} disabled={!canUndo} Icon={Undo2} />
              <ToolButton label="Redo" onClick={onRedo} disabled={!canRedo} Icon={Redo2} />
              {(isDrawing || isShape) && <ToolButton label="Style" active={styleOpen} onClick={() => setStyleOpen((value) => !value)} Icon={SlidersHorizontal} />}
              {canOpenProperties && <ToolButton label="Properties" onClick={onOpenProperties} Icon={SlidersHorizontal} />}
              <ToolButton label={side === "right" ? "Left side" : "Right side"} onClick={() => setSide((current) => { const next = current === "right" ? "left" : "right"; localStorage.setItem("nexboard_mobile_toolbar_side", next); return next; })} Icon={side === "right" ? PanelLeft : PanelRight} />
              <ToolButton label="More" onClick={() => setDrawerOpen(true)} Icon={Plus} />
            </div>
          )}
        </div>
      </div>
      {drawerOpen && <MobileToolDrawer actions={drawerActions} onClose={() => setDrawerOpen(false)} />}
    </>
  );
}

function ToolButton({ label, Icon, active = false, onClick, disabled = false }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={!!active}
      className={`flex flex-col items-center justify-center min-w-[56px] h-14 rounded-xl text-[10px] font-semibold transition-colors flex-shrink-0
        ${active ? "bg-purple-100 text-purple-700" : "text-gray-600 hover:bg-gray-100"} ${disabled ? "opacity-40" : ""}`}
    >
      <Icon className="w-5 h-5 mb-0.5" />
      {label}
    </button>
  );
}
