import React, { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { FileText, ChevronLeft, ChevronRight, Maximize2, StickyNote, Sparkles, Trash2, Link2, Loader, BookOpen } from "lucide-react";

const NOTE_COLORS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#e9d5ff"];

// PDF object on the canvas: embedded viewer (native browser rendering with
// zoom, search & text selection), page-anchored annotations, annotation →
// canvas-object connections, and Valentara AI document summaries.
export default function PdfObject({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd, allObjects = [], onAddObject }) {
  const [showNotes, setShowNotes] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [linking, setLinking] = useState(null); // annotation id being linked
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const dragRef = useRef(null);

  const page = object.page || 1;
  const annotations = object.annotations || [];
  const pageNotes = annotations.filter(a => a.page === page);

  const setPage = (p) => onUpdate({ page: Math.max(1, p), __immediate: true });
  const saveAnnotations = (next) => onUpdate({ annotations: next, __immediate: true });

  // ── Header drag ──
  const onHeaderDown = (e) => {
    if (locked) return;
    // Don't start a drag (or capture the pointer) when a control was pressed —
    // pointer capture was swallowing all button/link clicks in the header.
    if (e.target.closest("button, a, input, select, textarea")) return;
    e.stopPropagation();
    onSelect();
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: object.x, oy: object.y };
    e.currentTarget.setPointerCapture(e.pointerId);
    onDragStart?.();
  };
  const onHeaderMove = (e) => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    onUpdate({ x: d.ox + (e.clientX - d.sx) / zoom, y: d.oy + (e.clientY - d.sy) / zoom });
  };
  const onHeaderUp = () => { if (dragRef.current) { dragRef.current = null; onDragEnd?.(); } };

  const addNote = () => {
    if (!noteText.trim()) return;
    saveAnnotations([...annotations, {
      id: `an_${Date.now()}`, page, text: noteText.trim(),
      color: NOTE_COLORS[annotations.length % NOTE_COLORS.length],
      kind: "note", created_at: new Date().toISOString(),
    }]);
    setNoteText("");
  };

  const linkAnnotation = async (annId, targetId) => {
    saveAnnotations(annotations.map(a => a.id === annId ? { ...a, linkedObjectId: targetId } : a));
    setLinking(null);
    // Persist the relationship so it shows in connection systems
    const user = await base44.auth.me().catch(() => null);
    if (user && object.project_id) {
      base44.entities.ObjectRelationship.create({
        project_id: object.project_id, source_object_id: object.id, target_object_id: targetId,
        relationship_type: "references", automatic: false, created_by: user.email,
        metadata: JSON.stringify({ annotation_id: annId, page }),
      }).catch(() => {});
    }
  };

  const runAI = async (mode) => {
    if (aiBusy || !object.src) return;
    setAiBusy(true);
    setAiError("");
    try {
      const prompt = mode === "page"
        ? `Summarize page ${page} of this PDF in 3-5 concise bullet points. State clearly that the summary covers page ${page}.`
        : `Summarize this entire PDF document. Give: 1) a one-sentence overview, 2) 4-6 key points, 3) which pages the main points come from.`;
      const text = await base44.integrations.Core.InvokeLLM({ prompt, file_urls: [object.src] });
      // Save as an AI annotation AND drop a summary sticky next to the PDF
      saveAnnotations([...annotations, { id: `an_${Date.now()}`, page: mode === "page" ? page : 1, text: String(text).slice(0, 1500), color: "#ede9fe", kind: "ai", created_at: new Date().toISOString() }]);
      onAddObject?.({
        id: `pdfsum_${Date.now()}`, type: "sticky",
        x: object.x + (object.w || 480) + 30, y: object.y,
        w: 260, h: 220, color: "#ede9fe",
        text: `AI summary (${mode === "page" ? `page ${page}` : "document"}):\n${String(text).slice(0, 500)}`,
      });
    } catch {
      setAiError("AI could not read this document.");
    }
    setAiBusy(false);
  };

  const linkables = allObjects.filter(o => ["sticky", "task", "doc", "textbox", "checklist"].includes(o.type) && o.id !== object.id).slice(0, 30);
  const src = object.src ? `${object.src}#page=${page}` : "";

  return (
    <div
      data-canvas-obj="true"
      className="absolute rounded-xl shadow-lg bg-white border overflow-hidden flex flex-col"
      style={{
        left: object.x, top: object.y, width: object.w || 480, height: object.h || 560,
        borderColor: selected ? "#7c3aed" : hovered ? "#c4b5fd" : "#e5e7eb",
        zIndex: selected ? 30 : 10,
      }}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
    >
      {/* Header (drag handle + controls) */}
      <div className="flex items-center gap-1 px-2 py-1.5 bg-gray-50 border-b border-gray-100 cursor-move flex-shrink-0 select-none"
        onPointerDown={onHeaderDown} onPointerMove={onHeaderMove} onPointerUp={onHeaderUp}>
        <FileText className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
        <span className="text-[10px] font-bold text-gray-600 truncate flex-1">{object.title || "PDF document"}</span>
        <button onClick={(e) => { e.stopPropagation(); setPage(page - 1); }} className="p-1 rounded text-gray-400 hover:text-gray-700" title="Previous page"><ChevronLeft className="w-3 h-3" /></button>
        <span className="text-[9px] font-mono text-gray-400">p.{page}</span>
        <button onClick={(e) => { e.stopPropagation(); setPage(page + 1); }} className="p-1 rounded text-gray-400 hover:text-gray-700" title="Next page"><ChevronRight className="w-3 h-3" /></button>
        <button onClick={(e) => { e.stopPropagation(); setShowNotes(s => !s); }}
          className={`p-1 rounded relative ${showNotes ? "text-purple-600 bg-purple-50" : "text-gray-400 hover:text-gray-700"}`} title="Annotations">
          <StickyNote className="w-3 h-3" />
          {annotations.length > 0 && <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-purple-500 text-white text-[7px] font-bold flex items-center justify-center">{annotations.length}</span>}
        </button>
        <button onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent("nexboard-open-pdf-reader", { detail: { objectId: object.id } })); }}
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-white text-[8px] font-bold flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }} title="Open in focused reader">
          <BookOpen className="w-2.5 h-2.5" /> Reader
        </button>
        <a href={object.src} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="p-1 rounded text-gray-400 hover:text-gray-700" title="Open full screen"><Maximize2 className="w-3 h-3" /></a>
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Viewer — native browser PDF rendering (zoom, search, text selection built in) */}
        <div className="flex-1 relative bg-gray-100">
          {src ? (
            <iframe key={`${page}`} src={src} title={object.title || "PDF"} className="w-full h-full border-0"
              style={{ pointerEvents: selected ? "auto" : "none" }} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-400">No PDF file attached</div>
          )}
          {/* Click-catcher when not selected so the object is selectable/draggable */}
          {!selected && <div className="absolute inset-0" onClick={(e) => { e.stopPropagation(); onSelect(); }} />}
        </div>

        {/* Annotations drawer */}
        {showNotes && (
          <div className="w-[180px] border-l border-gray-100 flex flex-col bg-white flex-shrink-0">
            <div className="px-2 py-1.5 border-b border-gray-50 flex items-center justify-between">
              <p className="text-[9px] font-bold text-gray-400 uppercase">Notes · p.{page}</p>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5">
              {pageNotes.length === 0 && <p className="text-[9px] text-gray-300 text-center py-3">No notes on this page</p>}
              {pageNotes.map(a => {
                const linked = a.linkedObjectId ? allObjects.find(o => o.id === a.linkedObjectId) : null;
                return (
                  <div key={a.id} className="p-1.5 rounded-lg text-[9px] leading-snug relative group" style={{ background: a.color || "#fef08a" }}>
                    {a.kind === "ai" && <span className="text-[8px] font-bold text-purple-700">AI · </span>}
                    <span className="text-gray-700 whitespace-pre-wrap break-words">{a.text.length > 220 ? a.text.slice(0, 220) + "…" : a.text}</span>
                    {linked && <p className="mt-1 text-[8px] font-bold text-gray-600 flex items-center gap-0.5"><Link2 className="w-2 h-2" /> {(linked.title || linked.text || linked.type).slice(0, 24)}</p>}
                    <div className="absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 flex">
                      <button onClick={(e) => { e.stopPropagation(); setLinking(linking === a.id ? null : a.id); }} className="p-0.5 text-gray-500 hover:text-purple-700" title="Connect to canvas object"><Link2 className="w-2.5 h-2.5" /></button>
                      <button onClick={(e) => { e.stopPropagation(); saveAnnotations(annotations.filter(x => x.id !== a.id)); }} className="p-0.5 text-gray-500 hover:text-red-600" title="Delete"><Trash2 className="w-2.5 h-2.5" /></button>
                    </div>
                    {linking === a.id && (
                      <div className="mt-1 bg-white rounded-lg border border-gray-200 max-h-24 overflow-y-auto">
                        {linkables.length === 0 && <p className="text-[8px] text-gray-400 p-1">No objects to link</p>}
                        {linkables.map(o => (
                          <button key={o.id} onClick={(e) => { e.stopPropagation(); linkAnnotation(a.id, o.id); }}
                            className="w-full text-left px-1.5 py-1 text-[8px] text-gray-600 hover:bg-purple-50 truncate">
                            {o.type}: {(o.title || o.text || "untitled").slice(0, 26)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="p-1.5 border-t border-gray-50 space-y-1">
              <textarea value={noteText} onChange={e => setNoteText(e.target.value)} rows={2} placeholder={`Note for page ${page}…`}
                onPointerDown={e => e.stopPropagation()}
                className="w-full text-[9px] border border-gray-200 rounded-lg px-1.5 py-1 resize-none focus:outline-none focus:ring-1 focus:ring-purple-200" />
              <button onClick={addNote} disabled={!noteText.trim()} className="w-full py-1 rounded-lg text-white text-[9px] font-bold disabled:opacity-40" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>Add note</button>
              <div className="flex gap-1">
                <button onClick={() => runAI("page")} disabled={aiBusy} className="flex-1 py-1 rounded-lg border border-purple-100 bg-purple-50 text-purple-700 text-[8px] font-bold flex items-center justify-center gap-0.5 disabled:opacity-50">
                  {aiBusy ? <Loader className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />} Page
                </button>
                <button onClick={() => runAI("doc")} disabled={aiBusy} className="flex-1 py-1 rounded-lg border border-purple-100 bg-purple-50 text-purple-700 text-[8px] font-bold flex items-center justify-center gap-0.5 disabled:opacity-50">
                  {aiBusy ? <Loader className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />} Summarize
                </button>
              </div>
              {aiError && <p className="text-[8px] text-red-500">{aiError}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
