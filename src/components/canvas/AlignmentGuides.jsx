import React from "react";

// guides: [{x1,y1,x2,y2, axis}]
export default function AlignmentGuides({ guides, zoom }) {
  if (!guides || guides.length === 0) return null;
  return (
    <svg
      className="absolute pointer-events-none overflow-visible"
      style={{ position: "absolute", left: 0, top: 0, width: 1, height: 1, overflow: "visible", zIndex: 100 }}
    >
      {guides.map((g, i) => (
        <line
          key={i}
          x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}
          stroke="#06b6d4"
          strokeWidth={1 / zoom}
          strokeDasharray={`${4 / zoom} ${2 / zoom}`}
          opacity={0.9}
        />
      ))}
    </svg>
  );
}