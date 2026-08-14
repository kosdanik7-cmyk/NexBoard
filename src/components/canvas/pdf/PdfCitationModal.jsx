import React, { useState } from "react";
import { X, Copy, StickyNote, Check, AlertTriangle } from "lucide-react";
import { CITATION_STYLES, formatCitation, missingCitationFields } from "@/components/canvas/pdf/pdfReaderUtils";

const FIELDS = [
  ["authors", "Author(s)"], ["title", "Title"], ["year", "Year"],
  ["publication", "Publication"], ["publisher", "Publisher"], ["doi", "DOI"], ["url", "URL"],
];

// Citation generator: prefilled from extracted metadata, fully correctable,
// never invents missing fields — incomplete citations are clearly marked.
export default function PdfCitationModal({ meta: initialMeta, page, quote, canEdit, onAddSticky, onClose }) {
  const [meta, setMeta] = useState({ ...initialMeta });
  const [styleId, setStyleId] = useState("APA");
  const [copied, setCopied] = useState(false);

  const citation = formatCitation(styleId, meta, page);
  const missing = missingCitationFields(meta);

  const copy = () => {
    navigator.clipboard.writeText(citation);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5" onClick={e => e.stopPropagation()} style={{ animation: "popIn 0.15s ease" }}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-gray-900">Generate citation</h3>
          <button onClick={onClose} className="p-1 rounded text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex gap-1 mb-3">
          {CITATION_STYLES.map(s => (
            <button key={s} onClick={() => setStyleId(s)}
              className={`flex-1 py-1 rounded-lg text-[9px] font-bold transition-colors ${styleId === s ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
              {s}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 mb-3">
          {FIELDS.map(([key, label]) => (
            <div key={key} className={key === "title" ? "col-span-2" : ""}>
              <label className="text-[8px] font-bold text-gray-400 uppercase">{label}</label>
              <input value={meta[key] || ""} onChange={e => setMeta(m => ({ ...m, [key]: e.target.value }))}
                placeholder="—"
                className={`w-full text-[10px] border rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-purple-200 ${missingCitationFields(meta).includes(key) && ["authors", "title", "year"].includes(key) ? "border-amber-300 bg-amber-50/40" : "border-gray-200"}`} />
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-gray-50 border border-gray-100 p-3 mb-2">
          <p className="text-[10px] text-gray-700 leading-relaxed break-words">{citation || "Fill in the fields above to build the citation."}</p>
        </div>
        {missing.length > 0 && (
          <p className="text-[9px] text-amber-600 flex items-center gap-1 mb-3">
            <AlertTriangle className="w-3 h-3 flex-shrink-0" /> Incomplete citation — missing: {missing.join(", ")}. Only information found in the document was prefilled.
          </p>
        )}

        <div className="flex gap-2">
          <button onClick={copy} className="flex-1 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 flex items-center justify-center gap-1">
            {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />} {copied ? "Copied" : "Copy"}
          </button>
          {canEdit && (
            <button onClick={() => { onAddSticky(`${quote ? `"${quote.slice(0, 300)}"\n\n` : ""}${citation}`); onClose(); }}
              className="flex-1 py-2 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1" style={{ background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}>
              <StickyNote className="w-3.5 h-3.5" /> Add to canvas
            </button>
          )}
        </div>
      </div>
    </div>
  );
}