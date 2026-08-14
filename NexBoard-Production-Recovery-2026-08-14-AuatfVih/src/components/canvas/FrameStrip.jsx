import React, { useState, useRef } from "react";
import { Plus, X, Film } from "lucide-react";

function FrameThumb({ frame, idx, isActive, onSwitch, onDelete, onRename }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(frame.name);

  const save = () => {
    setEditing(false);
    const trimmed = name.trim();
    if (trimmed && trimmed !== frame.name) onRename(trimmed);
    else setName(frame.name);
  };

  return (
    <div
      onClick={onSwitch}
      className="relative flex-shrink-0 flex flex-col items-center gap-1 cursor-pointer group"
      style={{
        transition: "transform 0.18s cubic-bezier(0.34,1.56,0.64,1), opacity 0.18s ease",
        transform: isActive ? "scale(1.08)" : "scale(1)",
        opacity: isActive ? 1 : 0.65,
      }}
    >
      <div
        className="w-[60px] h-[38px] rounded-lg flex items-center justify-center text-sm font-black transition-all duration-200"
        style={{
          border: isActive ? "2px solid #7c3aed" : "2px solid #e2e8f0",
          background: isActive ? "linear-gradient(135deg,#ede9fe,#f5f3ff)" : "#f8fafc",
          boxShadow: isActive ? "0 2px 10px rgba(124,58,237,0.25)" : "none",
          color: isActive ? "#7c3aed" : "#94a3b8",
        }}
      >
        {idx + 1}
      </div>

      {editing ? (
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          onBlur={save}
          onKeyDown={e => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") { setEditing(false); setName(frame.name); }
          }}
          onClick={e => e.stopPropagation()}
          className="w-[60px] text-center text-[9px] outline-none bg-transparent border-b border-purple-400 font-medium text-gray-700"
          autoFocus
          style={{ minWidth: 0 }}
        />
      ) : (
        <span
          className="text-[9px] font-medium text-gray-400 truncate max-w-[60px] text-center leading-tight"
          onDoubleClick={e => { e.stopPropagation(); setEditing(true); }}
        >
          {frame.name}
        </span>
      )}

      {/* Delete button */}
      <button
        onClick={e => { e.stopPropagation(); onDelete(); }}
        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-400 hover:bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:scale-110"
        title="Delete frame"
      >
        <X className="w-2.5 h-2.5" />
      </button>
    </div>
  );
}

export default function FrameStrip({ frames, activeFrameId, onSwitchFrame, onAddFrame, onDeleteFrame, onRenameFrame }) {
  const scrollRef = useRef(null);

  return (
    <div
      ref={scrollRef}
      className="flex items-center gap-2.5 bg-white/95 backdrop-blur-sm border-t border-gray-100 px-4 py-2"
      style={{
        height: 68,
        flexShrink: 0,
        boxShadow: "0 -2px 16px rgba(0,0,0,0.04)",
        overflowX: "auto",
        scrollbarWidth: "none",
      }}
      onMouseDown={e => e.stopPropagation()}
    >
      <div className="flex items-center gap-1 flex-shrink-0 mr-1">
        <Film className="w-3.5 h-3.5 text-gray-300" />
      </div>

      <div className="flex items-center gap-2.5 flex-1" style={{ overflowX: "visible" }}>
        {frames.map((frame, idx) => (
          <FrameThumb
            key={frame.id}
            frame={frame}
            idx={idx}
            isActive={frame.id === activeFrameId}
            onSwitch={() => onSwitchFrame(frame.id)}
            onDelete={() => onDeleteFrame(frame.id)}
            onRename={(name) => onRenameFrame(frame.id, name)}
          />
        ))}
      </div>

      <button
        onClick={onAddFrame}
        className="flex-shrink-0 w-10 h-10 rounded-xl border-2 border-dashed border-gray-200 hover:border-purple-400 hover:bg-purple-50 flex items-center justify-center text-gray-300 hover:text-purple-500 transition-all hover:scale-110 active:scale-95 ml-1"
        title="Add new frame (slide)"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}