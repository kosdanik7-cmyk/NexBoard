import React, { useState, useMemo } from "react";
import { Eye, EyeOff, Lock, Unlock, Trash2, Layers, Search, Crosshair, StickyNote, Type, Pencil, FileText, Sheet, Shapes, Table2, ListChecks, CheckSquare, ChartNoAxesCombined, File, Image, Video, CalendarRange, Code2, PanelsTopLeft, Group, Presentation, Mic2, Box } from "lucide-react";

const typeLabel = { sticky: "Sticky Note", textbox: "Text Box", drawing: "Drawing", doc: "Document", sheet: "Spreadsheet", shape: "Shape", table: "Table", task: "Task", graph: "Graph", pdf: "PDF", image: "Image", video: "Video", checklist: "Checklist", timeline: "Timeline", code: "Code", widget: "Widget", group: "Group", frame: "Frame", voicenote: "Voice Note" };
const typeIcon = { sticky: StickyNote, textbox: Type, drawing: Pencil, doc: FileText, sheet: Sheet, shape: Shapes, table: Table2, task: CheckSquare, graph: ChartNoAxesCombined, pdf: File, image: Image, video: Video, checklist: ListChecks, timeline: CalendarRange, code: Code2, widget: PanelsTopLeft, group: Group, frame: Presentation, voicenote: Mic2 };

const FILTERS = [
  { id: "all", label: "All" },
  { id: "hidden", label: "Hidden" },
  { id: "locked", label: "Locked" },
  { id: "selected", label: "Selected" },
];

export default function CanvasSidebar({ objects, selectedIds, onSelectIds, onUpdateObject, onDeleteObject, onGoToObject }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("");
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  const types = useMemo(() => [...new Set(objects.map(o => o.type))].sort(), [objects]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return [...objects].reverse().filter(o => {
      if (typeFilter && o.type !== typeFilter) return false;
      if (filter === "hidden" && !o.hidden) return false;
      if (filter === "locked" && !o.locked) return false;
      if (filter === "selected" && !selectedIds.includes(o.id)) return false;
      if (q) {
        const label = `${o.title || ""} ${o.text || ""} ${typeLabel[o.type] || o.type}`.toLowerCase();
        if (!label.includes(q)) return false;
      }
      return true;
    });
  }, [objects, query, filter, typeFilter, selectedIds]);

  const commitRename = (obj) => {
    if (renameValue.trim() && renameValue.trim() !== obj.title) onUpdateObject(obj.id, { title: renameValue.trim() });
    setRenaming(null);
  };

  return (
    <div className="canvas-side-panel w-60 bg-white border-l border-gray-100 flex flex-col overflow-hidden flex-shrink-0">
      <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
        <Layers className="w-4 h-4 text-gray-500" />
        <span className="text-sm font-bold text-gray-700">Layers</span>
        <span className="ml-auto text-xs text-gray-400">{filtered.length}/{objects.length}</span>
      </div>

      {/* Search + filters */}
      <div className="px-3 pt-2 pb-1.5 border-b border-gray-50 space-y-1.5">
        <div className="relative">
          <Search className="w-3 h-3 text-gray-300 absolute left-2 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search layers…"
            className="w-full text-[10px] border border-gray-200 rounded-lg pl-6 pr-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-200" />
        </div>
        <div className="flex items-center gap-1">
          {FILTERS.map(f => (
            <button key={f.id} onClick={() => setFilter(f.id)}
              className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold transition-colors ${filter === f.id ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
              {f.label}
            </button>
          ))}
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
            className="ml-auto text-[8px] font-bold text-gray-500 border border-gray-200 rounded-lg px-1 py-0.5 bg-white max-w-[70px]">
            <option value="">Any type</option>
            {types.map(t => <option key={t} value={t}>{typeLabel[t] || t}</option>)}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {filtered.length === 0 ? (
          <div className="text-center py-8 px-4 text-gray-400 text-xs">
            {objects.length === 0 ? "No objects yet — add something from the toolbar." : "No layers match your search or filters."}
          </div>
        ) : (
          filtered.map(obj => {
            const isSelected = selectedIds.includes(obj.id);
            const TypeIcon = typeIcon[obj.type] || Box;
            return (
              <div
                key={obj.id}
                onClick={(e) => onSelectIds(e.shiftKey ? (isSelected ? selectedIds.filter(i => i !== obj.id) : [...selectedIds, obj.id]) : [obj.id])}
                onDoubleClick={() => { setRenaming(obj.id); setRenameValue(obj.title || ""); }}
                className={`flex items-center gap-2.5 px-4 py-2 cursor-pointer transition-colors group ${isSelected ? "bg-purple-50" : "hover:bg-gray-50"}`}
              >
                <TypeIcon className={`h-4 w-4 flex-none ${isSelected ? "text-purple-600" : "text-gray-400"}`} />
                <div className="flex-1 min-w-0">
                  {renaming === obj.id ? (
                    <input value={renameValue} autoFocus onChange={e => setRenameValue(e.target.value)}
                      onBlur={() => commitRename(obj)} onKeyDown={e => { if (e.key === "Enter") commitRename(obj); if (e.key === "Escape") setRenaming(null); }}
                      onClick={e => e.stopPropagation()}
                      className="w-full text-xs border border-purple-200 rounded px-1 py-0.5 focus:outline-none" />
                  ) : (
                    <p className={`text-xs font-medium truncate ${isSelected ? "text-purple-700" : "text-gray-700"}`}>
                      {obj.title || obj.text?.slice(0, 20) || typeLabel[obj.type] || "Object"}
                    </p>
                  )}
                  <p className="text-xs text-gray-400">{typeLabel[obj.type] || obj.type}</p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  {onGoToObject && obj.x != null && (
                    <button onClick={e => { e.stopPropagation(); onGoToObject(obj.id); }} className="p-1 rounded hover:bg-gray-100 text-gray-400" title="Focus on canvas">
                      <Crosshair className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    onClick={e => { e.stopPropagation(); onUpdateObject(obj.id, { hidden: !obj.hidden }); }}
                    className="p-1 rounded hover:bg-gray-100 text-gray-400"
                    title={obj.hidden ? "Show" : "Hide"}
                  >
                    {obj.hidden ? <EyeOff className="w-3 h-3 text-orange-400" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={e => { e.stopPropagation(); onUpdateObject(obj.id, { locked: !obj.locked }); }}
                    className="p-1 rounded hover:bg-gray-100 text-gray-400"
                    title={obj.locked ? "Unlock" : "Lock"}
                  >
                    {obj.locked ? <Lock className="w-3 h-3 text-blue-400" /> : <Unlock className="w-3 h-3" />}
                  </button>
                  {onDeleteObject && (
                    <button
                      onClick={e => { e.stopPropagation(); onDeleteObject(obj.id); }}
                      className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-400"
                      title="Delete"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      <p className="px-4 py-1.5 text-[8px] text-gray-300 border-t border-gray-50">Shift-click to multi-select · double-click to rename</p>
    </div>
  );
}
