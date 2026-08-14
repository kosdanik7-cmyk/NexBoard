import React, { useState, useEffect } from "react";
import { X, RotateCcw, Keyboard, AlertTriangle } from "lucide-react";

export const DEFAULT_SHORTCUTS = [
  { id: "select",    label: "Select tool",        default: "v", category: "Tools" },
  { id: "hand",      label: "Pan / Hand",          default: "h", category: "Tools" },
  { id: "pencil",    label: "Pencil",              default: "p", category: "Tools" },
  { id: "pen",       label: "Pen",                 default: "b", category: "Tools" },
  { id: "marker",    label: "Marker",              default: "m", category: "Tools" },
  { id: "highlighter", label: "Highlighter",       default: "i", category: "Tools" },
  { id: "eraser",    label: "Eraser",              default: "e", category: "Tools" },
  { id: "rect",      label: "Rectangle",           default: "r", category: "Tools" },
  { id: "ellipse",   label: "Ellipse",             default: "o", category: "Tools" },
  { id: "line",      label: "Line",                default: "l", category: "Tools" },
  { id: "arrow",     label: "Arrow",               default: "a", category: "Tools" },
  { id: "addSticky", label: "Add sticky note",     default: "s", category: "Objects" },
  { id: "addText",   label: "Add text box",        default: "t", category: "Objects" },
  { id: "save",      label: "Save",                default: "ctrl+s", category: "Actions" },
  { id: "delete",    label: "Delete selected",     default: "del", category: "Actions" },
  { id: "escape",    label: "Deselect / Cancel",   default: "esc", category: "Actions" },
  { id: "group",     label: "Group selection",     default: "ctrl+g", category: "Actions" },
  { id: "zoomFit",   label: "Zoom to fit",         default: "ctrl+0", category: "Actions" },
];

// Fixed editing shortcuts — always active, shown for reference (not remappable)
export const FIXED_SHORTCUTS = [
  { label: "Undo",            keys: "ctrl+z" },
  { label: "Redo",            keys: "ctrl+shift+z" },
  { label: "Copy",            keys: "ctrl+c" },
  { label: "Paste",           keys: "ctrl+v" },
  { label: "Cut",             keys: "ctrl+x" },
  { label: "Duplicate",       keys: "ctrl+d" },
  { label: "Select all",      keys: "ctrl+a" },
];

export const STORAGE_KEY = "nexboard_shortcuts_v2";

export function loadShortcuts() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return DEFAULT_SHORTCUTS.map(s => ({ ...s, current: saved[s.id] ?? s.default }));
  } catch {
    return DEFAULT_SHORTCUTS.map(s => ({ ...s, current: s.default }));
  }
}

export function saveShortcuts(shortcuts) {
  const saved = {};
  shortcuts.forEach(s => { if (s.current !== s.default) saved[s.id] = s.current; });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  // Emit event so Canvas can pick up the new bindings
  window.dispatchEvent(new CustomEvent("shortcutsUpdated", { detail: shortcuts }));
}

