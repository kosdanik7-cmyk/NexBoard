import React, { useState, useRef } from "react";
import { X, Plus, CheckSquare, Square } from "lucide-react";
import useBufferedValue from "@/hooks/useBufferedValue";

export default function ChecklistObject({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  const [newItem, setNewItem] = useState("");
  const inputRef = useRef(null);
  const items = object.items || [];
  const [title, onTitleChange, flushTitle] = useBufferedValue(object.title || "Checklist", (val) => onUpdate({ title: val }));

  const handlePointerDown = (e) => {
    if (locked) return;
    const tag = e.target.tagName;
    if (tag === "INPUT" || e.target.closest("input") || tag === "BUTTON" || e.target.closest("button")) return;
    e.stopPropagation();
    onSelect();
    onDragStart?.();
    const startX = e.clientX, startY = e.clientY;
    const startObjX = object.x, startObjY = object.y;
    const onMove = (mv) => {
      onUpdate({
        x: startObjX + (mv.clientX - startX) / zoom,
        y: startObjY + (mv.clientY - startY) / zoom,
      });
    };
    const onUp = () => {
      onDragEnd?.();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const toggleItem = (idx) => {
    onUpdate({ items: items.map((item, i) => i === idx ? { ...item, done: !item.done } : item) });
  };

  const removeItem = (idx) => {
    onUpdate({ items: items.filter((_, i) => i !== idx) });
  };

  const addItem = () => {
    if (!newItem.trim()) return;
    onUpdate({ items: [...items, { text: newItem.trim(), done: false }] });
    setNewItem("");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const doneCount = items.filter(i => i.done).length;
  const pct = items.length ? (doneCount / items.length) * 100 : 0;

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={e => { e.stopPropagation(); onSelect(); }}
      style={{
        position: "absolute", left: object.x, top: object.y,
        width: object.w || 280, height: object.h || 200,
        zIndex: selected ? 20 : 5,
        borderRadius: "16px", overflow: "visible",
        boxShadow: selected ? "0 0 0 2px #7c3aed, 0 12px 40px rgba(0,0,0,0.12)" : hovered ? "0 4px 16px rgba(124,58,237,0.15)" : "0 4px 16px rgba(0,0,0,0.08)",
        background: "#fff", border: selected ? "1.5px solid #7c3aed" : hovered ? "1.5px solid #a78bfa" : "1px solid #e5e7eb",
        display: "flex", flexDirection: "column",
        cursor: locked ? "default" : "grab",
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 flex-shrink-0 select-none" style={{ background: "linear-gradient(to right, #f5f3ff, #eff6ff)" }}>
        <CheckSquare className="w-4 h-4 text-purple-500 flex-shrink-0" />
        <input
          value={title}
          onChange={onTitleChange}
          onBlur={flushTitle}
          onMouseDown={e => e.stopPropagation()}
          onKeyDown={e => e.stopPropagation()}
          className="flex-1 text-sm font-bold text-gray-800 bg-transparent focus:outline-none min-w-0"
          placeholder="Checklist title..."
        />
        <span className="text-xs font-semibold text-gray-400 flex-shrink-0">{doneCount}/{items.length}</span>
        <button onClick={e => { e.stopPropagation(); onDelete(); }} className="p-1 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 flex-shrink-0">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Progress bar */}
      {items.length > 0 && (
        <div className="px-4 pt-2 pb-1 flex-shrink-0">
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct}%`, background: pct === 100 ? "#22c55e" : "linear-gradient(to right, #7c3aed, #a78bfa)" }} />
          </div>
        </div>
      )}

      {/* Items */}
      <div className="flex-1 overflow-y-auto px-3 py-1 space-y-0.5 min-h-0">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-2 group px-1 py-1.5 rounded-lg hover:bg-gray-50 transition-colors">
            <button
              onClick={e => { e.stopPropagation(); toggleItem(i); }}
              onMouseDown={e => e.stopPropagation()}
              className="flex-shrink-0 transition-colors"
            >
              {item.done
                ? <CheckSquare className="w-4 h-4 text-purple-500" />
                : <Square className="w-4 h-4 text-gray-300 hover:text-gray-500" />}
            </button>
            <span
              className={`flex-1 text-sm cursor-pointer select-none leading-tight ${item.done ? "line-through text-gray-400" : "text-gray-700"}`}
              onClick={e => { e.stopPropagation(); toggleItem(i); }}
            >
              {item.text}
            </span>
            <button
              onClick={e => { e.stopPropagation(); removeItem(i); }}
              onMouseDown={e => e.stopPropagation()}
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-50 text-gray-300 hover:text-red-400 transition-all flex-shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {/* Add item input */}
      <div className="flex items-center gap-2 px-3 pb-3 pt-2 flex-shrink-0 border-t border-gray-100">
        <button
          onClick={e => { e.stopPropagation(); addItem(); }}
          onMouseDown={e => e.stopPropagation()}
          className="text-purple-400 hover:text-purple-600 flex-shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <input
          ref={inputRef}
          value={newItem}
          onChange={e => setNewItem(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addItem(); } e.stopPropagation(); }}
          onMouseDown={e => e.stopPropagation()}
          placeholder="Add item..."
          className="flex-1 text-sm text-gray-600 bg-transparent focus:outline-none placeholder-gray-300"
        />
      </div>
    </div>
  );
}