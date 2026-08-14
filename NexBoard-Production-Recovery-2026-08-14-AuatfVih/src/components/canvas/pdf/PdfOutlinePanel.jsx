import React, { useState } from "react";
import { List, Sparkles, Loader, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Document outline navigation. Uses the extracted outline; can ask Valentara AI
// to generate one when the PDF has no detectable structure (clearly labelled).
export default function PdfOutlinePanel({ docText, src, page, onGoToPage, onOutlineGenerated }) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const outline = docText?.outline || [];
  const filtered = query ? outline.filter(o => o.title?.toLowerCase().includes(query.toLowerCase())) : outline;

  const generateAI = async () => {
    setBusy(true); setError("");
    try {
      const res = /** @type {any} */ (await base44.integrations.Core.InvokeLLM({
        prompt: "Read this PDF and produce a navigational outline: an ordered array of {title, page} for its main sections and headings. Only include sections you can actually identify — do not invent structure.",
        file_urls: [src],
        response_json_schema: { type: "object", properties: { outline: { type: "array", items: { type: "object", properties: { title: { type: "string" }, page: { type: "number" } } } } } },
      }));
      const generated = (res.outline || []).map(o => ({ ...o, ai: true }));
      if (!generated.length) { setError("Valentara AI could not identify a reliable structure in this document."); }
      else onOutlineGenerated(generated);
    } catch {
      setError("Outline generation failed. Please try again.");
    }
    setBusy(false);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="p-2 border-b border-gray-100">
        <div className="relative">
          <Search className="w-3 h-3 text-gray-300 absolute left-2 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search outline…"
            className="w-full text-[10px] border border-gray-200 rounded-lg pl-6 pr-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-200" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {filtered.length === 0 && (
          <div className="text-center py-8">
            <List className="w-6 h-6 text-gray-200 mx-auto mb-2" />
            <p className="text-[10px] text-gray-400 mb-3">{outline.length ? "No outline entries match." : docText ? "No outline detected in this document." : "Extract the document text first (Text view) to enable the outline."}</p>
            {docText && !outline.length && (
              <button onClick={generateAI} disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-50 border border-purple-100 text-purple-700 text-[9px] font-bold disabled:opacity-50">
                {busy ? <Loader className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Generate with Valentara AI
              </button>
            )}
            {error && <p className="text-[9px] text-red-500 mt-2">{error}</p>}
          </div>
        )}
        {filtered.map((o, i) => (
          <button key={i} onClick={() => onGoToPage(o.page)}
            className={`w-full text-left px-2 py-1.5 rounded-lg text-[10px] flex items-center gap-2 transition-colors ${o.page === page ? "bg-purple-50 text-purple-700 font-bold" : "text-gray-600 hover:bg-gray-50"}`}>
            <span className="flex-1 truncate">{o.title}</span>
            {o.ai && <span className="text-[7px] font-bold text-purple-400 bg-purple-50 rounded px-1 flex-shrink-0">AI</span>}
            <span className="text-[8px] font-mono text-gray-400 flex-shrink-0">p.{o.page}</span>
          </button>
        ))}
        {filtered.some(o => o.ai) && <p className="text-[8px] text-gray-300 text-center mt-2">AI-generated outline — verify against the document.</p>}
      </div>
    </div>
  );
}
