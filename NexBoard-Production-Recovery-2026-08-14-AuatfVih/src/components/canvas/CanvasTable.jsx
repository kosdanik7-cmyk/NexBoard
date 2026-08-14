import React from "react";
import { X } from "lucide-react";

export default function CanvasTable({ object, selected, onSelect, onUpdate, onDelete, zoom, locked }) {
  const handleMouseDown = (e) => {
    if (locked) return;
    if (e.target.tagName === "INPUT" || e.target.closest("button")) return;
    e.stopPropagation();
    onSelect();
    const startX = e.clientX / zoom - object.x;
    const startY = e.clientY / zoom - object.y;
    const onMove = (mv) => onUpdate({ x: mv.clientX / zoom - startX, y: mv.clientY / zoom - startY });
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleResize = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX, startY = e.clientY;
    const startW = object.w, startH = object.h;
    const onMove = (mv) => onUpdate({
      w: Math.max(120, startW + (mv.clientX - startX) / zoom),
      h: Math.max(60, startH + (mv.clientY - startY) / zoom),
    });
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const tableRows = object.tableRows || [[""]];
  const numCols = tableRows[0]?.length || 1;
  const colW = Math.max(60, (object.w - 8) / numCols);

  return (
    <div
      onMouseDown={handleMouseDown}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      style={{
        position: "absolute",
        left: object.x, top: object.y,
        width: object.w, height: object.h,
        zIndex: selected ? 10 : 2,
        borderRadius: "10px",
        overflow: "hidden",
        boxShadow: selected ? "0 0 0 2px #7c3aed, 0 8px 24px rgba(0,0,0,0.1)" : "0 2px 12px rgba(0,0,0,0.08)",
        border: "1px solid #e5e7eb",
        background: "white",
        cursor: locked ? "not-allowed" : "grab",
      }}
    >
      {selected && !locked && (
        <button
          onMouseDown={e => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="absolute -top-3 -right-3 z-20 w-6 h-6 bg-white rounded-full border border-gray-200 shadow flex items-center justify-center hover:bg-red-50 text-red-400"
        >
          <X className="w-3 h-3" />
        </button>
      )}
      <table className="w-full h-full border-collapse text-xs" style={{ tableLayout: "fixed" }}>
        <tbody>
          {tableRows.map((row, ri) => (
            <tr key={ri} style={{ height: `${100 / tableRows.length}%` }}>
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  className={`border border-gray-200 px-2 py-1 text-gray-700 overflow-hidden ${ri === 0 ? "bg-gray-50 font-semibold" : ""}`}
                  style={{ width: colW, maxWidth: colW, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {selected && !locked && (
        <div onMouseDown={handleResize} className="absolute bottom-0 right-0 w-5 h-5 cursor-se-resize flex items-end justify-end p-1">
          <div className="w-2 h-2 border-r-2 border-b-2 border-gray-400 rounded-br" />
        </div>
      )}
    </div>
  );
}