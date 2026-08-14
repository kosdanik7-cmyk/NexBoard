import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Sparkles, Loader2, FileText, LayoutList, Lightbulb, Minimize2, X, Wand2 } from "lucide-react";

function getSelectionBounds(objects, selectedIds, pan, zoom) {
  const sel = objects.filter(o => selectedIds.includes(o.id) && o.x != null && o.y != null);
  if (!sel.length) return null;
  const minX = Math.min(...sel.map(o => o.x));
  const maxX = Math.max(...sel.map(o => o.x + (o.w || 120)));
  const minY = Math.min(...sel.map(o => o.y));
  const centerCanvasX = (minX + maxX) / 2;
  return {
    screenX: centerCanvasX * zoom + pan.x,
    screenY: minY * zoom + pan.y,
  };
}

const ACTIONS = [
  { id: "summarize", label: "Summarize", icon: FileText, prompt: (t, n) => `Summarize these selected canvas items in 2-3 clear sentences for project "${n}". Content:\n${t}` },
  { id: "cluster", label: "Cluster", icon: LayoutList, prompt: (t, n) => `Group these items into 3-4 named thematic clusters (project: "${n}"). For each cluster, give it a name and list the matching items.\nContent:\n${t}` },
  { id: "expand", label: "Expand", icon: Lightbulb, prompt: (t, n) => `Based on these ideas from project "${n}", suggest 5 new related ideas or directions to explore:\n${t}` },
  { id: "condense", label: "Condense", icon: Minimize2, prompt: (t, n) => `Condense these items into the 3 most important core points. Be very concise:\n${t}` },
  { id: "organize", label: "Organize", icon: Wand2, prompt: (t, n) => `Organize and restructure this content from project "${n}" into a clear, logical hierarchy with headers and bullet points:\n${t}` },
];

function extractText(obj) {
  if (!obj) return "";
  const parts = [];
  if (obj.text) parts.push(obj.text);
  if (obj.title) parts.push(obj.title);
  if (obj.content) parts.push(obj.content.replace(/<[^>]+>/g, " ").trim());
  if (obj.question) parts.push(obj.question);
  if (obj.items) parts.push((obj.items || []).map(i => i.text || i).join(", "));
  if (obj.milestones) parts.push((obj.milestones || []).map(m => m.title).join(", "));
  if (obj.code) parts.push(obj.code.slice(0, 200));
  return parts.filter(Boolean).join(" — ");
}

export default function AIContextToolbar({ objects, selectedIds, pan, zoom, project, tool }) {
  const [loading, setLoading] = useState(null);
  const [result, setResult] = useState(null);
  const [activeAction, setActiveAction] = useState(null);

  const pos = useMemo(() => getSelectionBounds(objects, selectedIds, pan, zoom), [objects, selectedIds, pan, zoom]);

  if (!selectedIds?.length || tool !== "select" || !pos) return null;

  const selectedObjs = objects.filter(o => selectedIds.includes(o.id));
  const textContent = selectedObjs.map(extractText).filter(Boolean).join(" | ");

  if (!textContent.trim()) return null;

  const handleAction = async (action) => {
    setLoading(action.id);
    setActiveAction(action.label);
    setResult(null);
    const projectName = project?.name || "Untitled";
    const prompt = `You are Valentara AI 2.1, an intelligent workspace assistant embedded in NexBoard. Be concise, direct, and practical. Use markdown for structure.\n\n${action.prompt(textContent.slice(0, 1200), projectName)}`;
    try {
      const res = await base44.integrations.Core.InvokeLLM({ prompt });
      setResult(typeof res === "string" ? res : (res?.content || JSON.stringify(res)));
    } catch {
      setResult("Unable to reach Valentara AI. Please try again.");
    }
    setLoading(null);
  };

  const leftOffset = 60;

  return (
    <div
      className="absolute z-40 pointer-events-auto"
      style={{ left: Math.max(80, pos.screenX + leftOffset), top: Math.max(12, pos.screenY - 56), transform: "translateX(-50%)" }}
    >
      {!result ? (
        <div className="flex items-center gap-1 bg-white/95 backdrop-blur-sm rounded-2xl border border-violet-100 shadow-xl px-2 py-1.5"
          style={{ boxShadow: "0 8px 32px rgba(124,58,237,0.2), 0 2px 8px rgba(0,0,0,0.08)", animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
          <div className="flex items-center gap-1.5 mr-1 pr-2 border-r border-violet-100">
            <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
              <Sparkles className="w-3 h-3 text-white" />
            </div>
            <span className="text-[10px] font-bold text-violet-600 hidden sm:block">AI</span>
          </div>
          {ACTIONS.map(action => {
            const Icon = action.icon;
            return (
              <button key={action.id} onClick={() => handleAction(action)} disabled={loading !== null}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-violet-50 text-gray-500 hover:text-violet-700 text-[10px] font-semibold transition-all disabled:opacity-40 hover:scale-105 active:scale-95">
                {loading === action.id ? <Loader2 className="w-3 h-3 animate-spin text-violet-500" /> : <Icon className="w-3 h-3" />}
                {action.label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-violet-200 shadow-2xl p-4 w-80"
          style={{ boxShadow: "0 12px 40px rgba(124,58,237,0.22)", animation: "scaleIn 0.2s cubic-bezier(0.34,1.56,0.64,1)" }}>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
              <Sparkles className="w-3 h-3 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-bold text-violet-700 block">Valentara AI 2.1</span>
              {activeAction && <span className="text-[9px] text-violet-400">{activeAction}</span>}
            </div>
            <button type="button" onClick={() => { setResult(null); setActiveAction(null); }} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400" aria-label="Close AI result">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto"
            style={{ fontSize: 11 }}>
            {loading !== null ? (
              <div className="flex items-center gap-2 text-violet-500">
                <div className="flex gap-1">{[0,100,200].map(d => <div key={d} className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />)}</div>
                Thinking...
              </div>
            ) : result}
          </div>
          {!loading && (
            <div className="flex gap-1.5 mt-3 flex-wrap border-t border-gray-50 pt-2">
              {ACTIONS.map(action => {
                const Icon = action.icon;
                return (
                  <button key={action.id} onClick={() => handleAction(action)} disabled={loading !== null}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-50 hover:bg-violet-50 text-gray-500 hover:text-violet-600 text-[9px] font-semibold border border-gray-100 hover:border-violet-200 transition-all disabled:opacity-40">
                    <Icon className="w-2.5 h-2.5" /> {action.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
