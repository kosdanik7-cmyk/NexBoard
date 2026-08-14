import React from "react";
import { Flag, Calendar, Maximize2, CheckCircle2, Circle } from "lucide-react";

export const TASK_STATUSES = {
  not_started: { label: "Not started", bg: "#f1f5f9", text: "#64748b" },
  in_progress: { label: "In progress", bg: "#dbeafe", text: "#2563eb" },
  blocked:     { label: "Blocked", bg: "#fee2e2", text: "#dc2626" },
  in_review:   { label: "In review", bg: "#fef3c7", text: "#d97706" },
  complete:    { label: "Complete", bg: "#dcfce7", text: "#16a34a" },
};
const STATUS_ORDER = ["not_started", "in_progress", "blocked", "in_review", "complete"];
export const TASK_PRIORITIES = { urgent: "#dc2626", high: "#f97316", normal: "#3b82f6", low: "#94a3b8" };

export default function TaskObject({ object, selected, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd, onOpenDetails }) {
  const status = TASK_STATUSES[object.status] || TASK_STATUSES.not_started;
  const priColor = TASK_PRIORITIES[object.priority] || TASK_PRIORITIES.normal;
  const isDone = object.status === "complete";
  const completion = isDone ? 100 : Math.max(0, Math.min(100, object.completion || 0));
  const overdue = object.due_date && !isDone && new Date(object.due_date + "T23:59:59") < new Date();

  const handlePointerDown = (e) => {
    if (locked) return;
    if (e.target.closest("button") || e.target.tagName === "INPUT") return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    let lastX = e.clientX, lastY = e.clientY, curX = object.x, curY = object.y;
    let moved = false;
    const onMove = (mv) => {
      const dx = (mv.clientX - lastX) / zoom, dy = (mv.clientY - lastY) / zoom;
      lastX = mv.clientX; lastY = mv.clientY; curX += dx; curY += dy;
      if (!moved && (Math.abs(dx) > 0 || Math.abs(dy) > 0)) { moved = true; onDragStart?.(); }
      onUpdate({ x: curX, y: curY });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) onDragEnd?.();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const cycleStatus = (e) => {
    e.stopPropagation();
    if (locked) return;
    const idx = STATUS_ORDER.indexOf(object.status || "not_started");
    const nextStatus = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
    onUpdate({ status: nextStatus, completed: nextStatus === "complete", ...(nextStatus === "complete" ? { completion: 100 } : {}) });
  };

  const toggleComplete = (e) => {
    e.stopPropagation();
    if (locked) return;
    if (isDone) onUpdate({ status: "not_started", completed: false });
    else onUpdate({ status: "complete", completed: true, completion: 100 });
  };

  const initials = (object.assignee || "").split(/[@\s.]/).filter(Boolean).slice(0, 2).map(s => s[0]?.toUpperCase()).join("");

  return (
    <div
      onClick={e => { e.stopPropagation(); onSelect(); }}
      onPointerDown={handlePointerDown}
      onDoubleClick={e => { e.stopPropagation(); onOpenDetails?.(object.id); }}
      style={{
        position: "absolute", left: object.x, top: object.y, width: object.w || 260, height: object.h || 150,
        zIndex: selected ? 20 : 5, borderRadius: 14, background: "white",
        border: "1px solid #e5e7eb", borderLeft: `4px solid ${priColor}`,
        boxShadow: selected ? "0 0 0 2px #7c3aed, 0 12px 32px rgba(0,0,0,0.12)" : "0 6px 20px rgba(0,0,0,0.08)",
        display: "flex", flexDirection: "column", overflow: "hidden",
        cursor: locked ? "default" : "grab",
        animation: "docExpand 0.18s cubic-bezier(0.34,1.56,0.64,1)",
        opacity: isDone ? 0.85 : 1,
      }}
    >
      <div className="flex items-center gap-1.5 px-3 pt-2.5 flex-shrink-0">
        <Flag className="w-3 h-3 flex-shrink-0" style={{ color: priColor }} />
        <button onClick={cycleStatus} title="Click to change status"
          className="text-[9px] font-bold px-2 py-0.5 rounded-full transition-transform hover:scale-105"
          style={{ background: status.bg, color: status.text }}>
          {status.label}
        </button>
        <div className="flex-1" />
        <button onClick={e => { e.stopPropagation(); onOpenDetails?.(object.id); }} title="Open task details"
          className="p-1 rounded-lg text-gray-300 hover:text-gray-600 hover:bg-gray-50 transition-colors">
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>

      <div className="flex-1 px-3 py-1.5 min-h-0 overflow-hidden">
        <p className={`text-sm font-semibold leading-snug text-gray-800 ${isDone ? "line-through text-gray-400" : ""}`}
          style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {object.title || "Untitled task"}
        </p>
        {(object.subtasks || []).length > 0 && (
          <p className="text-[10px] text-gray-400 mt-1">
            {(object.subtasks || []).filter(s => s.done).length}/{(object.subtasks || []).length} subtasks
          </p>
        )}
      </div>

      <div className="px-3 pb-2.5 flex-shrink-0">
        <div className="h-1 bg-gray-100 rounded-full overflow-hidden mb-2">
          <div className="h-full rounded-full transition-all duration-300"
            style={{ width: `${completion}%`, background: isDone ? "#22c55e" : "#7c3aed" }} />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={toggleComplete} title={isDone ? "Mark incomplete" : "Mark complete"}
            className={`transition-colors ${isDone ? "text-green-500" : "text-gray-300 hover:text-green-500"}`}>
            {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
          </button>
          {object.due_date && (
            <span className={`flex items-center gap-1 text-[10px] font-medium ${overdue ? "text-red-500" : "text-gray-400"}`}>
              <Calendar className="w-3 h-3" />
              {new Date(object.due_date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </span>
          )}
          <div className="flex-1" />
          {initials && (
            <span title={object.assignee}
              className="w-5 h-5 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-white text-[8px] font-bold flex items-center justify-center flex-shrink-0">
              {initials}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
