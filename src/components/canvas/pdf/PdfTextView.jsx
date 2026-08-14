import React, { useState, useCallback } from "react";
import { Copy, StickyNote, Type, CheckSquare, MessageSquare, Quote, Sparkles, Highlighter } from "lucide-react";

// Extracted-text view: selectable OCR/AI text per page with a floating action
// bar that turns selections into highlights, notes, tasks, comments or citations.
export default function PdfTextView({ docText, page, highlights, searchQuery, canEdit, canComment, onAction, onGoToPage }) {
  const [sel, setSel] = useState(null); // { text }

  const pageEntry = docText?.pages?.find(p => p.page === page);

  const handleMouseUp = useCallback(() => {
    const text = window.getSelection()?.toString().trim();
    setSel(text && text.length > 2 ? { text: text.slice(0, 2000) } : null);
  }, []);

  const act = (action) => {
    if (!sel) return;
    onAction(action, sel.text, page);
    setSel(null);
    window.getSelection()?.removeAllRanges();
  };

  // Render page text with existing highlights marked
  const renderText = (text) => {
    const pageHls = (highlights || []).filter(h => h.page === page && h.quote);
    let segments = [{ text, mark: null }];
    pageHls.forEach(h => {
      const next = [];
      segments.forEach(seg => {
        if (seg.mark) { next.push(seg); return; }
        const idx = seg.text.indexOf(h.quote.slice(0, 300));
        if (idx === -1) { next.push(seg); return; }
        const qLen = Math.min(h.quote.length, 300);
        if (idx > 0) next.push({ text: seg.text.slice(0, idx), mark: null });
        next.push({ text: seg.text.slice(idx, idx + qLen), mark: h });
        if (idx + qLen < seg.text.length) next.push({ text: seg.text.slice(idx + qLen), mark: null });
      });
      segments = next;
    });
    // Search-term highlighting (from universal search deep links)
    const q = (searchQuery || "").trim().toLowerCase();
    if (q) {
      const next = [];
      segments.forEach(seg => {
        if (seg.mark) { next.push(seg); return; }
        let rest = seg.text;
        let idx = rest.toLowerCase().indexOf(q);
        while (idx !== -1) {
          if (idx > 0) next.push({ text: rest.slice(0, idx) });
          next.push({ text: rest.slice(idx, idx + q.length), search: true });
          rest = rest.slice(idx + q.length);
          idx = rest.toLowerCase().indexOf(q);
        }
        if (rest) next.push({ text: rest });
      });
      segments = next;
    }
    return segments.map((s, i) =>
      s.mark
        ? <mark key={i} title={s.mark.author_name ? `Highlighted by ${s.mark.author_name}` : "Highlight"} style={{ background: s.mark.color || "#fde047", borderRadius: 2, padding: "0 1px" }}>{s.text}</mark>
        : s.search
          ? <mark key={i} style={{ background: "#fdba74", borderRadius: 2, padding: "0 1px", outline: "1px solid #ea580c" }}>{s.text}</mark>
          : <span key={i}>{s.text}</span>
    );
  };

  if (!docText) return null;

  const ACTIONS = [
    { id: "copy", icon: Copy, label: "Copy", show: true },
    { id: "highlight", icon: Highlighter, label: "Highlight", show: canEdit },
    { id: "sticky", icon: StickyNote, label: "Sticky note", show: canEdit },
    { id: "textbox", icon: Type, label: "Text box", show: canEdit },
    { id: "task", icon: CheckSquare, label: "Task", show: canEdit },
    { id: "comment", icon: MessageSquare, label: "Comment", show: canComment },
    { id: "cite", icon: Quote, label: "Cite", show: true },
    { id: "ai", icon: Sparkles, label: "Ask AI", show: true },
  ].filter(a => a.show);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-gray-900 relative">
      <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
        <p className="text-[10px] text-amber-600 font-semibold">⚠ Extracted text — OCR/AI extraction may contain errors. Select text to create notes, tasks or comments.</p>
        {docText.pageCount > 0 && <span className="text-[10px] text-gray-400 font-mono flex-shrink-0 ml-2">{docText.pages.length} of {docText.pageCount} pages extracted</span>}
      </div>
      <div className="flex-1 overflow-y-auto p-6" onMouseUp={handleMouseUp}>
        {pageEntry?.text ? (
          <div className="max-w-2xl mx-auto text-sm text-gray-700 leading-relaxed whitespace-pre-wrap select-text">
            {renderText(pageEntry.text)}
          </div>
        ) : (
          <div className="text-center py-16">
            <p className="text-sm text-gray-400 mb-2">No extracted text for page {page}.</p>
            {docText.pages.length > 0 && (
              <button onClick={() => onGoToPage(docText.pages[0].page)} className="text-xs font-bold text-purple-600 hover:underline">
                Go to first extracted page (p.{docText.pages[0].page})
              </button>
            )}
          </div>
        )}
      </div>

      {sel && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-gray-900 text-white rounded-2xl shadow-2xl px-2 py-1.5 flex items-center gap-0.5 z-20" style={{ animation: "popIn 0.15s ease" }}>
          {ACTIONS.map(({ id, icon: Icon, label }) => (
            <button key={id} onClick={() => act(id)} className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-white/10 transition-colors" title={label}>
              <Icon className="w-3.5 h-3.5" />
              <span className="text-[8px] font-semibold">{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}