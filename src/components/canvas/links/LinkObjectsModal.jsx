import React, { useState } from "react";
import { X, Link2, ArrowRight } from "lucide-react";
import { inferLinkKinds, KIND_LABELS } from "./liveLinks";

const objName = (o) => (o?.title || o?.text?.slice(0, 30) || o?.question?.slice(0, 30) || o?.type || "object");

export default function LinkObjectsModal({ a, b, onCreate, onClose }) {
  const kinds = inferLinkKinds(a, b);
  const [sel, setSel] = useState(0);
  const [refresh, setRefresh] = useState("auto");
  const byId = { [a?.id]: a, [b?.id]: b };

  return (
    <div className="fixed inset-0 z-[80] bg-black/30 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-[380px] max-w-full bg-white rounded-2xl shadow-2xl overflow-hidden" style={{ animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-indigo-500" />
            <p className="text-sm font-bold text-gray-800">Link objects</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {kinds.length === 0 ? (
          <p className="px-4 py-6 text-xs text-gray-500 text-center leading-relaxed">
            These two object types can't be live-linked yet.<br />
            Supported: spreadsheet → chart, poll → chart, checklist → task, task → task, task → timeline.
          </p>
        ) : (
          <>
            <div className="px-4 pt-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Connection</p>
              <div className="space-y-1">
                {kinds.map((k, i) => (
                  <button key={i} onClick={() => setSel(i)}
                    className={`w-full px-3 py-2 rounded-xl border text-left transition-all ${
                      sel === i ? "border-indigo-400 bg-indigo-50" : "border-gray-100 hover:border-gray-200 hover:bg-gray-50"
                    }`}>
                    <p className={`text-xs font-semibold ${sel === i ? "text-indigo-700" : "text-gray-700"}`}>{KIND_LABELS[k.kind]}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1">
                      <span className="truncate max-w-[120px]">"{objName(byId[k.sourceId])}"</span>
                      <ArrowRight className="w-2.5 h-2.5 flex-shrink-0" />
                      <span className="truncate max-w-[120px]">"{objName(byId[k.targetId])}"</span>
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 pt-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Refresh</p>
              <div className="grid grid-cols-2 gap-1.5">
                {[{ id: "auto", label: "Automatic", desc: "Updates instantly" }, { id: "manual", label: "Manual", desc: "Sync on demand" }].map(r => (
                  <button key={r.id} onClick={() => setRefresh(r.id)}
                    className={`px-3 py-2 rounded-xl border text-left transition-all ${
                      refresh === r.id ? "border-indigo-400 bg-indigo-50" : "border-gray-100 hover:border-gray-200"
                    }`}>
                    <p className={`text-xs font-semibold ${refresh === r.id ? "text-indigo-700" : "text-gray-700"}`}>{r.label}</p>
                    <p className="text-[10px] text-gray-400">{r.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 py-4">
              <button onClick={() => onCreate({ ...kinds[sel], refresh })}
                className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors">
                Create link
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}