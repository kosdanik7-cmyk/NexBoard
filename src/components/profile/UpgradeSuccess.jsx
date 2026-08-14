import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { ArrowRight, CheckCircle2, Brain, Zap, Users, HardDrive, Sparkles, Layers, BarChart3, Wand2 } from "lucide-react";
import confetti from "canvas-confetti";
import { PLAN_META, PLAN_FEATURES, AI_MODEL, AI_VERSION, AI_REQUESTS } from "./planConfig";

// Per-plan highlight cards shown in the 2-column grid.
const HIGHLIGHTS = {
  pro: [
    { icon: Brain, title: AI_MODEL.pro, desc: `Smarter ${AI_VERSION} model with a 128K context window` },
    { icon: Zap, title: "Priority AI Queue", desc: "Faster Valentara AI responses, ahead of the free tier" },
    { icon: Users, title: "25 Collaborators", desc: "Bigger teams on every shared board" },
    { icon: HardDrive, title: "15 GB Storage", desc: "15× more room for boards, assets & voice notes" },
    { icon: Layers, title: "Custom Templates", desc: "Save and reuse your own board templates" },
    { icon: Sparkles, title: "1440p Exports", desc: "Sharper exports & 90-day version history" },
  ],
  ultra: [
    { icon: Brain, title: AI_MODEL.ultra, desc: `The most powerful ${AI_VERSION} model — 256K context` },
    { icon: Zap, title: "4K Exports", desc: "3840×2160 print-quality output" },
    { icon: Wand2, title: "AI Canvas → Slides", desc: "Turn any board into a presentation automatically" },
    { icon: BarChart3, title: "Canvas Analytics", desc: "Heatmaps, contributor breakdown & insights" },
    { icon: Users, title: "100 Collaborators", desc: "Enterprise-scale team collaboration" },
    { icon: HardDrive, title: "100 GB Storage", desc: "Unlimited workspaces & version history" },
  ],
};

export default function UpgradeSuccess({ plan }) {
  const meta = PLAN_META[plan] || PLAN_META.pro;
  const highlights = HIGHLIGHTS[plan] || HIGHLIGHTS.pro;
  const features = PLAN_FEATURES[plan] || PLAN_FEATURES.pro;
  const isUltra = plan === "ultra";

  useEffect(() => {
    confetti({ particleCount: isUltra ? 150 : 110, spread: isUltra ? 80 : 70, origin: { y: 0.6 } });
    if (isUltra) setTimeout(() => confetti({ particleCount: 60, spread: 100 }), 500);
  }, [isUltra]);

  const bgClass = isUltra ? "from-cyan-50 to-blue-50" : "from-purple-50 to-indigo-50";
  const ctaBg = isUltra ? "linear-gradient(135deg, #06b6d4, #0369a1)" : "linear-gradient(135deg, #7c3aed, #1e3a5f)";

  return (
    <div className={`min-h-screen bg-gradient-to-b ${bgClass} flex items-center justify-center p-6`}>
      <div className="max-w-2xl w-full">
        <div className="bg-white rounded-3xl shadow-2xl p-10 md:p-12 text-center mb-8">
          <div className={`inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br ${meta.gradient} mb-6 mx-auto`}>
            <CheckCircle2 className="w-10 h-10 text-white" />
          </div>

          <h1 className="text-4xl font-extrabold text-gray-900 mb-3">Welcome to {meta.label}!</h1>

          {/* AI model banner */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-900 text-white text-sm font-bold mb-5">
            <Brain className="w-4 h-4" /> You now run on {AI_MODEL[plan]}
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] tracking-wide">{AI_VERSION}</span>
          </div>

          <p className="text-lg text-gray-600 mb-8">
            Every Valentara AI model is the new <strong>{AI_VERSION}</strong> generation — and you just unlocked the
            {isUltra ? " most powerful tier we offer." : " smarter Pro tier."}
          </p>

          {/* Highlights grid */}
          <div className="grid md:grid-cols-2 gap-4 mb-10 text-left">
            {highlights.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className={`p-4 rounded-xl ${meta.bg} border ${meta.border} transition-all`}>
                  <div className="flex items-start gap-3">
                    <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 bg-gradient-to-r ${meta.gradient} bg-clip-text`} style={{ color: "transparent" }} strokeWidth={2.2} />
                    <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 -ml-8 ${isUltra ? "text-blue-600" : "text-purple-600"}`} />
                    <div>
                      <p className="font-bold text-gray-900">{f.title}</p>
                      <p className="text-sm text-gray-600">{f.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Everything in your plan */}
          <div className={`rounded-2xl p-6 mb-8 bg-gradient-to-r ${isUltra ? "from-blue-100 to-cyan-100" : "from-purple-100 to-indigo-100"}`}>
            <p className={`text-sm font-bold mb-3 ${isUltra ? "text-blue-900" : "text-purple-900"}`}>Everything in {meta.label}:</p>
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-left">
              {features.map(f => (
                <li key={f} className={`text-sm flex items-center gap-2 ${isUltra ? "text-blue-800" : "text-purple-800"}`}>
                  <span>✦</span> {f}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex gap-4 justify-center">
            <Link to={createPageUrl("Dashboard")}
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-white font-bold text-lg transition-all hover:shadow-lg hover:scale-105"
              style={{ background: ctaBg }}>
              Start Building <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>

        <p className="text-center text-gray-600 text-sm">
          Your {meta.label} subscription is active now — {AI_REQUESTS[plan].toLocaleString()} AI requests are ready this month.
        </p>
      </div>
    </div>
  );
}