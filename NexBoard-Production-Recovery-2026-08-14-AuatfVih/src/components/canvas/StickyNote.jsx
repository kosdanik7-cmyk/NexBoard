import React, { useState } from "react";
import { X } from "lucide-react";
import useBufferedValue from "@/hooks/useBufferedValue";

const COLORS = ["#fef9c3", "#dcfce7", "#dbeafe", "#fce7f3", "#f3e8ff", "#ffedd5", "#f1f5f9"];

export default function StickyNote({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  const [dragging, setDragging] = useState(false);
  const [text, onTextChange, flushText] = useBufferedValue(object.text || "", (val) => onUpdate({ text: val }));

  const handlePointerDown = (e) => {
    if (locked) return;
    if (e.target.tagName === "TEXTAREA" || e.target.tagName === "BUTTON" || e.target.closest("button")) return;
    e.stopPropagation();
    onSelect();
    setDragging(true);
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
      setDragging(false);
      onDragEnd?.();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      style={{
        position: "absolute",
        left: object.x,
        top: object.y,
        width: object.w,
        height: object.h,
        display: "flex",
        flexDirection: "column",
        background: object.color,
        cursor: locked ? "not-allowed" : dragging ? "grabbing" : "grab",
        boxShadow: selected
          ? "0 0 0 2px #7c3aed, 0 8px 24px rgba(0,0,0,0.12)"
          : hovered ? "0 0 0 1.5px #a78bfa, 0 4px 16px rgba(0,0,0,0.1)"
          : "0 4px 16px rgba(0,0,0,0.1)",
        borderRadius: "12px",
        zIndex: selected ? 10 : 1,
        userSelect: dragging ? "none" : "auto",
        overflow: "visible",
      }}
    >
      <div
        className="flex items-center justify-between px-3 py-2 rounded-t-xl flex-shrink-0"
        style={{ background: object.color, filter: "brightness(0.92)" }}
      >
        <div className="flex gap-1">
          {COLORS.map(c => (
            <button key={c}
              onMouseDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onUpdate({ color: c }); }}
              className="w-4 h-4 rounded-full border-2 transition-all hover:scale-110"
              style={{ background: c, borderColor: object.color === c ? "#666" : "transparent" }}
            />
          ))}
        </div>
        <button
          onMouseDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onDelete(); }}
          className="p-0.5 rounded hover:bg-black/10 transition-colors text-gray-600"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      <textarea
        value={text}
        onChange={onTextChange}
        onBlur={flushText}
        onMouseDown={e => e.stopPropagation()}
        placeholder="Type your idea..."
        readOnly={locked}
        className="w-full flex-1 min-h-0 bg-transparent resize-none p-3 text-sm text-gray-800 focus:outline-none placeholder-gray-400 font-medium"
        style={{ fontFamily: "inherit", overflow: "auto" }}
      />
    </div>
  );
}