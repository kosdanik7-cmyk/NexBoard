import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { X, History, Loader, Undo2, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import { parseUndo, detectConflicts } from "./aiUndo";
import { summarizePlan } from "./aiApply";

const STATUS_BADGES = {
  awaiting_approval: { label: "Awaiting approval", cls: "bg-indigo-50 text-indigo-600 border-indigo-200" },
  approved: { label: "Approved", cls: "bg-indigo-50 text-indigo-600 border-indigo-200" },
  applying: { label: "Applying", cls: "bg-amber-50 text-amber-600 border-amber-200" },
  complete: { label: "Applied", cls: "bg-green-50 text-green-600 border-green-200" },
  cancelled: { label: "Cancelled", cls: "bg-gray-100 text-gray-500 border-gray-200" },
  failed: { label: "Failed", cls: "bg-red-50 text-red-600 border-red-200" },
  undone: { label: "Undone", cls: "bg-slate-100 text-slate-500 border-slate-200" },
};

const objName = (o) => o?.title || (o?.text ? o.text.slice(0, 30) : "") || o?.type || "object";

export default function ActivityPanel({ projectId, objects, onClose, onUndoAction }) {
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [confirm, setConfirm] = useState(null); // { actionId, conflicts, showList }
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    if (!projectId) { setLoading(false); return; }
    base44.entities.AIAction.filter({ project_id: projectId }, "-created_date", 50)
      .then(recs => { setActions(recs || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const doUndo = async (action) => {
    setBusyId(action.id);
    setConfirm(null);
    const ok = await onUndoAction(action);
    setBusyId(null);
    if (ok) load();
  };

  const requestUndo = (action) => {
    const undo = parseUndo(action);
    if (!undo) return;
    const conflicts = detectConflicts(objects, undo, action.updated_date);
    if (conflicts.length > 0) setConfirm({ actionId: action.id, conflicts, showList: false });
    else doUndo(action);
  };

  const stepsFor = (action) => {
    try { return summarizePlan(JSON.parse(action.plan || "{}")); } catch { return []; }
  };

  return (
    <div className="absolute inset-0 z-20 bg-white flex flex-col" style={{ animation: "vSlideIn 0.2s ease" }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-500" />
          <p className="text-sm font-bold text-gray-800">AI Activity</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {loading ? (
          <div className="flex justify-center py-8"><Loader className="w-5 h-5 text-indigo-400 animate-spin" /></div>
        ) : actions.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-8">No AI actions in this project yet.</p>
        ) : actions.map(a => {
          const badge = STATUS_BADGES[a.status] || STATUS_BADGES.complete;
          const expanded = expandedId === a.id;
          const canUndo = a.status === "complete" && !!a.undo_data;
          const confirming = confirm?.actionId === a.id;
          return (
            <div key={a.id} className="border border-gray-100 rounded-2xl bg-gray-50/50 overflow-hidden">
              <div className="px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-gray-800 leading-snug flex-1">{a.title}</p>
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${badge.cls}`}>{badge.label}</span>
                </div>
                <p className="text-[10px] text-gray-400 mt-1">
                  {a.created_date ? new Date(a.created_date).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}
                  {a.affected_count > 0 && ` · ${a.affected_count} object${a.affected_count > 1 ? "s" : ""} affected`}
                </p>
                {(a.change_types || []).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {a.change_types.map(t => (
                      <span key={t} className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-gray-200 text-gray-500">{t}</span>
                    ))}
                  </div>
                )}

                {expanded && (
                  <div className="mt-2 p-2.5 bg-white rounded-xl border border-gray-100 space-y-1.5">
                    {a.prompt && (
                      <p className="text-[11px] text-gray-600"><span className="font-semibold text-gray-500">Prompt:</span> "{a.prompt.slice(0, 200)}"</p>
                    )}
                    {a.summary && <p className="text-[11px] text-gray-600">{a.summary}</p>}
                    {stepsFor(a).map((s, i) => (
                      <p key={i} className="text-[11px] text-gray-600 flex items-start gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-indigo-400 mt-1.5 flex-shrink-0" />{s}
                      </p>
                    ))}
                    {a.error && <p className="text-[11px] text-red-500">{a.error}</p>}
                  </div>
                )}

                {confirming && (
                  <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                    <p className="text-[11px] text-amber-800 font-semibold flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      {confirm.conflicts.length} object{confirm.conflicts.length > 1 ? "s have" : " has"} been changed since this AI action. Undoing may replace those newer changes.
                    </p>
                    {confirm.showList && (
                      <ul className="mt-1.5 space-y-0.5">
                        {confirm.conflicts.slice(0, 8).map(c => (
                          <li key={c.id} className="text-[10px] text-amber-700">• {objName(c)}</li>
                        ))}
                      </ul>
                    )}
                    <div className="flex gap-1.5 mt-2">
                      <button onClick={() => doUndo(a)} className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[10px] font-semibold hover:bg-amber-600">Continue undo</button>
                      <button onClick={() => setConfirm(c => ({ ...c, showList: !c.showList }))} className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-700 text-[10px] font-semibold">Review conflicts</button>
                      <button onClick={() => setConfirm(null)} className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-500 text-[10px] font-semibold">Cancel</button>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5 mt-2">
                  <button onClick={() => setExpandedId(expanded ? null : a.id)}
                    className="text-[10px] font-semibold text-gray-500 hover:text-gray-700 flex items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-white transition-colors">
                    {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    {expanded ? "Hide changes" : "View changes"}
                  </button>
                  {canUndo && !confirming && (
                    <button onClick={() => requestUndo(a)} disabled={busyId === a.id}
                      className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-indigo-50 transition-colors disabled:opacity-50">
                      {busyId === a.id ? <Loader className="w-3 h-3 animate-spin" /> : <Undo2 className="w-3 h-3" />}
                      Undo action
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}