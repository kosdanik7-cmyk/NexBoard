import React, { useState, useRef, useEffect } from "react";
import { X, AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import useBufferedValue from "@/hooks/useBufferedValue";

export default function TextBox({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd, interactionMode = "object", interactionManaged = false, onInteractionModeChange = null }) {
  const [editing, setEditing] = useState(false);
  const textareaRef = useRef(null);
  const [text, onTextChange, flushText] = useBufferedValue(object.text || "", (val) => onUpdate({ text: val }));

  useEffect(() => {
    if ((editing || interactionMode === "edit") && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [editing, interactionMode]);

  const effectiveEditing = interactionMode === "edit" || editing;

  const handlePointerDown = (e) => {
    if (interactionManaged) return;
    if (locked) return;
    if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
    e.stopPropagation();
    onSelect();

    if (editing) return;

    const startX = e.clientX, startY = e.clientY;
    const startObjX = object.x, startObjY = object.y;
    let moved = false;

    const onMove = (mv) => {
      const dx = (mv.clientX - startX) / zoom;
      const dy = (mv.clientY - startY) / zoom;
      if (!moved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        moved = true;
        onDragStart?.();
      }
      if (moved) onUpdate({ x: startObjX + dx, y: startObjY + dy });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      onDragEnd?.();
      if (!moved) {
        setEditing(true);
        textareaRef.current?.focus();
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const isHighlighted = selected || hovered;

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
        cursor: locked ? "not-allowed" : effectiveEditing ? "text" : "grab",
        outline: selected ? "2px solid #7c3aed" : hovered ? "1.5px solid #a78bfa" : "1px dashed #d1d5db",
        outlineOffset: "2px",
        borderRadius: "8px",
        padding: "8px",
        background: "white",
        boxShadow: selected
          ? "0 4px 16px rgba(124,58,237,0.15)"
          : hovered ? "0 2px 8px rgba(124,58,237,0.08)"
          : "none",
        userSelect: effectiveEditing ? "text" : "none",
        overflow: "visible",
      }}
    >
      {selected && !effectiveEditing && (
        <div className="absolute -top-9 left-0 flex items-center gap-1 bg-white rounded-lg border border-gray-200 shadow-md px-2 py-1 z-20 whitespace-nowrap">
          <button onMouseDown={e => e.stopPropagation()} onClick={() => onUpdate({ fontSize: Math.max(8, (object.fontSize || 16) - 2) })} className="text-xs text-gray-600 hover:text-gray-900 w-5 h-5 flex items-center justify-center font-bold">A-</button>
          <span className="text-xs text-gray-400 w-6 text-center">{object.fontSize || 16}</span>
          <button onMouseDown={e => e.stopPropagation()} onClick={() => onUpdate({ fontSize: Math.min(72, (object.fontSize || 16) + 2) })} className="text-xs text-gray-600 hover:text-gray-900 w-5 h-5 flex items-center justify-center font-bold">A+</button>
          <div className="w-px h-4 bg-gray-200 mx-1" />
          <button onMouseDown={e => e.stopPropagation()} onClick={() => onUpdate({ align: "left" })} className={`p-1 rounded ${!object.align || object.align === "left" ? "bg-purple-100 text-purple-600" : "hover:bg-gray-100 text-gray-400"}`}><AlignLeft className="w-3 h-3" /></button>
          <button onMouseDown={e => e.stopPropagation()} onClick={() => onUpdate({ align: "center" })} className={`p-1 rounded ${object.align === "center" ? "bg-purple-100 text-purple-600" : "hover:bg-gray-100 text-gray-400"}`}><AlignCenter className="w-3 h-3" /></button>
          <button onMouseDown={e => e.stopPropagation()} onClick={() => onUpdate({ align: "right" })} className={`p-1 rounded ${object.align === "right" ? "bg-purple-100 text-purple-600" : "hover:bg-gray-100 text-gray-400"}`}><AlignRight className="w-3 h-3" /></button>
          <div className="w-px h-4 bg-gray-200 mx-1" />
          <button onMouseDown={e => e.stopPropagation()} onClick={onDelete} className="p-1 hover:bg-red-50 text-red-400 rounded"><X className="w-3 h-3" /></button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        value={text}
        onChange={onTextChange}
        onMouseDown={e => { if (effectiveEditing) e.stopPropagation(); }}
        onBlur={() => { flushText(); setEditing(false); onInteractionModeChange?.("object"); }}
        placeholder="Click to edit..."
        style={{
          width: "100%",
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          background: "transparent",
          border: "none",
          outline: "none",
          resize: "none",
          fontSize: object.fontSize || 16,
          color: object.color || "#111827",
          textAlign: object.align || "left",
          fontFamily: "inherit",
          cursor: locked ? "not-allowed" : "text",
          pointerEvents: effectiveEditing ? "auto" : "none",
        }}
      />
    </div>
  );
}
