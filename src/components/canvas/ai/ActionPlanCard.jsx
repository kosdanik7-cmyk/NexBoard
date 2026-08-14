import React from "react";
import { Check, X, Pencil, Loader, AlertTriangle, Sparkles, Undo2 } from "lucide-react";

const STATUS_META = {
  proposed:  { label: "Awaiting approval", cls: "bg-indigo-50 text-indigo-600 border-indigo-200" },
  applying:  { label: "Applying…", cls: "bg-amber-50 text-amber-600 border-amber-200" },
  applied:   { label: "Applied", cls: "bg-green-50 text-green-600 border-green-200" },
  cancelled: { label: "Cancelled", cls: "bg-gray-100 text-gray-500 border-gray-200" },
  failed:    { label: "Failed", cls: "bg-red-50 text-red-600 border-red-200" },
  undone:    { label: "Undone", cls: "bg-slate-100 text-slate-500 border-slate-200" },
};

export default function ActionPlanCard({ plan, onApprove, onModify, onCancel, onUndo }) {
  const meta = STATUS_META[plan.status] || STATUS_META.proposed;
  return (
    <div className="mt-2 w-full bg-white border border-indigo-100 rounded-2xl shadow-sm overflow-hidden">
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-indigo-50/80 to-purple-50/60 border-b border-indigo-100/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
          <p className="text-xs font-bold text-gray-800 truncate">{plan.title || "Proposed changes"}</p>
        </div>
        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 flex items-center gap-1 ${meta.cls}`}>
          {plan.status === "applying" && <Loader className="w-2.5 h-2.5 animate-spin" />}
          {meta.label}
        </span>
      </div>

      {plan.summary && <p className="px-3.5 pt-2.5 text-xs text-gray-600 leading-relaxed">{plan.summary}</p>}

      {(plan.steps || []).length > 0 && (
        <ul className="px-3.5 py-2.5 space-y-1">
          {plan.steps.map((s, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-gray-700">
              <span className="w-1 h-1 rounded-full bg-indigo-400 mt-1.5 flex-shrink-0" />
              {s}
            </li>
          ))}
        </ul>
      )}

      {plan.status === "failed" && (
        <p className="px-3.5 pb-2.5 text-[11px] text-red-500 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3 flex-shrink-0" /> The action could not be applied. Nothing was changed.
        </p>
      )}
      {plan.status === "applied" && plan.appliedNote && (
        <p className="px-3.5 pb-2.5 text-[11px] text-green-600">{plan.appliedNote}</p>
      )}
      {plan.status === "applied" && plan.actionId && onUndo && (
        <div className="px-3 pb-3">
          <button onClick={onUndo}
            className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-indigo-50 transition-colors">
            <Undo2 className="w-3 h-3" /> Undo this action
          </button>
        </div>
      )}

      {plan.status === "proposed" && (
        <div className="px-3 pb-3 flex gap-2">
          <button onClick={onApprove}
            className="flex-1 py-1.5 rounded-xl bg-gradient-to-br from-[#3a2a6b] to-[#241a45] text-white text-xs font-semibold hover:shadow-md transition-all flex items-center justify-center gap-1">
            <Check className="w-3 h-3" /> Approve
          </button>
          <button onClick={onModify}
            className="px-3 py-1.5 rounded-xl border border-gray-200 text-gray-600 text-xs font-semibold hover:bg-gray-50 transition-colors flex items-center gap-1">
            <Pencil className="w-3 h-3" /> Modify
          </button>
          <button onClick={onCancel}
            className="px-3 py-1.5 rounded-xl border border-gray-200 text-gray-500 text-xs font-semibold hover:bg-gray-50 transition-colors flex items-center gap-1">
            <X className="w-3 h-3" /> Cancel
          </button>
        </div>
      )}
    </div>
  );
}