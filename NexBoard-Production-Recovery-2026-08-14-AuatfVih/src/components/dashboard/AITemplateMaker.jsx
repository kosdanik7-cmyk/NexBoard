import React, { useState } from "react";
import { X, Sparkles, ArrowRight, ArrowLeft, Loader, LayoutGrid } from "lucide-react";
import { base44 } from "@/api/base44Client";

const GEN_LIMITS = { free: 3, pro: 15, ultra: Infinity, enterprise: Infinity };
const TYPES = ["Project roadmap", "Research / study", "Marketing campaign", "Event planning", "Team retrospective", "Something else"];
const SIZES = ["Just me", "2-5 people", "6-15 people", "15+ people"];

// Guided AI workspace generator: asks a few questions, then builds a
// ready-to-use board layout tailored to the user's goal.
export default function AITemplateMaker({ user, onClose, onCreateProject }) {
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState("");
  const [kind, setKind] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null); // { name, objects }
  const [creating, setCreating] = useState(false);

  const generate = async () => {
    setGenerating(true);
    setError("");
    try {
      // Monthly usage gate
      const plan = user?.subscription_plan || "free";
      const limit = GEN_LIMITS[plan] ?? 3;
      const monthKey = new Date().toISOString().slice(0, 7);
      const usageRecs = await base44.entities.AIUsage.filter({ user_email: user.email, month_key: monthKey });
      const usage = usageRecs[0];
      if ((usage?.template_gens || 0) >= limit) {
        setError(`You've used all ${limit} AI template generations this month on the ${plan} plan.`);
        setGenerating(false);
        return;
      }

      const res = /** @type {any} */ (await base44.integrations.Core.InvokeLLM({
        prompt: `Design a visual whiteboard workspace layout for this user.
Goal: "${goal}". Workspace type: ${kind}. Team size: ${teamSize}.

Create 8-14 canvas objects forming a genuinely useful starter workspace tailored to the goal (not generic placeholders — reference the user's actual goal in titles and content). Use a mix of object types:
- "textbox": headings/labels (fields: text, fontSize 14-24, color hex)
- "sticky": notes (fields: text, color — pastel hex like #fef9c3 #dbeafe #dcfce7 #fce7f3 #ede9fe)
- "checklist": task lists (fields: title, items: [{text, done:false}])
- "doc": rich documents (fields: title, content — simple HTML)

Layout rules: x from 60 to 1100, y from 40 to 700. No overlapping objects. Typical sizes: textbox w 300-500 h 50, sticky w 180-220 h 130-160, checklist w 260-300 h 200-260, doc w 400-480 h 260-350. Arrange in clear visual sections with headings.

Also give the workspace a short, specific name (max 5 words).`,
        response_json_schema: {
          type: "object",
          properties: {
            name: { type: "string" },
            objects: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  type: { type: "string", enum: ["sticky", "textbox", "checklist", "doc"] },
                  x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" },
                  text: { type: "string" }, title: { type: "string" }, content: { type: "string" },
                  color: { type: "string" }, fontSize: { type: "number" },
                  items: { type: "array", items: { type: "object", properties: { text: { type: "string" }, done: { type: "boolean" } } } },
                },
                required: ["type", "x", "y"],
              },
            },
          },
          required: ["name", "objects"],
        },
      }));

      // Sanitize + assign ids
      const now = Date.now();
      const objects = (res.objects || []).slice(0, 20).map((o, i) => ({
        id: `ai_${now}_${i}`,
        type: o.type,
        x: Math.max(0, Number(o.x) || 100), y: Math.max(0, Number(o.y) || 100),
        w: Number(o.w) || (o.type === "doc" ? 440 : o.type === "checklist" ? 280 : o.type === "textbox" ? 360 : 200),
        h: Number(o.h) || (o.type === "doc" ? 300 : o.type === "checklist" ? 220 : o.type === "textbox" ? 50 : 150),
        ...(o.type === "sticky" ? { text: o.text || "", color: o.color || "#fef9c3" } : {}),
        ...(o.type === "textbox" ? { text: o.text || "", fontSize: o.fontSize || 16, color: o.color || "#1e3a5f" } : {}),
        ...(o.type === "checklist" ? { title: o.title || "Checklist", items: (o.items || []).map(it => ({ text: it.text || "", done: false })) } : {}),
        ...(o.type === "doc" ? { title: o.title || "Document", content: o.content || "" } : {}),
      }));
      if (!objects.length) throw new Error("empty");

      // Record usage
      if (usage) await base44.entities.AIUsage.update(usage.id, { template_gens: (usage.template_gens || 0) + 1 });
      else await base44.entities.AIUsage.create({ user_email: user.email, month_key: monthKey, requests_used: 0, template_gens: 1 });

      setResult({ name: res.name || goal.slice(0, 40), objects });
    } catch {
      setError("Generation failed — please try again.");
    }
    setGenerating(false);
  };

  const create = async () => {
    setCreating(true);
    await onCreateProject(result.name, result.objects);
  };

  const canNext = step === 0 ? goal.trim().length > 4 : step === 1 ? !!kind : !!teamSize;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-white" />
            <h2 className="text-sm font-bold text-white">AI Template Maker</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-white/70 hover:text-white"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-6">
          {result ? (
            <div className="text-center">
              <LayoutGrid className="w-10 h-10 mx-auto mb-3 text-purple-500" />
              <p className="text-sm font-bold text-gray-800">"{result.name}"</p>
              <p className="text-xs text-gray-500 mt-1">{result.objects.length} objects ready — headings, notes, checklists and docs tailored to your goal.</p>
              <div className="flex gap-2 mt-5">
                <button onClick={() => { setResult(null); setStep(0); }} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-500 hover:bg-gray-50">Start over</button>
                <button onClick={create} disabled={creating}
                  className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold disabled:opacity-60" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  {creating ? "Creating…" : "Create workspace"}
                </button>
              </div>
            </div>
          ) : generating ? (
            <div className="text-center py-8">
              <Loader className="w-8 h-8 mx-auto mb-3 text-purple-500 animate-spin" />
              <p className="text-xs font-semibold text-gray-600">Designing your workspace…</p>
              <p className="text-[10px] text-gray-400 mt-1">Building a layout around "{goal.slice(0, 50)}"</p>
            </div>
          ) : (
            <>
              {step === 0 && (
                <div>
                  <p className="text-sm font-bold text-gray-800 mb-1">What are you working on?</p>
                  <p className="text-xs text-gray-400 mb-3">Be specific — the AI builds the board around it.</p>
                  <textarea autoFocus value={goal} onChange={e => setGoal(e.target.value)} rows={3}
                    placeholder="e.g. Launch our new mobile app by September with a 4-person team"
                    className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-purple-200 bg-gray-50" />
                </div>
              )}
              {step === 1 && (
                <div>
                  <p className="text-sm font-bold text-gray-800 mb-3">What kind of workspace?</p>
                  <div className="grid grid-cols-2 gap-2">
                    {TYPES.map(t => (
                      <button key={t} onClick={() => setKind(t)}
                        className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${kind === t ? "border-purple-300 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {step === 2 && (
                <div>
                  <p className="text-sm font-bold text-gray-800 mb-3">How many people will use it?</p>
                  <div className="space-y-1.5">
                    {SIZES.map(s => (
                      <button key={s} onClick={() => setTeamSize(s)}
                        className={`w-full p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${teamSize === s ? "border-purple-300 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && <p className="text-[11px] text-red-500 mt-3">{error}</p>}

              <div className="flex items-center justify-between mt-5">
                <button onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0}
                  className="flex items-center gap-1 text-xs font-bold text-gray-400 hover:text-gray-600 disabled:opacity-0">
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
                <div className="flex gap-1">
                  {[0, 1, 2].map(i => <span key={i} className={`w-1.5 h-1.5 rounded-full ${i === step ? "bg-purple-600" : "bg-gray-200"}`} />)}
                </div>
                <button onClick={() => step < 2 ? setStep(s => s + 1) : generate()} disabled={!canNext}
                  className="flex items-center gap-1 px-4 py-2 rounded-xl text-white text-xs font-bold disabled:opacity-40" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  {step < 2 ? <>Next <ArrowRight className="w-3 h-3" /></> : <>Generate <Sparkles className="w-3 h-3" /></>}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
