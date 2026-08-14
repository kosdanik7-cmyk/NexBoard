import React, { useState, useRef } from "react";

/**
 * Unified dimension changer for all canvas objects.
 * Rendered centrally by CanvasBoard inside a wrapper positioned at the
 * object's exact x/y/w/h — so handles always match the real boundaries.
 */
export default function ResizeHandles({ object, zoom, onUpdate, onDragStart, onDragEnd, minW = 40, minH = 40, maintainAspect = false }) {
  const [dragging, setDragging] = useState(null);
  const startRef = useRef(null);

  const handles = [
    { name: "tl", cursor: "nwse-resize", x: 0, y: 0 },
    { name: "tr", cursor: "nesw-resize", x: 1, y: 0 },
    { name: "bl", cursor: "nesw-resize", x: 0, y: 1 },
    { name: "br", cursor: "nwse-resize", x: 1, y: 1 },
    { name: "t", cursor: "ns-resize", x: 0.5, y: 0 },
    { name: "b", cursor: "ns-resize", x: 0.5, y: 1 },
    { name: "l", cursor: "ew-resize", x: 0, y: 0.5 },
    { name: "r", cursor: "ew-resize", x: 1, y: 0.5 },
  ];

  const handleStart = (e, handle) => {
    e.stopPropagation();
    e.preventDefault();
    setDragging(handle);
    onDragStart?.();
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      objX: Math.min(object.x, object.x + (object.w || 100)),
      objY: Math.min(object.y, object.y + (object.h || 60)),
      objW: Math.abs(object.w || 100),
      objH: Math.abs(object.h || 60),
      signW: (object.w || 100) < 0 ? -1 : 1,
      signH: (object.h || 60) < 0 ? -1 : 1,
      rotation: Number(object.rotation) || 0,
    };

    const onMove = (mv) => {
      const start = startRef.current;
      const screenDx = (mv.clientX - start.x) / zoom;
      const screenDy = (mv.clientY - start.y) / zoom;
      // Resize in the object's local coordinate space. Without this inverse
      // rotation, a rotated shape's handles drift away from its visible edges.
      const radians = -start.rotation * Math.PI / 180;
      const dx = screenDx * Math.cos(radians) - screenDy * Math.sin(radians);
      const dy = screenDx * Math.sin(radians) + screenDy * Math.cos(radians);

      let newX = start.objX, newY = start.objY;
      let newW = start.objW, newH = start.objH;

      // Clamp to min sizes so the UI never breaks at small dimensions
      if (handle.includes("l")) {
        newW = Math.max(minW, start.objW - dx);
        newX = start.objX + (start.objW - newW);
      }
      if (handle.includes("r")) {
        newW = Math.max(minW, start.objW + dx);
      }
      if (handle.includes("t")) {
        newH = Math.max(minH, start.objH - dy);
        newY = start.objY + (start.objH - newH);
      }
      if (handle.includes("b")) {
        newH = Math.max(minH, start.objH + dy);
      }

      // Keep aspect ratio on corner handles (e.g. images)
      if (maintainAspect && handle.length === 2) {
        const ratio = start.objW / start.objH;
        if (newW / newH > ratio) newW = Math.max(minW, newH * ratio);
        else newH = Math.max(minH, newW / ratio);
        if (handle.includes("l")) newX = start.objX + (start.objW - newW);
        if (handle.includes("t")) newY = start.objY + (start.objH - newH);
      }

      // Directional shapes may intentionally store negative width/height so an
      // arrow preserves its start and end direction. Resize the visual bounds,
      // then encode those bounds using the original signs.
      onUpdate({
        x: start.signW < 0 ? newX + newW : newX,
        y: start.signH < 0 ? newY + newH : newY,
        w: newW * start.signW,
        h: newH * start.signH,
      });
    };

    const onUp = () => {
      setDragging(null);
      onDragEnd?.();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const w = Math.abs(object.w || 100);
  const h = Math.abs(object.h || 60);

  return (
    <>
      {handles.map((handle) => {
        const x = handle.x === 0 ? 0 : handle.x === 1 ? w : w / 2;
        const y = handle.y === 0 ? 0 : handle.y === 1 ? h : h / 2;
        const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
        const visibleSize = (coarse ? 7 : 5) / Math.max(zoom, 0.1);
        const hitSize = (coarse ? 28 : 16) / Math.max(zoom, 0.1);

        return (
          <div
            key={handle.name}
            data-resize-handle={handle.name}
            onPointerDown={(e) => handleStart(e, handle.name)}
            style={{
              position: "absolute",
              left: x - hitSize / 2,
              top: y - hitSize / 2,
              width: hitSize,
              height: hitSize,
              background: "transparent",
              cursor: handle.cursor,
              zIndex: 100,
              pointerEvents: "auto",
              display: "grid",
              placeItems: "center",
            }}
          >
            <span aria-hidden="true" style={{
              width: visibleSize,
              height: visibleSize,
              borderRadius: Math.max(1, 1.5 / Math.max(zoom, 0.1)),
              background: dragging === handle.name ? "#7c3aed" : "white",
              border: `${1 / Math.max(zoom, 0.1)}px solid #7c3aed`,
              boxShadow: `0 ${1 / Math.max(zoom, 0.1)}px ${3 / Math.max(zoom, 0.1)}px rgba(0,0,0,0.14)`,
              pointerEvents: "none",
            }} />
          </div>
        );
      })}
    </>
  );
}