export default function ShortcutsPanel({ onClose }) {
  const [shortcuts, setShortcuts] = useState(loadShortcuts);
  const [editingId, setEditingId] = useState(null);
  const [conflict, setConflict] = useState(null); // { key, existingLabel }

  const startRemap = (id) => {
    setEditingId(id);
    setConflict(null);
  };

  useEffect(() => {
    if (!editingId) return;
    const handler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      let key = e.key.toLowerCase();
      if (key === "escape") { setEditingId(null); setConflict(null); return; }
      if (key === "backspace" || key === "delete") key = "del";

      const mods = [];
      if (e.ctrlKey || e.metaKey) mods.push("ctrl");
      if (e.shiftKey) mods.push("shift");
      if (e.altKey) mods.push("alt");
      if (mods.length && !["ctrl", "shift", "alt", "meta", "control"].includes(key)) {
        key = [...mods, key].join("+");
      } else if (mods.length) {
        return; // modifier only — wait for a full combo
      }

      // Check for conflict
      const existing = shortcuts.find(s => s.id !== editingId && s.current === key);
      if (existing) {
        setConflict({ key, existingLabel: existing.label });
        return;
      }

      setShortcuts(prev => {
        const updated = prev.map(s => s.id === editingId ? { ...s, current: key } : s);
        saveShortcuts(updated);
        return updated;
      });
      setEditingId(null);
      setConflict(null);
    };
    window.addEventListener("keydown", handler, { capture: true });
    return () => window.removeEventListener("keydown", handler, { capture: true });
  }, [editingId, shortcuts]);

  const resetAll = () => {
    const reset = DEFAULT_SHORTCUTS.map(s => ({ ...s, current: s.default }));
    localStorage.removeItem(STORAGE_KEY);
    saveShortcuts(reset);
    setShortcuts(reset);
  };

  const categories = [...new Set(DEFAULT_SHORTCUTS.map(s => s.category))];

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden"
        style={{ maxHeight: "85vh", display: "flex", flexDirection: "column" }}
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-purple-600" />
            <h2 className="text-sm font-bold text-gray-900">Keyboard Shortcuts</h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={resetAll}
              className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700 px-2 py-1.5 rounded-lg hover:bg-gray-100 transition-colors">
              <RotateCcw className="w-3 h-3" /> Reset all
            </button>
            <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-4">

          {/* Editing status banner */}
          {editingId && !conflict && (
            <div className="bg-purple-50 border border-purple-200 rounded-xl px-4 py-3 text-sm text-purple-700 font-semibold text-center">
              Press any key to assign — <kbd className="bg-purple-100 px-1.5 py-0.5 rounded text-xs">Esc</kbd> to cancel
            </div>
          )}

          {/* Conflict warning */}
          {conflict && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-amber-800">Key already in use</p>
                <p className="text-xs text-amber-600 mt-0.5">
                  <kbd className="bg-amber-100 px-1.5 py-0.5 rounded font-mono">{conflict.key}</kbd>
                  {" "}is already assigned to <strong>{conflict.existingLabel}</strong>. Press a different key.
                </p>
              </div>
              <button onClick={() => setConflict(null)} className="text-amber-400 hover:text-amber-600">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {categories.map(cat => (
            <div key={cat}>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">{cat}</p>
              <div className="space-y-0.5">
                {shortcuts.filter(s => s.category === cat).map(s => {
                  const isEditing = editingId === s.id;
                  const isModified = s.current !== s.default;
                  return (
                    <div key={s.id}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${isEditing ? "bg-purple-50" : "hover:bg-gray-50"}`}>
                      <span className="text-sm text-gray-700">{s.label}</span>
                      <div className="flex items-center gap-2">
                        {isModified && (
                          <span className="text-[9px] text-gray-400 font-mono">was {s.default}</span>
                        )}
                        <button
                          onClick={() => isEditing ? setEditingId(null) : startRemap(s.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all min-w-[64px] text-center
                            ${isEditing
                              ? "bg-purple-600 text-white ring-2 ring-purple-300"
                              : isModified
                                ? "bg-amber-100 text-amber-700 border border-amber-200 hover:bg-amber-200"
                                : "bg-gray-100 text-gray-600 hover:bg-purple-100 hover:text-purple-700"
                            }`}
                        >
                          {isEditing ? "…" : s.current}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Fixed editing shortcuts (always active) */}
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Editing (fixed)</p>
            <div className="space-y-0.5">
              {FIXED_SHORTCUTS.map(s => (
                <div key={s.label} className="flex items-center justify-between px-3 py-2 rounded-xl">
                  <span className="text-sm text-gray-700">{s.label}</span>
                  <span className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-gray-100 text-gray-600 min-w-[64px] text-center">
                    {s.keys}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-gray-100 text-center flex-shrink-0">
          <p className="text-xs text-gray-400">Click any shortcut to remap it · Editing shortcuts are always active</p>
        </div>
      </div>
    </div>
  );
}