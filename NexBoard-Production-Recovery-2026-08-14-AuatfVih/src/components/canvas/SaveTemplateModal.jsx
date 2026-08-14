import React, { useState } from "react";
import { X, Bookmark, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { backendConfig } from "@/api/backend/config";
import { templateClient } from "@/api/backend/templateClient";

export default function SaveTemplateModal({ projectId, objects, onClose }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [visibility, setVisibility] = useState("personal");

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    // Normalize objects: strip IDs so they get fresh ones on creation
    const normalized = objects
      .filter(o => o.type !== "drawing") // skip freehand strokes (too large)
      .map(({ id: _id, ...rest }) => rest);
    try {
      if (backendConfig.provider === "nexboard" && projectId) {
        await templateClient.createFromProject(projectId, { name: name.trim(), visibility, category: "general", objectIds: objects.map((object) => object.id).filter(Boolean), variables: [] });
      } else {
        await base44.entities.AssetTemplate.create({ name: name.trim(), objects: JSON.stringify(normalized), owner_email: (await base44.auth.me().catch(() => null))?.email || "", preview_type: objects[0]?.type || "blank" });
      }
      setSaved(true);
      setTimeout(onClose, 1000);
    } catch (saveError) { setError(saveError?.message || "The template could not be saved."); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl p-6 w-80" style={{ animation: "scaleIn 0.18s ease" }}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}>
              <Bookmark className="w-4 h-4 text-white" />
            </div>
            <h2 className="font-bold text-gray-900">Save as Template</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          Save the current canvas layout ({objects.filter(o => o.type !== "drawing").length} objects) as a reusable template.
        </p>
        <input
          autoFocus
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSave()}
          placeholder="Template name…"
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-400 mb-4"
        />
        {backendConfig.provider === "nexboard" && <label className="mb-4 block text-[10px] font-bold uppercase tracking-wide text-gray-400">Visibility<select value={visibility} onChange={(event) => setVisibility(event.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-gray-700 outline-none"><option value="personal">Only me</option><option value="workspace">Workspace</option><option value="team">Private team</option><option value="community">Submit to community</option></select></label>}
        {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <button
          onClick={handleSave}
          disabled={!name.trim() || saving}
          className="w-full py-2.5 rounded-xl text-white text-sm font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          style={{ background: saved ? "#22c55e" : "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}
        >
          {saved ? <><Check className="w-4 h-4" /> Saved!</> : saving ? "Saving…" : "Save Template"}
        </button>
      </div>
    </div>
  );
}
