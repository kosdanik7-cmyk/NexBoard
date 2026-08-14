import React, { useState } from "react";
import { X, Repeat, ArrowRight } from "lucide-react";
import { validTargets, TARGET_LABELS } from "./convertObject";

const HANDLING = [
  { id: "replace", label: "Replace the originals", desc: "The converted objects take their place" },
  { id: "keep", label: "Keep the originals", desc: "Converted copies appear beside them" },
  { id: "archive", label: "Archive the originals", desc: "Originals move into an Archive group" },
];

export default function ConvertModal({ objects, onConvert, onClose }) {
  const targets = validTargets(objects);
  const [target, setTarget] = useState(targets[0] || null);
  const [handling, setHandling] = useState("replace");

  return (
    <div className="fixed inset-0 z-[80] bg-black/30 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-[360px] max-w-full bg-white rounded-2xl shadow-2xl overflow-hidden" style={{ animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Repeat className="w-4 h-4 text-purple-500" />
            <p className="text-sm font-bold text-gray-800">Convert {objects.length > 1 ? `${objects.length} objects` : "object"}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors" aria-label="Close convert dialog">
            <X className="w-4 h-4" />
          </button>
        </div>

        {targets.length === 0 ? (
          <p className="px-4 py-6 text-xs text-gray-500 text-center">
            The selected object{objects.length > 1 ? "s don't" : " doesn't"} support conversion yet.
          </p>
        ) : (
          <>
            <div className="px-4 pt-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Convert to</p>
              <div className="space-y-1">
                {targets.map(t => (
                  <button key={t} onClick={() => setTarget(t)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all ${
                      target === t ? "border-purple-400 bg-purple-50 text-purple-700" : "border-gray-100 text-gray-600 hover:border-gray-200 hover:bg-gray-50"
                    }`}>
                    <ArrowRight className="w-3 h-3 flex-shrink-0" />
                    {TARGET_LABELS[t] || t}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 pt-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Original objects</p>
              <div className="space-y-1">
                {HANDLING.map(h => (
                  <button key={h.id} onClick={() => setHandling(h.id)}
                    className={`w-full px-3 py-2 rounded-xl border text-left transition-all ${
                      handling === h.id ? "border-purple-400 bg-purple-50" : "border-gray-100 hover:border-gray-200 hover:bg-gray-50"
                    }`}>
                    <p className={`text-xs font-semibold ${handling === h.id ? "text-purple-700" : "text-gray-700"}`}>{h.label}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">{h.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 py-4">
              <button onClick={() => target && onConvert(target, handling)} disabled={!target}
                className="w-full py-2 rounded-xl text-white text-xs font-semibold disabled:opacity-40 transition-all hover:shadow-md"
                style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Convert
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
