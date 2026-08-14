import React, { useCallback, useEffect, useRef } from "react";
import { Check } from "lucide-react";

const DRAG_THRESHOLD_PX = 2;

/**
 * Shared object/edit-mode boundary for every DOM-backed canvas object.
 * Object mode covers embedded content so one gesture always selects or moves
 * the object. Edit mode exposes the content and retains a dedicated drag strip.
 */
export default function CanvasObjectShell({
  object,
  selected,
  hovered,
  locked,
  zoom,
  editable = true,
  mode = "object",
  onModeChange,
  onSelect,
  onUpdate,
  onDragStart,
  onDragEnd,
  registry,
  onPointerDownCapture,
  children,
}) {
  const lastTouchTapRef = useRef(0);

  const setNode = useCallback((node) => {
    if (node) registry.set(object.id, node);
    else registry.delete(object.id);
  }, [object.id, registry]);

  useEffect(() => {
    if (!selected && mode === "edit") onModeChange?.("object");
  }, [mode, onModeChange, selected]);

  const startMove = useCallback((event) => {
    if (locked || event.button === 2 || event.shiftKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect?.();

    const pointerId = event.pointerId;
    const origin = { x: object.x || 0, y: object.y || 0 };
    const start = { x: event.clientX, y: event.clientY };
    const target = event.currentTarget;
    let moved = false;
    target.setPointerCapture?.(pointerId);

    const move = (nextEvent) => {
      if (nextEvent.pointerId !== pointerId) return;
      const screenDx = nextEvent.clientX - start.x;
      const screenDy = nextEvent.clientY - start.y;
      if (!moved && Math.hypot(screenDx, screenDy) < DRAG_THRESHOLD_PX) return;
      if (!moved) {
        moved = true;
        window.dispatchEvent(new CustomEvent("nexboard-canvas-drag-start", { detail: { objectType: object.type, at: performance.now() } }));
        onDragStart?.();
      }
      onUpdate?.({
        x: origin.x + screenDx / Math.max(zoom, 0.1),
        y: origin.y + screenDy / Math.max(zoom, 0.1),
      });
      requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("nexboard-canvas-drag-frame", { detail: { objectType: object.type, at: performance.now() } })));
    };

    const cleanup = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", finish);
      target.removeEventListener("pointercancel", cancel);
    };
    const finish = (upEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      target.releasePointerCapture?.(pointerId);
      cleanup();
      if (moved) {
        onDragEnd?.();
        window.dispatchEvent(new CustomEvent("nexboard-canvas-drag-end", { detail: { objectType: object.type, at: performance.now() } }));
      }
      else if (editable && upEvent.pointerType === "touch") {
        const now = Date.now();
        if (now - lastTouchTapRef.current < 360) onModeChange?.("edit");
        lastTouchTapRef.current = now;
      }
    };
    const cancel = (cancelEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      cleanup();
      if (moved) onDragEnd?.();
    };

    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", finish);
    target.addEventListener("pointercancel", cancel);
  }, [editable, locked, object.x, object.y, onDragEnd, onDragStart, onModeChange, onSelect, onUpdate, zoom]);

  const enterEditMode = useCallback((event) => {
    if (!editable || locked) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect?.();
    onModeChange?.("edit");
  }, [editable, locked, onModeChange, onSelect]);

  const handleKeyDown = useCallback((event) => {
    if (event.key === "Enter" && editable && !locked) {
      event.preventDefault();
      onModeChange?.("edit");
      return;
    }
    if (event.key === "Escape" && mode === "edit") {
      event.preventDefault();
      onModeChange?.("object");
      return;
    }
    if (mode !== "object" || locked || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const amount = event.shiftKey ? 10 : 1;
    onUpdate?.({
      x: (object.x || 0) + (event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0),
      y: (object.y || 0) + (event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0),
    });
  }, [editable, locked, mode, object.x, object.y, onModeChange, onUpdate]);

  const safeZoom = Math.max(zoom, 0.1);
  const width = Math.abs(object.w || 100);
  const height = Math.abs(object.h || 60);
  const left = Math.min(object.x || 0, (object.x || 0) + (object.w || width));
  const top = Math.min(object.y || 0, (object.y || 0) + (object.h || height));

  return (
    <div
      ref={setNode}
      data-canvas-object={object.id}
      data-canvas-obj={object.id}
      data-object-mode={mode}
      data-canvas-input-owner={mode === "edit" ? "tool" : undefined}
      onPointerDownCapture={onPointerDownCapture}
      style={{
        position: "absolute", left: 0, top: 0, width: 0, height: 0,
        touchAction: mode === "edit" ? "manipulation" : "none", contain: "layout style", isolation: "isolate",
        zIndex: Number.isFinite(Number(object.zIndex)) ? Number(object.zIndex) : 0,
      }}
    >
      {children}

      {mode === "object" && (
        <div
          role="button"
          tabIndex={selected ? 0 : -1}
          aria-label={`${object.title || object.type || "Canvas"} object. Press Enter to edit; use arrow keys to move.`}
          data-canvas-object-surface={object.id}
          onPointerDown={startMove}
          onDoubleClick={enterEditMode}
          onKeyDown={handleKeyDown}
          style={{
            position: "absolute", left, top, width, height,
            zIndex: selected ? 46 : 36,
            cursor: locked ? "not-allowed" : "grab",
            pointerEvents: "auto", touchAction: "none", background: "transparent", borderRadius: 8,
          }}
        />
      )}

      {(selected || hovered || mode === "edit") && !locked && (
        <div
          data-canvas-drag-handle={object.id}
          aria-label="Move canvas object"
          title={mode === "edit" ? "Drag to move while editing" : "Drag to move"}
          onPointerDown={startMove}
          style={{
            position: "absolute", left, top: top - 22 / safeZoom, width, height: 18 / safeZoom,
            zIndex: 72, cursor: "grab", pointerEvents: "auto", touchAction: "none",
            display: "flex", alignItems: "flex-end", justifyContent: "center",
          }}
        >
          <span aria-hidden="true" style={{
            width: Math.min(width * 0.45, 46 / safeZoom), minWidth: 18 / safeZoom,
            height: 4 / safeZoom, borderRadius: 999,
            background: mode === "edit" ? "#16a34a" : "#7c3aed",
            boxShadow: `0 ${1 / safeZoom}px ${3 / safeZoom}px rgba(15,23,42,.18)`,
            pointerEvents: "none",
          }} />
        </div>
      )}

      {selected && mode === "edit" && (
        <button
          type="button"
          data-context-ui="true"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => { event.stopPropagation(); onModeChange?.("object"); }}
          aria-label="Finish editing object"
          style={{
            position: "absolute", left: left + width - 64 / safeZoom, top: top - 34 / safeZoom,
            minWidth: 64 / safeZoom, height: 28 / safeZoom, borderRadius: 999,
            border: `${1 / safeZoom}px solid rgba(22,163,74,.25)`, background: "#fff", color: "#15803d",
            fontSize: 11 / safeZoom, fontWeight: 700, display: "flex", alignItems: "center",
            justifyContent: "center", gap: 4 / safeZoom, zIndex: 74,
            boxShadow: `0 ${3 / safeZoom}px ${10 / safeZoom}px rgba(15,23,42,.14)`, cursor: "pointer",
          }}
        >
          <Check aria-hidden="true" style={{ width: 13 / safeZoom, height: 13 / safeZoom }} />
          Done
        </button>
      )}
    </div>
  );
}
