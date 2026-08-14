import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Star, Trash2, Pencil, Check, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const TYPE_COLORS = {
  sticky: "#fef9c3", doc: "#dbeafe", sheet: "#dcfce7", checklist: "#ede9fe",
  textbox: "#f3f4f6", image: "#fce7f3", video: "#1e293b",
};

function MiniPreview({ thumbnailJson }) {
  if (!thumbnailJson) return null;
  let items = [];
  try { items = JSON.parse(thumbnailJson); } catch { return null; }
  if (!items.length) return null;

  // Find bounding box
  const xs = items.map(o => o.x || 0), ys = items.map(o => o.y || 0);
  const x2s = items.map(o => (o.x || 0) + (o.w || 80)), y2s = items.map(o => (o.y || 0) + (o.h || 50));
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const maxX = Math.max(...x2s), maxY = Math.max(...y2s);
  const bW = maxX - minX || 1, bH = maxY - minY || 1;
  const PREVIEW_W = 196, PREVIEW_H = 90;
  const scale = Math.min(PREVIEW_W / bW, PREVIEW_H / bH, 0.5);
  const offX = (PREVIEW_W - bW * scale) / 2 - minX * scale;
  const offY = (PREVIEW_H - bH * scale) / 2 - minY * scale;

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: "inherit" }}>
      {items.slice(0, 15).map((obj, i) => {
        const left = (obj.x || 0) * scale + offX;
        const top = (obj.y || 0) * scale + offY;
        const w = (obj.w || 80) * scale;
        const h = (obj.h || 50) * scale;
        const bg = TYPE_COLORS[obj.type] || "#f3f4f6";
        return (
          <div key={i} style={{
            position: "absolute", left, top, width: w, height: h,
            borderRadius: 4 * scale, background: bg, opacity: 0.85,
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            overflow: "hidden", fontSize: Math.max(6, 9 * scale), color: "#374151",
            display: "flex", alignItems: "flex-start", padding: "1px 2px",
            border: "0.5px solid rgba(0,0,0,0.08)",
          }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%", lineHeight: 1.3 }}>
              {obj.text || obj.title || ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function ProjectCard({ project, viewMode, onDelete, onStar, onRename }) {
  const [showMenu, setShowMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(project.name);
  const nameInputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (renaming && nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.select();
    }
  }, [renaming]);

  const open = () => { if (!renaming) navigate(createPageUrl("Canvas") + `?id=${project.id}`); };

  const handleRename = async () => {
    if (!newName.trim()) { setRenaming(false); setNewName(project.name); return; }
    await onRename(project.id, newName.trim());
    setRenaming(false);
  };

  const timeAgo = project.updated_date
    ? formatDistanceToNow(new Date(project.updated_date), { addSuffix: true })
    : "Just now";

  if (viewMode === "list") {
    return (
      <div className="bg-white rounded-xl border border-gray-100 px-5 py-3.5 flex items-center gap-4 hover:shadow-sm hover:border-gray-200 transition-all cursor-pointer group" onClick={open}>
        <div className="w-10 h-10 rounded-xl flex-shrink-0 relative overflow-hidden" style={{ background: "linear-gradient(135deg, #f8f9ff, #f3f0ff)" }}>
          {project.thumbnail_json ? <MiniPreview thumbnailJson={project.thumbnail_json} /> :
            <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(circle, #d1d5db 0.5px, transparent 0.5px)", backgroundSize: "6px 6px" }} />}
        </div>
        <div className="flex-1 min-w-0">
          {renaming ? (
            <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
              <input ref={nameInputRef} value={newName} onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleRename(); if (e.key === "Escape") { setRenaming(false); setNewName(project.name); } }}
                className="text-sm font-semibold text-gray-900 border-b border-purple-300 focus:outline-none bg-transparent w-full max-w-xs"
              />
              <button onClick={handleRename} className="p-0.5 text-green-500 hover:text-green-600"><Check className="w-3.5 h-3.5" /></button>
              <button onClick={() => { setRenaming(false); setNewName(project.name); }} className="p-0.5 text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>
            </div>
          ) : (
            <p className="text-sm font-semibold text-gray-900 truncate">{project.name}</p>
          )}
          <p className="text-xs text-gray-400 mt-0.5">Edited {timeAgo}</p>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={e => { e.stopPropagation(); setRenaming(true); }} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button onClick={e => { e.stopPropagation(); onStar(project); }} className="p-1.5 rounded-lg hover:bg-gray-100">
            <Star className={`w-3.5 h-3.5 ${project.is_starred ? "fill-yellow-400 text-yellow-400" : "text-gray-400"}`} />
          </button>
          <button onClick={e => { e.stopPropagation(); onDelete(project.id); }} className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-500">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden hover:shadow-md hover:border-gray-200 transition-all duration-200 cursor-pointer group relative" onClick={open}>
      {/* Thumbnail */}
      <div className="h-28 relative overflow-hidden" style={{ background: "linear-gradient(135deg, #f8f9ff, #f3f0ff)" }}>
        <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(circle, #d1d5db 0.5px, transparent 0.5px)", backgroundSize: "16px 16px" }} />
        {project.thumbnail_json
          ? <MiniPreview thumbnailJson={project.thumbnail_json} />
          : (
            <>
              <div className="absolute top-3 left-3 w-16 h-10 bg-white/80 rounded-lg shadow-sm flex items-center justify-center">
                <div className="w-8 h-1.5 bg-gray-200 rounded-full" />
              </div>
              <div className="absolute top-5 right-4 w-10 h-8 bg-yellow-100 rounded-lg shadow-sm rotate-3" />
              <div className="absolute bottom-3 left-8 w-20 h-6 bg-purple-50/80 rounded-lg shadow-sm" />
            </>
          )
        }
      </div>

      {/* Info */}
      <div className="px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {renaming ? (
              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                <input ref={nameInputRef} value={newName} onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") handleRename(); if (e.key === "Escape") { setRenaming(false); setNewName(project.name); } }}
                  className="text-sm font-semibold text-gray-900 border-b border-purple-300 focus:outline-none bg-transparent w-full"
                />
                <button onClick={handleRename} className="p-0.5 text-green-500"><Check className="w-3 h-3" /></button>
                <button onClick={() => { setRenaming(false); setNewName(project.name); }} className="p-0.5 text-gray-400"><X className="w-3 h-3" /></button>
              </div>
            ) : (
              <p className="text-sm font-semibold text-gray-900 truncate">{project.name}</p>
            )}
            <p className="text-xs text-gray-400 mt-0.5">{timeAgo}</p>
          </div>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <button onClick={e => { e.stopPropagation(); setRenaming(true); }}
              className="p-1 rounded-lg hover:bg-gray-100 transition-colors opacity-0 group-hover:opacity-100">
              <Pencil className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600" />
            </button>
            <button onClick={e => { e.stopPropagation(); onStar(project); }} className="p-1 rounded-lg hover:bg-gray-100 transition-colors">
              <Star className={`w-3.5 h-3.5 ${project.is_starred ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
            </button>
            <button onClick={e => { e.stopPropagation(); onDelete(project.id); }}
              className="p-1 rounded-lg hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100">
              <Trash2 className="w-3.5 h-3.5 text-gray-300 hover:text-red-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}