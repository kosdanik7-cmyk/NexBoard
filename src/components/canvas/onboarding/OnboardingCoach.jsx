import React, { useState, useEffect } from "react";
import { X, Sparkles, StickyNote, Users, Wand2, ArrowRight, GraduationCap, Briefcase, Lightbulb } from "lucide-react";

const INTENTS = [
  { id: "brainstorm", label: "Brainstorming ideas", icon: Lightbulb },
  { id: "planning", label: "Planning a project", icon: Briefcase },
  { id: "study", label: "Studying / research", icon: GraduationCap },
];

const TIPS = {
  brainstorm: [
    { icon: StickyNote, title: "Drop your first idea", text: "Press N (or use the sticky note tool on the left) to add a note. Double-click it to type." },
    { icon: Wand2, title: "Let Valentara organize", text: "Once you have a few notes, open Valentara AI (sparkles icon, top bar) and ask it to cluster your ideas." },
    { icon: Users, title: "Think together", text: "Use Share (top right) to invite teammates — you'll see their cursors live." },
  ],
  planning: [
    { icon: StickyNote, title: "Map the big pieces", text: "Add sticky notes for each workstream, or drop a Timeline from the left toolbar for a roadmap." },
    { icon: Wand2, title: "Generate structure with AI", text: "Open Valentara AI and describe your project — it can build tasks, checklists and timelines for you." },
    { icon: Users, title: "Bring in your team", text: "Share the board and assign roles like Editor or Commenter from the Share menu." },
  ],
  study: [
    { icon: StickyNote, title: "Collect your sources", text: "Upload PDFs and images from the left toolbar — you can annotate PDFs page by page." },
    { icon: Wand2, title: "Summarize with AI", text: "Select a PDF and use its Summarize button, or ask Valentara AI questions about your board." },
    { icon: Users, title: "Study with friends", text: "Share the board so classmates can add notes in real time." },
  ],
};

const doneKey = (email) => `nexboard-coach-done-${email || "anon"}`;

// Context-aware first-run coach: asks what the user is here to do, then walks
// through three targeted tips. Shows only once per user, on a fresh board.
export default function OnboardingCoach({ user, objects, showAI }) {
  const [visible, setVisible] = useState(false);
  const [intent, setIntent] = useState(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!user?.email) return;
    if (localStorage.getItem(doneKey(user.email))) return;
    // Only coach on (near-)empty boards — experienced boards don't need it
    if ((objects || []).length > 3) { localStorage.setItem(doneKey(user.email), "skip"); return; }
    const t = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(t);
  }, [user?.email]);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    if (user?.email) localStorage.setItem(doneKey(user.email), "done");
  };

  const tips = intent ? TIPS[intent] : null;

  return (
    <div className="absolute bottom-16 right-4 z-40 w-[290px] bg-white rounded-2xl shadow-2xl border border-purple-100 overflow-hidden" style={{ animation: "popIn 0.25s cubic-bezier(0.34,1.56,0.64,1)" }}>
      <div className="px-4 py-3 flex items-center justify-between" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-white" />
          <p className="text-xs font-bold text-white">{intent ? `Tip ${step + 1} of ${tips.length}` : "Welcome to NexBoard!"}</p>
        </div>
        <button onClick={dismiss} className="p-0.5 rounded text-white/70 hover:text-white"><X className="w-3.5 h-3.5" /></button>
      </div>

      {!intent ? (
        <div className="p-4">
          <p className="text-xs text-gray-600 mb-3">What are you here to do? I'll show you the fastest way to get started.</p>
          <div className="space-y-1.5">
            {INTENTS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setIntent(id)}
                className="w-full flex items-center gap-2.5 p-2.5 rounded-xl border border-gray-200 hover:border-purple-300 hover:bg-purple-50 transition-all text-left">
                <Icon className="w-4 h-4 text-purple-600 flex-shrink-0" />
                <span className="text-xs font-semibold text-gray-700">{label}</span>
              </button>
            ))}
          </div>
          <button onClick={dismiss} className="w-full mt-2 text-[10px] text-gray-400 hover:text-gray-600">I'll explore on my own</button>
        </div>
      ) : (
        <div className="p-4">
          {(() => { const T = tips[step]; const Icon = T.icon; return (
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-purple-600" />
              </div>
              <div>
                <p className="text-xs font-bold text-gray-800">{T.title}</p>
                <p className="text-[11px] text-gray-500 leading-snug mt-1">{T.text}</p>
              </div>
            </div>
          ); })()}
          <div className="flex items-center justify-between mt-4">
            <div className="flex gap-1">
              {tips.map((_, i) => <span key={i} className={`w-1.5 h-1.5 rounded-full ${i === step ? "bg-purple-600" : "bg-gray-200"}`} />)}
            </div>
            {step < tips.length - 1 ? (
              <button onClick={() => setStep(s => s + 1)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-[11px] font-bold" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Next <ArrowRight className="w-3 h-3" />
              </button>
            ) : (
              <button onClick={dismiss} className="px-3 py-1.5 rounded-lg text-white text-[11px] font-bold" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Let's go!
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}