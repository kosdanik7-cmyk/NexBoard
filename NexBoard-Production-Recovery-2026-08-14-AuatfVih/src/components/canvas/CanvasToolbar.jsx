import React, { useState, useRef } from "react";
import {
  MousePointer2, Pencil, Pen, Eraser, Highlighter,
  StickyNote, Type, FileText, Table2, CheckSquare,
  Shapes, Upload, Code, BarChart2, Calendar, Timer, BarChart,
  Group, Ungroup, Mic, ClipboardList,
} from "lucide-react";
import ShapePopup from "./ShapePopup.jsx";
import { SHAPE_TOOLS, SHAPE_ICONS } from "./ShapeRenderer.jsx";
import useUploadQueue from "@/hooks/useUploadQueue";
import UploadStatusList from "./upload/UploadStatusList";
import { uploadHint } from "@/lib/uploadLimits";
import { createNativeOfficeCanvasObject, OFFICE_FILE_ACCEPT, routeUploadedAsset } from "@/lib/officeFileRegistry";

const VoteIcon = BarChart;
const DRAW_TOOLS = ["pencil", "pen", "marker", "highlighter", "eraser"];
const COLORS = [
  "#000000","#1e3a5f","#7c3aed","#ef4444","#f97316",
  "#eab308","#22c55e","#06b6d4","#ec4899","#6b7280",
  "#ffffff","#94a3b8","#1d4ed8","#dc2626","#16a34a","#d97706",
];
const HL_COLORS = ["#fef08a","#bbf7d0","#bfdbfe","#fecaca","#e9d5ff","#fed7aa","#d1fae5","#fce7f3"];

function MarkerIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect x="4" y="3" width="10" height="14" rx="2" fill="currentColor" opacity="0.9"/>
      <polygon points="4,17 14,17 10,22" fill="currentColor" opacity="0.85"/>
      <rect x="6" y="5" width="6" height="3" rx="1" fill="white" opacity="0.35"/>
    </svg>
  );
}

