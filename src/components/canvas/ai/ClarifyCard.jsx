import React, { useState } from "react";
import { HelpCircle, Check } from "lucide-react";

const OTHER = "__other__";

export default function ClarifyCard({ clarify, onSubmit }) {
  const questions = clarify.questions || [];
  const [answers, setAnswers] = useState({}); // qKey → { choice, choices:[], other, value }
  const answered = !!clarify.answered;

  const key = (q, i) => q.id || `q${i}`;
  const get = (k) => answers[k] || {};
  const set = (k, patch) => setAnswers(prev => ({ ...prev, [k]: { ...(prev[k] || {}), ...patch } }));

  const answerTextFor = (q, k) => {
    const a = get(k);
    const type = q.type || "single";
    if (type === "multi") {
      const picked = (a.choices || []).filter(c => c !== OTHER);
      if ((a.choices || []).includes(OTHER) && a.other?.trim()) picked.push(a.other.trim());
      return picked.join(", ");
    }
    if (type === "single") return a.choice === OTHER ? (a.other || "").trim() : (a.choice || "");
    if (type === "yesno") return a.choice || "";
    return (a.value || "").toString().trim();
  };

  const complete = questions.every((q, i) => answerTextFor(q, key(q, i)).length > 0);

  const submit = () => {
    if (!complete || answered) return;
    const text = questions
      .map((q, i) => `${q.question}\n→ ${answerTextFor(q, key(q, i))}`)
      .join("\n\n");
    onSubmit(text);
  };

  const btnCls = (active) =>
    `px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all ${
      active ? "border-indigo-400 bg-indigo-50 text-indigo-700" : "border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
    } ${answered ? "opacity-60 pointer-events-none" : ""}`;

  return (
    <div className="mt-2 w-full bg-white border border-indigo-100 rounded-2xl shadow-sm overflow-hidden">
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-indigo-50/80 to-purple-50/60 border-b border-indigo-100/70 flex items-center gap-2">
        <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
        <p className="text-xs font-bold text-gray-800">Quick questions before I proceed</p>
      </div>

      <div className="px-3.5 py-3 space-y-4">
        {questions.map((q, i) => {
          const k = key(q, i);
          const a = get(k);
          const type = q.type || "single";
          return (
            <div key={k}>
              <p className="text-xs font-semibold text-gray-700 mb-1.5">{q.question}</p>

              {type === "single" && (
                <div className="flex flex-wrap gap-1.5">
                  {(q.options || []).map(opt => (
                    <button key={opt} onClick={() => set(k, { choice: opt })} className={btnCls(a.choice === opt)}>{opt}</button>
                  ))}
                  <button onClick={() => set(k, { choice: OTHER })} className={btnCls(a.choice === OTHER)}>Other…</button>
                </div>
              )}

              {type === "multi" && (
                <div className="flex flex-wrap gap-1.5">
                  {[...(q.options || []), OTHER].map(opt => {
                    const on = (a.choices || []).includes(opt);
                    return (
                      <button key={opt}
                        onClick={() => set(k, { choices: on ? (a.choices || []).filter(c => c !== opt) : [...(a.choices || []), opt] })}
                        className={btnCls(on)}>
                        {opt === OTHER ? "Other…" : opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {type === "yesno" && (
                <div className="flex gap-1.5">
                  <button onClick={() => set(k, { choice: "Yes" })} className={btnCls(a.choice === "Yes")}>Yes</button>
                  <button onClick={() => set(k, { choice: "No" })} className={btnCls(a.choice === "No")}>No</button>
                </div>
              )}

              {(type === "text" || type === "number" || type === "date" || type === "color") && (
                <input
                  type={type === "text" ? "text" : type}
                  value={a.value || (type === "color" ? "#7c3aed" : "")}
                  disabled={answered}
                  onChange={e => set(k, { value: e.target.value })}
                  placeholder={type === "text" ? "Type your answer…" : undefined}
                  className={`${type === "color" ? "w-10 h-8 p-0.5" : "w-full px-2.5 py-1.5"} text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300`}
                />
              )}

              {((type === "single" && a.choice === OTHER) || (type === "multi" && (a.choices || []).includes(OTHER))) && (
                <input
                  type="text"
                  value={a.other || ""}
                  disabled={answered}
                  onChange={e => set(k, { other: e.target.value })}
                  placeholder="Tell me more…"
                  className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-indigo-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  autoFocus
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="px-3 pb-3">
        {answered ? (
          <p className="text-[11px] text-green-600 flex items-center gap-1"><Check className="w-3 h-3" /> Answered</p>
        ) : (
          <button onClick={submit} disabled={!complete}
            className="w-full py-1.5 rounded-xl bg-gradient-to-br from-[#3a2a6b] to-[#241a45] text-white text-xs font-semibold hover:shadow-md disabled:opacity-40 transition-all">
            Send answers
          </button>
        )}
      </div>
    </div>
  );
}