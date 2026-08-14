import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { CheckCircle2, X, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";

const STEPS = [
  { id: "create_workspace", label: "Create your first workspace", desc: "Click 'New Workspace' to get started" },
  { id: "add_collaborator", label: "Invite a team member", desc: "Share a workspace with someone" },
  { id: "try_sticky", label: "Add a sticky note", desc: "Open a canvas and drop a sticky note" },
  { id: "try_ai", label: "Use Valentara AI", desc: "Click the ✦ AI button in a workspace" },
  { id: "export_canvas", label: "Export your canvas", desc: "Download your work as PNG or PDF" },
];

export default function OnboardingChecklist({ user, projects, onDismiss }) {
  const [completedSteps, setCompletedSteps] = useState(user.onboarding_steps || []);
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const auto = [];
    if (projects.length > 0) auto.push("create_workspace");
    if (projects.some(p => (p.collaborators || []).length > 0)) auto.push("add_collaborator");
    const merged = [...new Set([...(user.onboarding_steps || []), ...auto])];
    if (merged.length !== (user.onboarding_steps || []).length) {
      setCompletedSteps(merged);
      base44.auth.updateMe({ onboarding_steps: merged }).catch(() => {});
    }
  }, [projects]);

  const progress = STEPS.filter(s => completedSteps.includes(s.id)).length;
  const pct = Math.round((progress / STEPS.length) * 100);

  return (
    <div className="bg-white rounded-2xl border border-violet-100 shadow-sm overflow-hidden mb-8" style={{ animation: "fadeUp 0.3s ease" }}>
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-violet-50"
        style={{ background: "linear-gradient(to right, #f5f3ff, #eff6ff)" }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shadow-sm"
            style={{ background: "linear-gradient(135deg,#7c3aed,#1e3a5f)" }}>
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900">Get started with NexBoard</p>
            <p className="text-xs text-gray-500">{progress} of {STEPS.length} steps · {pct}% complete</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-28 h-1.5 rounded-full bg-gray-200">
            <div className="h-full rounded-full transition-all duration-700"
              style={{ width: `${pct}%`, background: "linear-gradient(to right,#7c3aed,#3b82f6)" }} />
          </div>
          <button onClick={() => setCollapsed(c => !c)} className="p-1 rounded-lg hover:bg-white/70 text-gray-400 transition-colors">
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button onClick={onDismiss} className="p-1 rounded-lg hover:bg-white/70 text-gray-400 transition-colors" title="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {STEPS.map((step, idx) => {
            const done = completedSteps.includes(step.id);
            return (
              <div key={step.id}
                className={`flex items-start gap-2.5 p-3 rounded-xl border transition-all ${done ? "bg-green-50 border-green-100" : "bg-gray-50 border-gray-100 hover:border-violet-200 hover:bg-violet-50/40"}`}>
                <div className="flex-shrink-0 mt-0.5">
                  {done
                    ? <CheckCircle2 className="w-4 h-4 text-green-500" />
                    : <div className="w-4 h-4 rounded-full border-2 border-gray-300 flex items-center justify-center">
                        <span className="text-[9px] font-bold text-gray-400">{idx + 1}</span>
                      </div>
                  }
                </div>
                <div>
                  <p className={`text-xs font-semibold leading-tight ${done ? "text-green-700 line-through" : "text-gray-800"}`}>{step.label}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5 leading-snug">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}