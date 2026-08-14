import React, { useCallback, useEffect, useMemo } from "react";

export default function GroupObject({ object, allObjects, selected, onSelect, onUpdate, zoom, onDragStart, onDragEnd, onMoveChildren, onUngroup }) {
  const children = useMemo(() => allObjects.filter(o => object.childIds?.includes(o.id) && o.x != null), [allObjects, object.childIds]);
  const bounds = useMemo(() => {
    if (!children.length) return { x: object.x, y: object.y, w: object.w, h: object.h };
    const pad = 14;
    const x = Math.min(...children.map(o => o.x)) - pad;
    const y = Math.min(...children.map(o => o.y)) - pad;
    const maxX = Math.max(...children.map(o => o.x + (o.w || 100))) + pad;
    const maxY = Math.max(...children.map(o => o.y + (o.h || 100))) + pad;
    return { x, y, w: maxX - x, h: maxY - y };
  }, [children, object.h, object.w, object.x, object.y]);
  const { x: bx, y: by, w: bw, h: bh } = bounds;

  // Never update board state during render. That previously allowed a group
  // outline to be painted from one frame while its children used another.
  useEffect(() => {
    if (bx !== object.x || by !== object.y || bw !== object.w || bh !== object.h) onUpdate(bounds);
  }, [bounds, bx, by, bw, bh, object.x, object.y, object.w, object.h, onUpdate]);

  const handleDrag = useCallback((e) => {
    if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    onDragStart?.();
    let prevX = e.clientX, prevY = e.clientY;
    const mv = (e2) => {
      const dx = (e2.clientX - prevX) / zoom;
      const dy = (e2.clientY - prevY) / zoom;
      prevX = e2.clientX;
      prevY = e2.clientY;
      onMoveChildren(object.childIds, dx, dy);
    };
    const up = () => {
      onDragEnd?.();
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }, [zoom, object.childIds, onSelect, onDragStart, onDragEnd, onMoveChildren]);

  return (
    <div
      data-canvas-obj="true"
      onClick={(e) => { const target = /** @type {HTMLElement} */ (e.target); if (target.tagName === "BUTTON" || target.closest("button")) return; e.stopPropagation(); onSelect(); }}
      onPointerDown={handleDrag}
      style={{
        position: "absolute",
        left: bx, top: by, width: bw, height: bh,
        border: selected ? "2px solid #7c3aed" : "2px dashed #a78bfa88",
        borderRadius: 10,
        background: selected ? "rgba(124,58,237,0.04)" : "transparent",
        cursor: "grab",
        zIndex: 0,
        pointerEvents: "all",
        boxShadow: selected ? "0 0 0 3px #7c3aed22" : "none",
      }}
    >
      {/* Label */}
      <div style={{ position: "absolute", top: -22, left: 0, display: "flex", gap: 4, alignItems: "center", pointerEvents: selected ? "all" : "none" }}>
        <span style={{ background: "linear-gradient(135deg,#7c3aed,#1e3a5f)", color: "white", fontSize: 9, fontWeight: 800, padding: "2px 7px", borderRadius: 5, letterSpacing: 0.5 }}>
          GROUP · {object.childIds?.length || 0}
        </span>
        {selected && (
          <button
            onMouseDown={e => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onUngroup(object.id); }}
            style={{ background: "white", color: "#7c3aed", fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 5, border: "1.5px solid #a78bfa", cursor: "pointer" }}
          >
            Ungroup
          </button>
        )}
      </div>
    </div>
  );
}
