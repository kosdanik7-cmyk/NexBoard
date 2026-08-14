import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, BookMarked, Plus, Trash2, Save } from "lucide-react";

export default function AssetTemplates({ objects, selectedIds, onAddObjects, pan, zoom, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [templateName, setTemplateName] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => { loadTemplates(); }, []);

  const loadTemplates = async () => {
    setError("");
    try { const tpls = await base44.entities.AssetTemplate.list("-created_date", 50); setTemplates(tpls || []); }
    catch (failure) { setTemplates([]); setError(failure?.message || "Saved templates could not be loaded."); }
    finally { setLoading(false); }
  };

  const saveTemplate = async () => {
    if (!templateName.trim() || selectedIds.length === 0) return;
    setSaving(true);
    setError("");
    const selectedObjects = objects.filter(o => selectedIds.includes(o.id));
    const minX = Math.min(...selectedObjects.filter(o => o.x != null).map(o => o.x));
    const minY = Math.min(...selectedObjects.filter(o => o.y != null).map(o => o.y));
    const normalized = selectedObjects.map(o => ({
      ...o,
      x: o.x != null ? o.x - minX : o.x,
      y: o.y != null ? o.y - minY : o.y,
    }));
    const types = [...new Set(normalized.map(o => o.type))].join(", ");
    try {
      const owner = await base44.auth.me();
      await base44.entities.AssetTemplate.create({ name: templateName.trim(), objects: JSON.stringify(normalized), preview_type: types, owner_email: owner?.email || "" });
      setTemplateName("");
      await loadTemplates();
    } catch (failure) { setError(failure?.message || "The template could not be saved."); }
    finally { setSaving(false); }
  };

  const addToCanvas = (tpl) => {
    try {
      const tplObjects = JSON.parse(tpl.objects || "[]");
      const cx = (-pan.x + 400) / zoom;
      const cy = (-pan.y + 300) / zoom;
      tplObjects.forEach(o => {
        onAddObjects({
          ...o,
          id: Date.now().toString() + Math.random().toString(36).slice(2),
          x: (o.x || 0) + cx,
          y: (o.y || 0) + cy,
        });
      });
    } catch (e) { console.warn("Template add error", e); }
  };

  const deleteTemplate = async (id) => {
    setError("");
    try { await base44.entities.AssetTemplate.delete(id); setTemplates(t => t.filter(x => x.id !== id)); }
    catch (failure) { setError(failure?.message || "The template could not be deleted."); }
  };

  const objCount = (tpl) => {
    try { return JSON.parse(tpl.objects || "[]").length; } catch { return 0; }
  };

  return (
    <div className="canvas-side-panel w-64 flex flex-col bg-white border-l border-gray-100 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0" style={{ background: "linear-gradient(to right, #f0f4ff, #f5f0ff)" }}>
        <div className="flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-bold text-gray-800">Templates</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close templates" className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 min-h-0">
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">{error}</div>}
        {/* Save selection */}
        {selectedIds.length > 0 ? (
          <div className="bg-indigo-50 rounded-xl p-3 border border-indigo-100">
            <div className="flex items-center gap-1.5 mb-2">
              <Save className="w-3.5 h-3.5 text-indigo-500" />
              <p className="text-xs font-semibold text-indigo-700">Save {selectedIds.length} selected as template</p>
            </div>
            <input
              value={templateName}
              onChange={e => setTemplateName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") saveTemplate(); }}
              placeholder="Template name..."
              className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-300 mb-2"
            />
            <button
              onClick={saveTemplate}
              disabled={!templateName.trim() || saving}
              className="w-full py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50 transition-all hover:shadow-md"
              style={{ background: "linear-gradient(135deg, #4f46e5, #7c3aed)" }}
            >
              {saving ? "Saving..." : "Save Template"}
            </button>
          </div>
        ) : (
          <div className="bg-gray-50 rounded-xl p-3 text-xs text-gray-400 text-center">
            Select objects on the canvas to save them as a reusable template.
          </div>
        )}

        {/* Templates list */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-2">Saved Templates</p>
          {loading ? (
            <div className="space-y-2">
              {[1,2,3].map(i => <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />)}
            </div>
          ) : templates.length === 0 ? (
            <div className="text-center py-8">
              <BookMarked className="w-8 h-8 text-gray-200 mx-auto mb-2" />
              <p className="text-xs text-gray-400 leading-relaxed">No templates yet.<br />Select objects and save!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {templates.map(tpl => (
                <div key={tpl.id} className="group flex items-center gap-2 bg-gray-50 hover:bg-indigo-50 rounded-xl px-3 py-2.5 transition-all border border-transparent hover:border-indigo-100">
                  <div className="w-9 h-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center flex-shrink-0">
                    <BookMarked className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-700 truncate">{tpl.name}</p>
                    <p className="text-[10px] text-gray-400">{objCount(tpl)} obj · {tpl.preview_type || "mixed"}</p>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => addToCanvas(tpl)} className="p-1.5 rounded-lg bg-indigo-100 text-indigo-600 hover:bg-indigo-200 transition-colors" title="Add to canvas">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => deleteTemplate(tpl.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
