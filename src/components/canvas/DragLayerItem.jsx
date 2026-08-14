import React from "react";

/**
 * Zero-size positioned wrapper around a canvas object.
 *
 * Children keep their absolute left/top coordinates (the wrapper sits at the
 * layer origin), which lets an active drag move the object with a GPU-friendly
 * translate3d on this node instead of re-rendering the board on every frame.
 */
export default function DragLayerItem({ registry, id, children, onPointerDownCapture }) {
  return (
    <div
      data-canvas-object={id}
      data-canvas-obj={id}
      onPointerDownCapture={onPointerDownCapture}
      ref={(node) => { node ? registry.set(id, node) : registry.delete(id); }}
      style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, touchAction: "none", contain: "layout style" }}
    >
      {children}
    </div>
  );
}
