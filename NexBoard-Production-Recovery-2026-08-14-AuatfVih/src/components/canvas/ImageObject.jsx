import React from "react";
import { X } from "lucide-react";

export default function ImageObject({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  // Pointer events cover mouse, touch and stylus, and pointer capture keeps the
  // drag attached to the finger even when it moves off the image or over other
  // objects. The grab offset is preserved, so the image never jumps.
  const handlePointerDown = (e) => {
    if (locked || e.button === 2) return;
    if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    onDragStart?.();

    const startX = e.clientX, startY = e.clientY;
    const originX = object.x, originY = object.y;
    const node = e.currentTarget;
    node.setPointerCapture?.(e.pointerId);

    const onMove = (mv) => {
      if (mv.pointerId !== e.pointerId) return;
      onUpdate({
        x: originX + (mv.clientX - startX) / zoom,
        y: originY + (mv.clientY - startY) / zoom,
      });
    };
    const onUp = (up) => {
      if (up.pointerId !== e.pointerId) return;
      onDragEnd?.();
      node.releasePointerCapture?.(e.pointerId);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
    };
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={(e) => { const target = /** @type {HTMLElement} */ (e.target); if (target.tagName === "BUTTON" || target.closest("button")) return; e.stopPropagation(); onSelect(); }}
      style={{
        position: "absolute",
        left: object.x,
        top: object.y,
        width: object.w,
        height: object.h,
        cursor: locked ? "default" : "grab",
        touchAction: "none",
        borderRadius: "8px",
        overflow: "visible", // must be visible so handles & delete button aren't clipped
        zIndex: selected ? 10 : 2,
      }}
    >
      {/* Image itself — clipped separately */}
      <div style={{ width: "100%", height: "100%", borderRadius: "8px", overflow: "hidden",
        outline: selected ? "2px solid #7c3aed" : hovered ? "1.5px solid #a78bfa" : "none",
        outlineOffset: "2px",
        boxShadow: selected
          ? "0 0 0 2px #7c3aed44, 0 4px 20px rgba(124,58,237,0.15)"
          : hovered ? "0 2px 10px rgba(124,58,237,0.12)"
          : "0 4px 12px rgba(0,0,0,0.1)",
        transition: "box-shadow 0.2s ease, outline 0.15s ease",
      }}>
        <img
          src={object.src}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", pointerEvents: "none", userSelect: "none" }}
        />
      </div>

      {/* Delete button — outside clipping area */}
      {(selected || hovered) && !locked && (
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          style={{
            position: "absolute",
            top: -12,
            right: -12,
            width: 24,
            height: 24,
            background: "#ef4444",
            borderRadius: "50%",
            border: "2px solid white",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 101,
            boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
          }}
        >
          <X style={{ width: 12, height: 12, color: "white" }} />
        </button>
      )}

    </div>
  );
}