function ToolBtn({ label, active = false, onClick, children, pulse = false }) {
  return (
    <button data-tutorial-btn="true" title={label} onClick={onClick}
      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all relative hover:scale-110 active:scale-95 ${
        active ? "text-white shadow-sm" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"
      } ${pulse ? "animate-pulse" : ""}`}
      style={active ? { background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" } : {}}>
      {children}
    </button>
  );
}

function Divider({ label }) {
  return (
    <div className="px-2 py-0.5 flex items-center gap-1.5">
      <div className="flex-1 h-px bg-gray-100" />
      {label && <span className="text-[8px] text-gray-300 font-semibold uppercase tracking-wider whitespace-nowrap">{label}</span>}
      <div className="flex-1 h-px bg-gray-100" />
    </div>
  );
}

function EraserPopup({ eraserMode, onEraserModeChange, drawSize, onSizeChange, onClose }) {
  return (
    <div className="absolute left-[60px] bg-white rounded-2xl border border-gray-200 shadow-2xl p-4 w-52 z-50"
      style={{ top: "50%", transform: "translateY(-50%)", animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
      <style>{`@keyframes popIn{from{opacity:0;transform:scale(0.9) translateY(-50%)}to{opacity:1;transform:scale(1) translateY(-50%)}}`}</style>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-bold text-gray-700">Eraser</p>
        <button type="button" onClick={onClose} className="text-gray-300 hover:text-gray-600 text-lg leading-none" aria-label="Close eraser options">×</button>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {[{ id: "immediate", label: "Immediate", desc: "Click whole stroke" }, { id: "brush", label: "Brush", desc: "Paint to erase" }].map(opt => (
          <button key={opt.id} onClick={() => onEraserModeChange(opt.id)}
            className={`p-2 rounded-xl border-2 text-left transition-all ${eraserMode === opt.id ? "border-purple-400 bg-purple-50" : "border-gray-100 hover:border-gray-200"}`}>
            <p className={`text-xs font-semibold ${eraserMode === opt.id ? "text-purple-700" : "text-gray-700"}`}>{opt.label}</p>
            <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">{opt.desc}</p>
          </button>
        ))}
      </div>
      {eraserMode === "brush" && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-xs text-gray-400 font-medium">Brush Size</p>
            <span className="text-xs font-bold text-purple-600">{drawSize}px</span>
          </div>
          <input type="range" min="3" max="60" value={drawSize} onChange={e => onSizeChange(Number(e.target.value))} className="w-full accent-purple-600" />
        </div>
      )}
    </div>
  );
}

function DrawPopup({ tool, drawColor, onColorChange, drawSize, onSizeChange, onClose }) {
  const colors = tool === "highlighter" ? HL_COLORS : COLORS;
  const labels = { pencil: "Pencil", pen: "Pen", marker: "Marker", highlighter: "Highlighter" };
  const maxSize = tool === "highlighter" ? 40 : tool === "marker" ? 30 : 20;
  return (
    <div className="absolute left-[60px] bg-white rounded-2xl border border-gray-200 shadow-2xl p-4 w-52 z-50"
      style={{ top: "50%", transform: "translateY(-50%)", animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
      <style>{`@keyframes popIn{from{opacity:0;transform:scale(0.9) translateY(-50%)}to{opacity:1;transform:scale(1) translateY(-50%)}}`}</style>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-bold text-gray-700">{labels[tool]}</p>
        <button type="button" onClick={onClose} className="text-gray-300 hover:text-gray-600 text-lg leading-none" aria-label="Close pen options">×</button>
      </div>
      <div className="grid grid-cols-8 gap-1 mb-3">
        {colors.map(c => (
          <button key={c} onClick={() => onColorChange(c)}
            className="w-5 h-5 rounded-full border-2 transition-all hover:scale-125"
            style={{ background: c, borderColor: drawColor === c ? "#7c3aed" : c === "#ffffff" ? "#d1d5db" : "transparent" }} />
        ))}
      </div>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs text-gray-400">Custom:</span>
        <input type="color" value={drawColor} onChange={e => onColorChange(e.target.value)}
          className="w-7 h-7 rounded-lg border border-gray-200 cursor-pointer p-0.5" />
      </div>
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-xs text-gray-400 font-medium">Size</p>
        <span className="text-xs font-bold text-purple-600">{drawSize}px</span>
      </div>
      <input type="range" min="1" max={maxSize} value={drawSize} onChange={e => onSizeChange(Number(e.target.value))} className="w-full accent-purple-600" />
    </div>
  );
}

export default function CanvasToolbar({
  tool, onToolChange, drawColor, onColorChange, drawSize, onSizeChange,
  drawFillColor, onFillColorChange,
  onAddSticky, onAddTextbox, onAddDoc, onAddSheet, onAddChecklist,
  onAddTimeline, onAddGraph, onAddWidget, onAddCode, onRecordVoiceNote, onAddTask,
  selectedIds, onDeleteSelected, onAddImage,
  eraserMode, onEraserModeChange,
  userPlan, onGroupSelected, onUngroupSelected, selectedHasGroup,
  user,
}) {
  const [popup, setPopup] = useState(null);
  const fileRef = useRef(null);
  const plan = userPlan || user?.subscription_plan || "free";

  const setTool = (id) => {
    onToolChange(id);
    if (DRAW_TOOLS.includes(id) || SHAPE_TOOLS.includes(id)) setPopup(id);
    else setPopup(null);
  };

  const isShapeActive = SHAPE_TOOLS.includes(tool);
  const activeShapeIcon = isShapeActive && SHAPE_ICONS[tool]
    ? <svg viewBox="0 0 24 24" className="w-4 h-4">{SHAPE_ICONS[tool]}</svg>
    : <Shapes className="w-4 h-4" />;

  // Get an image's natural dimensions from a URL (for proper canvas sizing).
  const imageDims = (url) => new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 480, h: 360 });
    img.src = url;
  });

  // Places the finished asset on the canvas. Runs once per file, after the
  // queue confirms the upload — repeated clicks can never create duplicates.
  const placeAsset = async (asset, file) => {
    const route = routeUploadedAsset(asset, file);
    if (route.kind === "office") {
      const officeObject = await createNativeOfficeCanvasObject(asset, file);
      if (officeObject) onAddImage(officeObject);
    } else if (route.kind === "pdf") {
      onAddImage({
        id: Date.now().toString() + Math.random(), type: "pdf", x: 200, y: 100, w: 480, h: 560,
        src: asset.file_url, asset_id: asset.asset_id, title: (file.name || "Document").replace(/\.pdf$/i, ""), page: 1, annotations: [],
        project_id: new URLSearchParams(window.location.search).get("id") || "",
      });
    } else if (route.kind === "video") {
      onAddImage({ id: Date.now().toString() + Math.random(), type: "video", x: 200, y: 150, w: 480, h: 270, src: asset.file_url, asset_id: asset.asset_id });
    } else if (route.kind === "image") {
      const { w, h } = await imageDims(asset.file_url);
      const dispW = Math.min(w || 480, 480);
      onAddImage({ id: Date.now().toString() + Math.random(), type: "image", x: 200, y: 150, w: dispW, h: Math.round(dispW / (w / (h || 1))), src: asset.file_url, asset_id: asset.asset_id });
    } else if (route.kind === "audio") {
      onAddImage({
        id: `audio_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, type: "voicenote", x: 200, y: 150, w: 300, h: 140,
        title: (file.name || "Audio note").replace(/\.[^.]+$/, ""), audio_url: asset.file_url, asset_id: asset.asset_id,
        transcript: "", duration: 0, project_id: new URLSearchParams(window.location.search).get("id") || "",
      });
    } else if (route.kind === "attachment" && (asset.storage_category === "code_text" || /^text\//.test(file.type || ""))) {
      const extension = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "txt";
      const language = ({ js: "javascript", jsx: "react", ts: "typescript", tsx: "react", py: "python", md: "markdown", yml: "yaml", htm: "html" })[extension] || extension;
      onAddImage({ id: `code_${Date.now()}`, type: "code", x: 200, y: 120, w: 520, h: 340, title: file.name, language, code: await file.text(), asset_id: asset.asset_id });
    }
  };

  const { items: uploads, addFiles, retry, dismiss } = useUploadQueue({
    email: user?.email,
    plan,
    workspaceId: user?.default_workspace_id,
    projectId: new URLSearchParams(window.location.search).get("id") || undefined,
    onUploaded: placeAsset,
  });

  const handleFileUpload = (e) => {
    addFiles(e.target.files);
    e.target.value = "";
  };

  return (
    <>
      <div
        data-tutorial-toolbar="true"
        className="absolute left-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-0 bg-white rounded-2xl border border-gray-200 shadow-xl overflow-visible"
        style={{ minWidth: 44 }}
      >
        {/* Select */}
        <div className="p-1.5 flex flex-col gap-0.5">
          <ToolBtn label="Select (V)" active={tool === "select"} onClick={() => setTool("select")}>
            <MousePointer2 className="w-4 h-4" />
          </ToolBtn>
        </div>

        <Divider label="Draw" />

        {/* Drawing tools */}
        <div className="p-1.5 flex flex-col gap-0.5">
          {[
            { id: "pencil",      icon: <Pencil className="w-4 h-4" />,                   label: "Pencil (P)" },
            { id: "pen",         icon: <Pen className="w-4 h-4" />,                       label: "Pen (B)" },
            { id: "marker",      icon: <MarkerIcon className="w-4 h-4" />,               label: "Marker (M)" },
            { id: "highlighter", icon: <Highlighter className="w-4 h-4" />,              label: "Highlighter (I)" },
            { id: "eraser",      icon: <Eraser className="w-4 h-4" />,                   label: "Eraser (E)" },
          ].map(({ id, icon, label }) => (
            <ToolBtn key={id} label={label} active={tool === id} onClick={() => setTool(id)}>
              {icon}
              {DRAW_TOOLS.includes(id) && tool === id && id !== "eraser" && (
                <span className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full border border-white/60"
                  style={{ background: drawColor }} />
              )}
            </ToolBtn>
          ))}
        </div>

        <Divider label="Shapes" />

        <div className="p-1.5">
          <ToolBtn label="Shapes" active={isShapeActive} onClick={() => {
            if (isShapeActive) { setPopup(p => p === "shapes" ? null : "shapes"); }
            else { setTool("rect"); }
          }}>
            {activeShapeIcon}
          </ToolBtn>
        </div>

        <Divider label="Objects" />

        <div className="p-1.5 flex flex-col gap-0.5">
          <ToolBtn label="Sticky Note" onClick={onAddSticky}><StickyNote className="w-4 h-4 text-yellow-500" /></ToolBtn>
          <ToolBtn label="Text Box" onClick={onAddTextbox}><Type className="w-4 h-4 text-gray-500" /></ToolBtn>
          <ToolBtn label="Document" onClick={onAddDoc}><FileText className="w-4 h-4 text-blue-500" /></ToolBtn>
          <ToolBtn label="Spreadsheet" onClick={onAddSheet}><Table2 className="w-4 h-4 text-green-600" /></ToolBtn>
          <ToolBtn label="Checklist" onClick={onAddChecklist}><CheckSquare className="w-4 h-4 text-purple-500" /></ToolBtn>
          <ToolBtn label="Task" onClick={onAddTask}><ClipboardList className="w-4 h-4 text-sky-500" /></ToolBtn>
        </div>

        <Divider label="Data" />

        <div className="p-1.5 flex flex-col gap-0.5">
          <ToolBtn label="Project Plan" onClick={onAddTimeline}><Calendar className="w-4 h-4 text-indigo-500" /></ToolBtn>
          <ToolBtn label="Graph / Chart" onClick={onAddGraph}><BarChart2 className="w-4 h-4 text-violet-500" /></ToolBtn>
          <ToolBtn label="Code Block" onClick={onAddCode}><Code className="w-4 h-4 text-slate-600" /></ToolBtn>
        </div>

        <Divider label="Widgets" />

        <div className="p-1.5 flex flex-col gap-0.5">
          <ToolBtn label="Timer Widget" onClick={() => onAddWidget("timer")}><Timer className="w-4 h-4 text-cyan-500" /></ToolBtn>
          <ToolBtn label="Poll Widget" onClick={() => onAddWidget("poll")}><VoteIcon className="w-4 h-4 text-pink-500" /></ToolBtn>
          <ToolBtn label="Record Voice Note" onClick={onRecordVoiceNote} pulse><Mic className="w-4 h-4 text-red-500" /></ToolBtn>
        </div>

        <Divider label="Media" />

        <div className="p-1.5">
          <input ref={fileRef} type="file" accept={`image/*,video/*,application/pdf,${OFFICE_FILE_ACCEPT}`} multiple className="hidden" onChange={handleFileUpload} />
          <ToolBtn label={`Upload media, PDF or Office file — ${uploadHint(plan)}`} onClick={() => fileRef.current?.click()}>
            <Upload className="w-4 h-4 text-purple-500" />
          </ToolBtn>
        </div>

        {uploads.length > 0 && (
          <div className="absolute left-[56px] bottom-2 w-64 bg-white/95 backdrop-blur border border-gray-200 rounded-2xl shadow-xl p-2 z-50">
            <UploadStatusList items={uploads} onRetry={retry} onDismiss={dismiss} />
          </div>
        )}

        {selectedIds?.length > 0 && (
          <>
            <div className="w-full h-px bg-gray-100" />
            <div className="p-1.5 flex flex-col gap-0.5">
              {selectedIds.length >= 2 && !selectedHasGroup && (
                <ToolBtn label={`Group ${selectedIds.length} objects`} onClick={onGroupSelected}>
                  <Group className="w-4 h-4 text-purple-500" />
                </ToolBtn>
              )}
              {selectedHasGroup && (
                <ToolBtn label="Ungroup" onClick={onUngroupSelected}>
                  <Ungroup className="w-4 h-4 text-purple-400" />
                </ToolBtn>
              )}
              <button title={`Delete ${selectedIds.length} selected`} onClick={onDeleteSelected}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-red-400 hover:bg-red-50 transition-all hover:scale-110">
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/>
                </svg>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Popups */}
      {tool === "eraser" && popup === "eraser" && (
        <EraserPopup eraserMode={eraserMode} onEraserModeChange={onEraserModeChange}
          drawSize={drawSize} onSizeChange={onSizeChange} onClose={() => setPopup(null)} />
      )}

      {DRAW_TOOLS.filter(t => t !== "eraser").includes(tool) && popup === tool && (
        <DrawPopup tool={tool} drawColor={drawColor} onColorChange={onColorChange}
          drawSize={drawSize} onSizeChange={onSizeChange} onClose={() => setPopup(null)} />
      )}

      {(isShapeActive || popup === "shapes") && (
        <ShapePopup
          activeTool={tool}
          onSelectShape={id => { setTool(id); setPopup(id); }}
          strokeColor={drawColor}
          onStrokeColorChange={onColorChange}
          strokeWidth={drawSize}
          onStrokeWidthChange={onSizeChange}
          fillColor={drawFillColor || "none"}
          onFillColorChange={onFillColorChange || (() => {})}
          onClose={() => { setPopup(null); onToolChange("select"); }}
        />
      )}
    </>
  );
}
