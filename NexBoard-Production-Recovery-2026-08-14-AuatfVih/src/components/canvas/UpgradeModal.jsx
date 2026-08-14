import React from "react";
import { X, ArrowRight, Check, Sparkles, Lock } from "lucide-react";
import { Link } from "react-router-dom";

const PLAN_INFO = {
  pro: {
    name: "Pro",
    price: "$10/mo",
    gradient: "linear-gradient(135deg,#7c3aed,#1e3a5f)",
    features: [
      "500 AI requests/month",
      "Up to 25 collaborators",
      "Unlimited workspaces",
      "4K image uploads",
      "1440p export resolution",
      "90-day version history",
      "AI workspace memory",
      "Custom & private templates",
    ],
  },
  ultra: {
    name: "Ultra",
    price: "$24/mo",
    gradient: "linear-gradient(135deg,#2563eb,#0e7490)",
    features: [
      "2,500 AI requests/month",
      "Up to 100 collaborators",
      "4K export resolution",
      "256K AI context window",
      "Multi-step AI canvas actions",
      "Canvas analytics & heatmaps",
      "Unlimited version history",
      "Scenario modeling",
    ],
  },
};

export default function UpgradeModal({ onClose, feature, requiredPlan = "pro" }) {
  const plan = PLAN_INFO[requiredPlan] || PLAN_INFO.pro;
  const showUltra = requiredPlan === "pro";

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" style={{ animation: "fadeIn 0.15s ease" }} />
      <div
        className="relative bg-white rounded-2xl shadow-2xl w-[440px] max-h-[90vh] overflow-auto m-4"
        style={{ animation: "popIn 0.22s cubic-bezier(0.34,1.56,0.64,1)" }}
        onClick={e => e.stopPropagation()}
      >
        <style>{`
          @keyframes fadeIn { from { opacity:0 } to { opacity:1 } }
          @keyframes popIn { from { opacity:0; transform:scale(0.88) translateY(8px) } to { opacity:1; transform:scale(1) translateY(0) } }
        `}</style>

        <div className="p-6">
          <div className="flex items-start justify-between mb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg,#7c3aed,#1e3a5f)" }}>
                  <Lock className="w-4 h-4 text-white" />
                </div>
                <h2 className="text-lg font-bold text-gray-900">Upgrade to unlock</h2>
              </div>
              {feature && <p className="text-sm text-gray-500 ml-10">{feature} requires <span className="font-semibold text-purple-600">{plan.name}</span> or higher.</p>}
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors flex-shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary plan card */}
          <div className="rounded-xl p-4 text-white mb-3" style={{ background: plan.gradient }}>
            <div className="flex items-baseline justify-between mb-3">
              <div>
                <span className="font-black text-xl">{plan.name}</span>
                <span className="text-white/60 text-xs ml-2">most popular</span>
              </div>
              <div className="text-right">
                <span className="font-black text-lg">{plan.price}</span>
                <div className="text-white/60 text-[10px]">billed annually</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {plan.features.map((f, i) => (
                <div key={i} className="flex items-center gap-1.5 text-[11px] text-white/90">
                  <Check className="w-3 h-3 text-white/70 flex-shrink-0" />
                  {f}
                </div>
              ))}
            </div>
          </div>

          {/* Ultra teaser if showing Pro */}
          {showUltra && (
            <div className="rounded-xl p-3 bg-blue-50 border border-blue-100 mb-4 flex items-center justify-between">
              <div>
                <span className="text-sm font-bold text-blue-700">Ultra — $24/mo</span>
                <p className="text-xs text-blue-500 mt-0.5">4K exports, expanded AI, client portals, analytics</p>
              </div>
              <Sparkles className="w-4 h-4 text-blue-400 flex-shrink-0 ml-3" />
            </div>
          )}

          <div className="flex gap-2">
            <Link to="/Pricing" onClick={onClose}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 active:scale-[0.98]"
              style={{ background: plan.gradient }}>
              See all plans <ArrowRight className="w-4 h-4" />
            </Link>
            <button onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors border border-gray-200">
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
