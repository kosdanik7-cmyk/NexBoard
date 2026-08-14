import React from "react";

const POSITIONS = {
  "top-left": { top: 72, left: 84 },
  "top-right": { top: 72, right: 16 },
  "bottom-left": { bottom: 56, left: 84 },
  "bottom-right": { bottom: 56, right: 16 },
  "center": { top: "50%", left: "50%", transform: "translate(-50%,-50%)" },
};

// Non-interactive branding watermark rendered above the canvas / presentation.
// context: "canvas" | "presentation" — each can be toggled independently.
export default function WatermarkOverlay({ watermark, context = "canvas" }) {
  if (!watermark?.enabled) return null;
  const contexts = watermark.contexts || { canvas: true, presentation: true, export: true, guest: true };
  if (!contexts[context]) return null;
  if (!watermark.text && !watermark.imageUrl) return null;

  const pos = POSITIONS[watermark.position] || POSITIONS["bottom-right"];
  const size = watermark.size || 1;

  return (
    <div className="absolute z-[45] pointer-events-none select-none" style={{ ...pos, opacity: watermark.opacity ?? 0.35 }}>
      {watermark.imageUrl ? (
        <img src={watermark.imageUrl} alt="watermark" style={{ height: 36 * size }} className="object-contain" />
      ) : (
        <p className="font-bold text-gray-500 tracking-wide" style={{ fontSize: 14 * size }}>{watermark.text}</p>
      )}
    </div>
  );
}
