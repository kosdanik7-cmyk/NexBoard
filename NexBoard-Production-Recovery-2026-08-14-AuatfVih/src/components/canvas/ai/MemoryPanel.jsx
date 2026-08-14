import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { X, Pin, Trash2, Pencil, Plus, Brain, Loader, Check } from "lucide-react";

export default function MemoryPanel({ userEmail, projectId, onClose, onChanged }) {
  const [tab, setTab] = useState("project"); // project | global
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = tab === "project"
        ? { user_email: userEmail, project_id: projectId }
        : { user_email: userEmail, scope: "global" };
      const recs = await base44.entities.AIMemory.filter(query);
      setMemories([...(recs || [])].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)));
    } catch {
      setMemories([]);
      setError("AI memories could not be loaded. Check your connection and retry by reopening this panel.");
    }
    setLoading(false);
  }, [tab, userEmail, projectId]);

  useEffect(() => { load(); }, [load]);

  const notify = () => onChanged?.();

  const add = async () => {
    if (!newContent.trim()) return;
    setError("");
    try {
      await base44.entities.AIMemory.create({ user_email: userEmail, scope: tab === "global" ? "global" : "project", project_id: tab === "global" ? "" : projectId, content: newContent.trim(), pinned: false });
      setNewContent("");
      await load(); notify();
    } catch (failure) { setError(failure?.message || "The memory could not be saved."); }
  };

  const togglePin = async (m) => {
    setError("");
    try { await base44.entities.AIMemory.update(m.id, { pinned: !m.pinned }); await load(); notify(); }
    catch (failure) { setError(failure?.message || "The memory pin could not be updated."); }
  };

  const remove = async (m) => {
    setError("");
    try { await base44.entities.AIMemory.delete(m.id); await load(); notify(); }
    catch (failure) { setError(failure?.message || "The memory could not be removed."); }
  };

  const toggleScope = async (m) => {
    const toGlobal = m.scope !== "global";
    setError("");
    try { await base44.entities.AIMemory.update(m.id, { scope: toGlobal ? "global" : "project", project_id: toGlobal ? "" : projectId }); await load(); notify(); }
    catch (failure) { setError(failure?.message || "The memory scope could not be changed."); }
  };

  const saveEdit = async () => {
    if (editingId && editText.trim()) {
      try { await base44.entities.AIMemory.update(editingId, { content: editText.trim() }); }
      catch (failure) { setError(failure?.message || "The memory edit could not be saved."); return; }
    }
    setEditingId(null);
    load(); notify();
  };

  const clearAll = async () => {
    setError("");
    try {
      for (const m of memories) await base44.entities.AIMemory.delete(m.id);
      setConfirmClear(false);
      await load(); notify();
    } catch (failure) { setError(failure?.message || "Not every memory could be deleted. The list has been refreshed."); await load(); }
  };

  return (
    <div className="absolute inset-0 z-20 bg-white flex flex-col" style={{ animation: "vSlideIn 0.2s ease" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-indigo-500" />
          <p className="text-sm font-bold text-gray-800">AI Memory</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close AI memory" className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {error && <div role="alert" className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">{error}</div>}

      {/* Tabs */}
      <div className="flex gap-1 px-4 pt-3 flex-shrink-0">
        {[{ id: "project", label: "This project" }, { id: "global", label: "All projects" }].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${tab === t.id ? "bg-indigo-50 text-indigo-700 border border-indigo-200" : "text-gray-500 hover:bg-gray-50 border border-transparent"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Add */}
      <div className="px-4 pt-3 flex gap-2 flex-shrink-0">
        <input
          value={newContent}
          onChange={e => setNewContent(e.target.value)}
          onKeyDown={e => e.key === "Enter" && add()}
          placeholder={tab === "project" ? "Remember something about this project…" : "Remember a general preference…"}
          className="flex-1 px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300"
        />
        <button onClick={add} disabled={!newContent.trim()}
          className="px-3 rounded-xl bg-indigo-600 text-white disabled:opacity-40 hover:bg-indigo-700 transition-colors">
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {loading ? (
          <div className="flex justify-center py-8"><Loader className="w-5 h-5 text-indigo-400 animate-spin" /></div>
        ) : memories.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-8">
            No memories yet. Ask Valentara to remember something, or add one above.
          </p>
        ) : memories.map(m => (
          <div key={m.id} className={`p-3 rounded-xl border ${m.pinned ? "border-indigo-200 bg-indigo-50/50" : "border-gray-100 bg-gray-50/60"}`}>
            {editingId === m.id ? (
              <div>
                <textarea value={editText} onChange={e => setEditText(e.target.value)} rows={2}
                  className="w-full px-2 py-1.5 text-xs border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none" autoFocus />
                <div className="flex gap-1.5 mt-1.5">
                  <button onClick={saveEdit} className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Save</button>
                  <button onClick={() => setEditingId(null)} className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-500 text-[10px] font-semibold">Cancel</button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs text-gray-700 leading-relaxed">{m.content}</p>
                <div className="flex items-center gap-1 mt-2">
                  <button onClick={() => toggleScope(m)} title="Toggle project / all projects"
                    className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-white border border-gray-200 text-gray-500 hover:border-indigo-300 hover:text-indigo-600 transition-colors">
                    {m.scope === "global" ? "All projects" : "This project"}
                  </button>
                  <div className="flex-1" />
                  <button onClick={() => togglePin(m)} title={m.pinned ? "Unpin" : "Pin"}
                    className={`p-1 rounded-lg transition-colors ${m.pinned ? "text-indigo-600" : "text-gray-300 hover:text-gray-500"}`}>
                    <Pin className="w-3 h-3" />
                  </button>
                  <button onClick={() => { setEditingId(m.id); setEditText(m.content); }} title="Edit"
                    className="p-1 rounded-lg text-gray-300 hover:text-gray-600 transition-colors">
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button onClick={() => remove(m)} title="Remove"
                    className="p-1 rounded-lg text-gray-300 hover:text-red-500 transition-colors">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Clear all */}
      {memories.length > 0 && (
        <div className="px-4 py-3 border-t border-gray-100 flex-shrink-0">
          {confirmClear ? (
            <div className="flex items-center gap-2">
              <p className="text-[11px] text-red-600 font-semibold flex-1">Delete all {tab === "project" ? "project" : "cross-project"} memories?</p>
              <button onClick={clearAll} className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-[10px] font-semibold">Delete</button>
              <button onClick={() => setConfirmClear(false)} className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-500 text-[10px] font-semibold">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="text-[11px] text-gray-400 hover:text-red-500 transition-colors">
              Clear {tab === "project" ? "project" : "cross-project"} memory
            </button>
          )}
        </div>
      )}
    </div>
  );
}
