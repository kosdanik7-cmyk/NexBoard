import React, { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import { Sparkles, Loader, Send, StickyNote } from "lucide-react";
import { base44 } from "@/api/base44Client";

const SUMMARY_STYLES = ["Key points", "Short overview", "Detailed summary", "Study notes", "Executive summary", "Action items", "Main arguments", "Questions raised", "Simplified explanation"];
const SCOPES = [
  { id: "page", label: "Current page" },
  { id: "range", label: "Page range" },
  { id: "doc", label: "Full document" },
];

// Valentara AI document tools: grounded summaries and Q&A with page references.
export default function PdfAiPanel({ src, docTitle, page, prefill, onInsertSticky, canEdit }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [style, setStyle] = useState(SUMMARY_STYLES[0]);
  const [scope, setScope] = useState("page");
  const [range, setRange] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { if (prefill) setInput(prefill); }, [prefill]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const GROUNDING =
    `You are Valentara AI reviewing the attached PDF ("${docTitle || "document"}"). ` +
    "Answer ONLY from the document's content. Always cite the page number(s) you used, formatted like (p.5) or (pp.3–7). " +
    "If the document does not contain the requested information, say clearly: \"I could not find this in the document.\" " +
    "Never present outside knowledge as if it came from this PDF.";

  const run = async (prompt) => {
    if (busy || !prompt.trim()) return;
    setBusy(true);
    setMessages(m => [...m, { role: "user", text: prompt }]);
    setInput("");
    try {
      const text = await base44.integrations.Core.InvokeLLM({ prompt: `${GROUNDING}\n\nRequest: ${prompt}`, file_urls: [src] });
      setMessages(m => [...m, { role: "ai", text: String(text) }]);
    } catch {
      setMessages(m => [...m, { role: "ai", text: "⚠ Valentara AI could not read this document right now. Please retry.", error: true }]);
    }
    setBusy(false);
  };

  const summarise = () => {
    const scopeTxt = scope === "page" ? `page ${page} only` : scope === "range" ? `pages ${range || "1-5"} only` : "the entire document";
    run(`Summarise ${scopeTxt} in the style "${style}". Begin by stating exactly which pages you summarised, and do not claim coverage of pages you could not read.`);
  };

  return (
    <div className="h-full flex flex-col">
      {/* Summary controls */}
      <div className="p-2 border-b border-gray-100 space-y-1.5">
        <div className="flex gap-1">
          <select value={style} onChange={e => setStyle(e.target.value)} className="flex-1 text-[9px] border border-gray-200 rounded-lg px-1.5 py-1 bg-white">
            {SUMMARY_STYLES.map(s => <option key={s}>{s}</option>)}
          </select>
          <select value={scope} onChange={e => setScope(e.target.value)} className="text-[9px] border border-gray-200 rounded-lg px-1.5 py-1 bg-white">
            {SCOPES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
        <div className="flex gap-1">
          {scope === "range" && (
            <input value={range} onChange={e => setRange(e.target.value)} placeholder="e.g. 10-15" className="w-20 text-[9px] border border-gray-200 rounded-lg px-1.5 py-1" />
          )}
          <button onClick={summarise} disabled={busy}
            className="flex-1 py-1.5 rounded-lg text-white text-[9px] font-bold flex items-center justify-center gap-1 disabled:opacity-50"
            style={{ background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}>
            {busy ? <Loader className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Summarise
          </button>
        </div>
      </div>

      {/* Conversation */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {messages.length === 0 && (
          <div className="text-center py-8 px-3">
            <Sparkles className="w-6 h-6 text-purple-200 mx-auto mb-2" />
            <p className="text-[10px] text-gray-400">Ask anything about this document — answers cite the pages they come from.</p>
            <div className="mt-3 space-y-1">
              {["What is the main argument?", "What tasks can be created from this document?", "Where does it discuss the key findings?"].map(q => (
                <button key={q} onClick={() => run(q)} className="w-full text-left px-2 py-1.5 rounded-lg bg-gray-50 hover:bg-purple-50 text-[9px] text-gray-500">{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`rounded-xl p-2 text-[10px] leading-relaxed ${m.role === "user" ? "bg-purple-600 text-white ml-6" : m.error ? "bg-red-50 text-red-600 mr-4" : "bg-gray-50 text-gray-700 mr-4"}`}>
            {m.role === "ai" && !m.error ? (
              <>
                <ReactMarkdown className="prose prose-xs max-w-none [&_p]:my-1 [&_li]:my-0.5">{m.text}</ReactMarkdown>
                {canEdit && (
                  <button onClick={() => onInsertSticky(m.text)} className="mt-1.5 inline-flex items-center gap-1 text-[8px] font-bold text-purple-600 hover:underline">
                    <StickyNote className="w-2.5 h-2.5" /> Add to canvas as sticky note
                  </button>
                )}
              </>
            ) : m.text}
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-[9px] text-gray-400 px-2"><Loader className="w-3 h-3 animate-spin" /> Valentara AI is reading the document…</div>}
        <div ref={endRef} />
      </div>

      {/* Ask */}
      <div className="p-2 border-t border-gray-100 flex gap-1">
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask about this document…"
          onKeyDown={e => e.key === "Enter" && run(input)}
          className="flex-1 text-[10px] border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-200" />
        <button onClick={() => run(input)} disabled={busy || !input.trim()} className="px-2.5 rounded-lg text-white disabled:opacity-40" style={{ background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}>
          <Send className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}