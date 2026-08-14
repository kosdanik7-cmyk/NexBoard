import React from "react";
import { X, Tag, Filter } from "lucide-react";

const PRESET_TAGS = [
  { id: "todo", label: "To-Do", color: "#ef4444" },
  { id: "inprogress", label: "In Progress", color: "#f97316" },
  { id: "done", label: "Done", color: "#22c55e" },
  { id: "review", label: "Review", color: "#3b82f6" },
  { id: "blocked", label: "Blocked", color: "#dc2626" },
  { id: "idea", label: "Idea", color: "#8b5cf6" },
  { id: "high", label: "High Priority", color: "#f59e0b" },
  { id: "low", label: "Low Priority", color: "#94a3b8" },
];

export default function TagPanel({ objects, selectedIds, onUpdateObject, onClose, activeTagFilter, onTagFilterChange }) {
  const selectedObjects = objects.filter(o => selectedIds.includes(o.id));

  const assignTag = (tag) => {
    if (selectedObjects.length === 0) return;
    selectedObjects.forEach(obj => {
      const tags = obj.tags || [];
      const exists = tags.find(t => t.id === tag.id);
      onUpdateObject(obj.id, { tags: exists ? tags.filter(t => t.id !== tag.id) : [...tags, tag] });
    });
  };

  const hasTag = (tag) => selectedObjects.length > 0 && selectedObjects.every(o => (o.tags || []).find(t => t.id === tag.id));
  const someHasTag = (tag) => selectedObjects.some(o => (o.tags || []).find(t => t.id === tag.id));

  // Collect all unique tags used in the canvas
  const allUsedTags = [];
  const seen = new Set();
  objects.forEach(o => (o.tags || []).forEach(t => {
    if (!seen.has(t.id)) { seen.add(t.id); allUsedTags.push(t); }
  }));

  // Tag counts
  const tagCounts = {};
  objects.forEach(o => (o.tags || []).forEach(t => {
    tagCounts[t.id] = (tagCounts[t.id] || 0) + 1;
  }));

  return (
    <div className="canvas-side-panel w-60 flex flex-col bg-white border-l border-gray-100 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0" style={{ background: "linear-gradient(to right, #fff8f0, #fdf4ff)" }}>
        <div className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-orange-400" />
          <span className="text-sm font-bold text-gray-800">Labels & Tags</span>
        </div>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 min-h-0">
        {/* Filter section */}
        {allUsedTags.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Filter className="w-3 h-3 text-gray-400" />
              <p className="text-xs font-bold text-gray-400 uppercase">Filter Board</p>
            </div>
            <div className="space-y-1">
              <button
                onClick={() => onTagFilterChange(null)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-all ${!activeTagFilter ? "bg-gray-100 font-semibold text-gray-800" : "text-gray-500 hover:bg-gray-50"}`}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-gray-300 flex-shrink-0" />
                Show All
                <span className="ml-auto text-gray-400 font-normal">{objects.length}</span>
              </button>
              {allUsedTags.map(tag => (
                <button
                  key={tag.id}
                  onClick={() => onTagFilterChange(activeTagFilter?.id === tag.id ? null : tag)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-all ${activeTagFilter?.id === tag.id ? "bg-gray-100 font-semibold text-gray-800" : "text-gray-600 hover:bg-gray-50"}`}
                >
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: tag.color }} />
                  {tag.label}
                  <span className="ml-auto text-gray-400 font-normal">{tagCounts[tag.id] || 0}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Assign to selection */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-2">
            {selectedIds.length > 0 ? `Assign Tag (${selectedIds.length} selected)` : "Tags"}
          </p>
          {selectedIds.length === 0 ? (
            <p className="text-xs text-gray-400 bg-gray-50 rounded-xl p-3 leading-relaxed">
              Select objects on the canvas to assign tags to them.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {PRESET_TAGS.map(tag => {
                const active = hasTag(tag);
                const partial = !active && someHasTag(tag);
                return (
                  <button
                    key={tag.id}
                    onClick={() => assignTag(tag)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-all hover:scale-105 ${active ? "text-white shadow-sm" : partial ? "text-gray-700 border-2" : "text-gray-600 border border-gray-200 hover:border-gray-300 bg-gray-50"}`}
                    style={active ? { background: tag.color } : partial ? { borderColor: tag.color } : {}}
                  >
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: active ? "rgba(255,255,255,0.7)" : tag.color }} />
                    {tag.label}
                    {active && <span className="text-white/70">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
