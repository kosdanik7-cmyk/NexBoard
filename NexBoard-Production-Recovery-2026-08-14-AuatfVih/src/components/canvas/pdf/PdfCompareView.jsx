import React, { useState } from "react";
import { ArrowLeftRight, Link as LinkIcon, Unlink, Sparkles, Loader, ChevronLeft, ChevronRight, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { base44 } from "@/api/base44Client";

// Side-by-side document comparison: two PDFs (or two pages of the same PDF)
// with linked/independent paging, swap, and Valentara AI difference analysis.
export default function PdfCompareView({ pdfObjects, initialLeft, initialRight, onExit }) {
  const [leftId, setLeftId] = useState(initialLeft);
  const [rightId, setRightId] = useState(initialRight || initialLeft);
  const [pages, setPages] = useState({ left: 1, right: 1 });
  const [linked, setLinked] = useState(true);
  const [aiResult, setAiResult] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);

  const left = pdfObjects.find(o => o.id === leftId);
  const right = pdfObjects.find(o => o.id === rightId);

  const step = (side, delta) => {
    setPages(p => {
      if (linked) {
        return { left: Math.max(1, p.left + delta), right: Math.max(1, p.right + delta) };
      }
      return { ...p, [side]: Math.max(1, p[side] + delta) };
    });
  };

  const compareAI = async (wholeDoc) => {
    if (!left?.src || !right?.src || aiBusy) return;
    setAiBusy(true); setAiResult(null);
    try {
      const scope = wholeDoc
        ? "Compare these two PDF documents overall."
        : `Compare page ${pages.left} of the first PDF with page ${pages.right} of the second PDF.`;
      const text = await base44.integrations.Core.InvokeLLM({
        prompt: `${scope} Identify, based only on what you can actually read: added content, removed content, changed wording, and structural differences. Cite page numbers. If the documents are too different in structure for a reliable comparison, say so plainly instead of guessing.`,
        file_urls: [left.src, right.src],
      });
      setAiResult(String(text));
    } catch {
      setAiResult("⚠ Comparison failed — Valentara AI could not read one of the documents.");
    }
    setAiBusy(false);
  };

  const Pane = ({ side, obj, page }) => (
    <div className="flex-1 flex flex-col min-w-0 border-gray-200" style={side === "left" ? { borderRight: "1px solid #e5e7eb" } : {}}>
      <div className="px-2 py-1.5 bg-gray-50 border-b border-gray-100 flex items-center gap-1.5">
        <select value={side === "left" ? leftId : rightId}
          onChange={e => (side === "left" ? setLeftId(e.target.value) : setRightId(e.target.value))}
          className="flex-1 min-w-0 text-[9px] font-bold border border-gray-200 rounded-lg px-1.5 py-1 bg-white truncate">
          {pdfObjects.map(o => <option key={o.id} value={o.id}>{o.title || "PDF document"}</option>)}
        </select>
        <button onClick={() => step(side, -1)} className="p-1 rounded text-gray-400 hover:text-gray-700"><ChevronLeft className="w-3 h-3" /></button>
        <span className="text-[9px] font-mono text-gray-500">p.{page}</span>
        <button onClick={() => step(side, 1)} className="p-1 rounded text-gray-400 hover:text-gray-700"><ChevronRight className="w-3 h-3" /></button>
      </div>
      <div className="flex-1 bg-gray-100 min-h-0">
        {obj?.src
          ? <iframe key={`${obj.id}-${page}`} src={`${obj.src}#page=${page}`} title={obj.title || "PDF"} className="w-full h-full border-0" />
          : <div className="h-full flex items-center justify-center text-[10px] text-gray-400">No document selected</div>}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Compare toolbar */}
      <div className="px-3 py-1.5 bg-white border-b border-gray-100 flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-bold text-gray-600">Compare</span>
        <button onClick={() => { setLeftId(rightId); setRightId(leftId); setPages(p => ({ left: p.right, right: p.left })); }}
          className="flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 text-[9px] font-bold text-gray-500 hover:bg-gray-50" title="Swap sides">
          <ArrowLeftRight className="w-3 h-3" /> Swap
        </button>
        <button onClick={() => setLinked(l => !l)}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[9px] font-bold ${linked ? "border-purple-200 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}
          title={linked ? "Pages move together" : "Pages move independently"}>
          {linked ? <LinkIcon className="w-3 h-3" /> : <Unlink className="w-3 h-3" />} {linked ? "Linked pages" : "Independent"}
        </button>
        <span className="flex-1" />
        <button onClick={() => compareAI(false)} disabled={aiBusy}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-50 border border-purple-100 text-purple-700 text-[9px] font-bold disabled:opacity-50">
          {aiBusy ? <Loader className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Compare pages
        </button>
        <button onClick={() => compareAI(true)} disabled={aiBusy}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-50 border border-purple-100 text-purple-700 text-[9px] font-bold disabled:opacity-50">
          {aiBusy ? <Loader className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Compare documents
        </button>
        <button onClick={onExit} className="flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 text-[9px] font-bold text-gray-500 hover:bg-gray-50">
          <X className="w-3 h-3" /> Exit compare
        </button>
      </div>

      <div className="flex-1 flex min-h-0">
        <Pane side="left" obj={left} page={pages.left} />
        <Pane side="right" obj={right} page={pages.right} />
      </div>

      {aiResult && (
        <div className="max-h-44 overflow-y-auto border-t border-purple-100 bg-purple-50/50 px-4 py-2.5">
          <div className="flex items-center justify-between mb-1">
            <p className="text-[9px] font-bold text-purple-700 flex items-center gap-1"><Sparkles className="w-3 h-3" /> Valentara AI comparison</p>
            <button onClick={() => setAiResult(null)} className="p-0.5 text-purple-300 hover:text-purple-600"><X className="w-3 h-3" /></button>
          </div>
          <ReactMarkdown className="prose prose-xs max-w-none text-[10px] text-gray-700 [&_p]:my-1 [&_li]:my-0.5">{aiResult}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}