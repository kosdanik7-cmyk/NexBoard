import React, { useState, useEffect, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import {
  X, ChevronLeft, ChevronRight, MessageSquare, List, Sparkles, FileText,
  Columns2, Download, Loader, ScanText, RotateCcw, BookOpen, Eye,
} from "lucide-react";
import { extractDocText, parseDocText, HIGHLIGHT_COLORS, splitForTask, sourceLine } from "@/components/canvas/pdf/pdfReaderUtils";
import { exportAnnotationReport } from "@/components/canvas/pdf/pdfExport";
import PdfTextView from "@/components/canvas/pdf/PdfTextView";
import PdfCommentsPanel from "@/components/canvas/pdf/PdfCommentsPanel";
import PdfOutlinePanel from "@/components/canvas/pdf/PdfOutlinePanel";
import PdfAiPanel from "@/components/canvas/pdf/PdfAiPanel";
import PdfCitationModal from "@/components/canvas/pdf/PdfCitationModal";
import PdfCompareView from "@/components/canvas/pdf/PdfCompareView";

// Focused PDF reader: full-screen overlay with multi-document tabs, per-tab
// state preservation, extraction (OCR), threaded comments, outline, AI tools,
// comparison mode, annotation export and per-user reading progress.
// Closing simply unmounts the overlay — canvas position and zoom are untouched.
export default function PdfReader({ pdfObjects, initialId, initialPage, searchQuery, projectId, user, myRole, onAddObject, onClose }) {
  const [openIds, setOpenIds] = useState([initialId]);
  const [activeId, setActiveId] = useState(initialId);
  const [closedStack, setClosedStack] = useState([]);
  // Deep links (e.g. from universal search) open at the matching page in text view
  const [docStates, setDocStates] = useState(
    (initialPage || searchQuery) ? { [initialId]: { page: initialPage || 1, view: searchQuery ? "text" : "doc", panel: "comments" } } : {}
  ); // per-doc: { page, view, panel }
  const [searchTerm, setSearchTerm] = useState(searchQuery || "");
  const [annotations, setAnnotations] = useState([]);
  const [docTexts, setDocTexts] = useState({}); // object_id → parsed doc text
  const [docTextRecords, setDocTextRecords] = useState({}); // object_id → raw record
  const [extracting, setExtracting] = useState({});
  const [readers, setReaders] = useState([]); // other users' reading states
  const [compare, setCompare] = useState(false);
  const [citation, setCitation] = useState(null); // { quote, page }
  const [aiPrefill, setAiPrefill] = useState("");
  const [showExportMenu, setShowExportMenu] = useState(false);
  const readingRecRef = useRef({}); // object_id → PdfReadingState record id

  const canComment = myRole !== "Viewer";
  const canEdit = !["Viewer", "Commenter"].includes(myRole);

  const active = pdfObjects.find(o => o.id === activeId);
  const state = docStates[activeId] || { page: 1, view: "doc", panel: "comments" };
  const setState = useCallback((id, patch) => setDocStates(s => ({ ...s, [id]: { ...(s[id] || { page: 1, view: "doc", panel: "comments" }), ...patch } })), []);
  const docText = docTexts[activeId];

  // ── Load annotations + doc texts + subscribe for realtime collaboration ──
  useEffect(() => {
    let alive = true;
    base44.entities.PdfAnnotation.filter({ project_id: projectId }).then(a => alive && setAnnotations(a || [])).catch(() => {});
    base44.entities.PdfDocText.filter({ project_id: projectId }).then(recs => {
      if (!alive) return;
      const byId = {}, raw = {};
      (recs || []).forEach(r => { byId[r.object_id] = parseDocText(r); raw[r.object_id] = r; });
      setDocTexts(byId); setDocTextRecords(raw);
    }).catch(() => {});
    const unsubAnn = base44.entities.PdfAnnotation.subscribe((ev) => {
      if (ev.data?.project_id !== projectId) return;
      setAnnotations(prev => {
        if (ev.type === "create") return prev.some(a => a.id === ev.data.id) ? prev : [...prev, ev.data];
        if (ev.type === "update") return prev.map(a => a.id === ev.data.id ? ev.data : a);
        if (ev.type === "delete") return prev.filter(a => a.id !== ev.data.id);
        return prev;
      });
    });
    const unsubRead = base44.entities.PdfReadingState.subscribe((ev) => {
      if (ev.data?.project_id !== projectId) return;
      setReaders(prev => {
        const rest = prev.filter(r => r.id !== ev.data.id);
        return ev.type === "delete" ? rest : [...rest, ev.data];
      });
    });
    base44.entities.PdfReadingState.filter({ project_id: projectId }).then(r => alive && setReaders(r || [])).catch(() => {});
    return () => { alive = false; unsubAnn(); unsubRead(); };
  }, [projectId]);

  // ── Reading progress: upsert my state per active document ──
  const syncReading = useCallback(async (objectId, page, extra = {}) => {
    if (!user?.email) return;
    try {
      let recId = readingRecRef.current[objectId];
      if (!recId) {
        const found = await base44.entities.PdfReadingState.filter({ project_id: projectId, object_id: objectId, user_email: user.email });
        if (found?.length) recId = found[0].id;
      }
      /** @type {any} */
      const payload = { current_page: page, last_opened: new Date().toISOString(), reading_now: true, user_name: user.full_name || user.email, ...extra };
      if (recId) {
        const mine = readers.find(r => r.id === recId);
        payload.furthest_page = Math.max(mine?.furthest_page || 1, page);
        await base44.entities.PdfReadingState.update(recId, payload);
      } else {
        const rec = await base44.entities.PdfReadingState.create({ project_id: projectId, object_id: objectId, user_email: user.email, furthest_page: page, status: "in_progress", ...payload });
        recId = rec.id;
      }
      readingRecRef.current[objectId] = recId;
    } catch { /* progress is best-effort */ }
  }, [projectId, user, readers]);

  useEffect(() => { if (activeId) syncReading(activeId, state.page); }, [activeId, state.page]);  
  useEffect(() => () => {
    Object.values(readingRecRef.current).forEach(id => base44.entities.PdfReadingState.update(id, { reading_now: false }).catch(() => {}));
  }, []);

  // Escape closes reader (or exits compare first)
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") { if (compare) setCompare(false); else onClose(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [compare, onClose]);

  // ── Tab management ──
  const openTab = (id) => { setOpenIds(ids => ids.includes(id) ? ids : [...ids, id]); setActiveId(id); };
  const closeTab = (id) => {
    setClosedStack(s => [id, ...s.filter(x => x !== id)].slice(0, 5));
    setOpenIds(ids => {
      const next = ids.filter(x => x !== id);
      if (!next.length) { onClose(); return ids; }
      if (id === activeId) setActiveId(next[next.length - 1]);
      return next;
    });
  };
  const reopenClosed = () => {
    const [id, ...rest] = closedStack;
    if (!id) return;
    setClosedStack(rest);
    openTab(id);
  };

  // ── Extraction (OCR) ──
  const runExtraction = async (obj) => {
    if (!obj?.src || extracting[obj.id]) return;
    setExtracting(e => ({ ...e, [obj.id]: true }));
    try {
      const saved = await extractDocText({ src: obj.src, projectId, objectId: obj.id, userEmail: user?.email, existing: docTextRecords[obj.id] });
      setDocTextRecords(r => ({ ...r, [obj.id]: saved }));
      setDocTexts(t => ({ ...t, [obj.id]: parseDocText(saved) }));
      setState(obj.id, { view: "text" });
    } catch {
      alert("Text extraction failed — the document may be damaged or unreadable. Please retry.");
    }
    setExtracting(e => ({ ...e, [obj.id]: false }));
  };

  const saveOutline = async (generated) => {
    const rec = docTextRecords[activeId];
    if (!rec) return;
    const updated = await base44.entities.PdfDocText.update(rec.id, { outline: JSON.stringify(generated) }).catch(() => null);
    if (updated) { setDocTextRecords(r => ({ ...r, [activeId]: updated })); setDocTexts(t => ({ ...t, [activeId]: parseDocText(updated) })); }
  };

  // ── Annotation CRUD (idempotent-friendly; realtime handled by subscription) ──
  const createAnnotation = async (data) => {
    const rec = await base44.entities.PdfAnnotation.create({
      project_id: projectId, object_id: activeId,
      author_email: user?.email, author_name: user?.full_name || user?.email,
      ...data,
    }).catch(() => null);
    if (rec) setAnnotations(prev => prev.some(a => a.id === rec.id) ? prev : [...prev, rec]);
    return rec;
  };
  const updateAnnotation = (id, patch) => {
    setAnnotations(prev => prev.map(a => a.id === id ? { ...a, ...patch } : a));
    base44.entities.PdfAnnotation.update(id, patch).catch(() => {});
  };
  const deleteAnnotation = (id) => {
    setAnnotations(prev => prev.filter(a => a.id !== id && a.parent_id !== id));
    base44.entities.PdfAnnotation.delete(id).catch(() => {});
  };

  // ── Selection actions from the text view ──
  const placeBeside = (i = 0) => ({ x: (active?.x || 0) + (active?.w || 480) + 30, y: (active?.y || 0) + i * 30 });
  const linkToSource = async (newObjectId, page, annotationId) => {
    base44.entities.ObjectRelationship.create({
      project_id: projectId, source_object_id: activeId, target_object_id: newObjectId,
      relationship_type: "references", automatic: false, created_by: user?.email,
      metadata: JSON.stringify({ page, annotation_id: annotationId || null, source: "pdf_reader" }),
    }).catch(() => {});
  };

  const handleTextAction = async (action, text, page) => {
    const stamp = Date.now().toString();
    const src = sourceLine(active?.title, page);
    if (action === "copy") { navigator.clipboard.writeText(text); return; }
    if (action === "highlight") {
      await createAnnotation({ kind: "highlight", page, quote: text.slice(0, 600), color: HIGHLIGHT_COLORS[annotations.length % HIGHLIGHT_COLORS.length] });
      return;
    }
    if (action === "comment") { await createAnnotation({ kind: "comment", page, quote: text.slice(0, 400), text: "" }); setState(activeId, { panel: "comments" }); return; }
    if (action === "cite") { setCitation({ quote: text, page }); return; }
    if (action === "ai") { setAiPrefill(`Explain this passage from page ${page}: "${text.slice(0, 500)}"`); setState(activeId, { panel: "ai" }); return; }

    // Canvas object creation (sticky / textbox / task) with source link preserved
    const ann = await createAnnotation({ kind: "highlight", page, quote: text.slice(0, 600), color: "#fde047", linked_object_id: stamp });
    if (action === "sticky") {
      onAddObject({ id: stamp, type: "sticky", ...placeBeside(), w: 240, h: 190, color: "#fef08a", text: `"${text.slice(0, 400)}"\n${src}`, pdfSource: { objectId: activeId, page } });
    } else if (action === "textbox") {
      onAddObject({ id: stamp, type: "textbox", ...placeBeside(), w: 280, h: 100, fontSize: 14, color: "#111827", text: `${text.slice(0, 500)}\n${src}`, pdfSource: { objectId: activeId, page } });
    } else if (action === "task") {
      const { title, description } = splitForTask(text);
      onAddObject({
        id: stamp, type: "task", ...placeBeside(), w: 260, h: 150, title,
        description: `${description}${description ? "\n\n" : ""}${src}`,
        status: "not_started", priority: "normal", assignee: "", due_date: "", start_date: "",
        completed: false, completion: 0, tags: ["from-pdf"], subtasks: [], dependencies: [], attachments: [],
        created_by: user?.email || "", created_at: new Date().toISOString(), pdfSource: { objectId: activeId, page },
      });
    }
    linkToSource(stamp, page, ann?.id);
  };

  const insertAiSticky = (text) => {
    const stamp = Date.now().toString();
    onAddObject({ id: stamp, type: "sticky", ...placeBeside(), w: 260, h: 220, color: "#ede9fe", text: `${text.slice(0, 500)}\n${sourceLine(active?.title, state.page)}`, pdfSource: { objectId: activeId, page: state.page } });
    linkToSource(stamp, state.page);
  };

  // ── Derived counts / presence ──
  const docAnnotations = annotations.filter(a => a.object_id === activeId);
  const countsFor = (id) => annotations.filter(a => a.object_id === id && !a.parent_id).length;
  const otherReaders = readers.filter(r => r.reading_now && r.object_id === activeId && r.user_email !== user?.email && r.last_opened && (Date.now() - new Date(r.last_opened).getTime()) < 5 * 60000);
  const myReading = readers.find(r => r.object_id === activeId && r.user_email === user?.email);
  const pageCount = docText?.pageCount || 0;
  const progressPct = pageCount ? Math.min(100, Math.round(((myReading?.furthest_page || state.page) / pageCount) * 100)) : null;

  const PANELS = [
    { id: "comments", icon: MessageSquare, label: "Comments" },
    { id: "outline", icon: List, label: "Outline" },
    { id: "ai", icon: Sparkles, label: "Valentara AI" },
  ];

  return (
    <div className="fixed inset-0 z-[60] bg-gray-900/50 flex flex-col" style={{ animation: "fadeIn 0.15s ease" }}>
      <div className="flex-1 m-3 md:m-5 bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden min-h-0" role="dialog" aria-label="PDF reader">
        {/* ── Tab bar ── */}
        <div className="flex items-center bg-gray-50 border-b border-gray-200 pl-2 pr-1 flex-shrink-0">
          <div className="flex-1 flex items-center gap-0.5 overflow-x-auto py-1">
            {openIds.map(id => {
              const o = pdfObjects.find(p => p.id === id);
              const n = countsFor(id);
              return (
                <div key={id} onClick={() => setActiveId(id)}
                  className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer flex-shrink-0 max-w-[180px] ${id === activeId ? "bg-white shadow-sm border border-gray-200" : "hover:bg-gray-100"}`}>
                  <FileText className="w-3 h-3 text-red-500 flex-shrink-0" />
                  <span className={`text-[10px] font-bold truncate ${id === activeId ? "text-gray-800" : "text-gray-500"}`}>{o?.title || "PDF"}</span>
                  {n > 0 && <span className="text-[8px] font-bold text-purple-600 bg-purple-50 rounded-full px-1 flex-shrink-0">{n}</span>}
                  <button onClick={(e) => { e.stopPropagation(); closeTab(id); }} className="p-0.5 rounded text-gray-300 hover:text-gray-600 opacity-0 group-hover:opacity-100 flex-shrink-0" aria-label="Close tab"><X className="w-2.5 h-2.5" /></button>
                </div>
              );
            })}
            {/* Open more documents */}
            {pdfObjects.filter(o => !openIds.includes(o.id)).length > 0 && (
              <select value="" onChange={e => e.target.value && openTab(e.target.value)}
                className="text-[9px] text-gray-400 bg-transparent border border-dashed border-gray-300 rounded-lg px-1.5 py-1 ml-1 flex-shrink-0">
                <option value="">+ Open PDF…</option>
                {pdfObjects.filter(o => !openIds.includes(o.id)).map(o => <option key={o.id} value={o.id}>{o.title || "PDF document"}</option>)}
              </select>
            )}
            {closedStack.length > 0 && (
              <button onClick={reopenClosed} className="flex items-center gap-1 px-1.5 py-1 rounded-lg text-[9px] text-gray-400 hover:text-gray-600 flex-shrink-0" title="Reopen closed tab">
                <RotateCcw className="w-2.5 h-2.5" /> Reopen
              </button>
            )}
          </div>
          {pdfObjects.length > 1 && (
            <button onClick={() => setCompare(c => !c)}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[9px] font-bold mr-1 ${compare ? "bg-purple-600 text-white" : "text-gray-500 hover:bg-gray-100"}`} title="Side-by-side comparison">
              <Columns2 className="w-3 h-3" /> Compare
            </button>
          )}
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100" title="Close and return to canvas (Esc)" aria-label="Close reader"><X className="w-4 h-4" /></button>
        </div>

        {compare ? (
          <PdfCompareView pdfObjects={pdfObjects} initialLeft={activeId} initialRight={openIds.find(id => id !== activeId) || pdfObjects.find(o => o.id !== activeId)?.id} onExit={() => setCompare(false)} />
        ) : (
          <>
            {/* ── Controls bar ── */}
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100 flex-wrap flex-shrink-0">
              <div className="flex items-center gap-0.5">
                <button onClick={() => setState(activeId, { page: Math.max(1, state.page - 1) })} className="p-1 rounded text-gray-400 hover:text-gray-700" aria-label="Previous page"><ChevronLeft className="w-3.5 h-3.5" /></button>
                <input type="number" min={1} value={state.page}
                  onChange={e => setState(activeId, { page: Math.max(1, parseInt(e.target.value) || 1) })}
                  className="w-11 text-center text-[10px] font-mono border border-gray-200 rounded-lg py-0.5" aria-label="Page number" />
                <span className="text-[10px] text-gray-400 font-mono">{pageCount ? `/ ${pageCount}` : ""}</span>
                <button onClick={() => setState(activeId, { page: state.page + 1 })} className="p-1 rounded text-gray-400 hover:text-gray-700" aria-label="Next page"><ChevronRight className="w-3.5 h-3.5" /></button>
              </div>

              <div className="flex items-center rounded-lg border border-gray-200 overflow-hidden">
                <button onClick={() => setState(activeId, { view: "doc" })} className={`px-2 py-1 text-[9px] font-bold flex items-center gap-1 ${state.view === "doc" ? "bg-gray-800 text-white" : "text-gray-500 hover:bg-gray-50"}`}><Eye className="w-3 h-3" /> Document</button>
                <button onClick={() => docText ? setState(activeId, { view: "text" }) : runExtraction(active)} className={`px-2 py-1 text-[9px] font-bold flex items-center gap-1 ${state.view === "text" ? "bg-gray-800 text-white" : "text-gray-500 hover:bg-gray-50"}`}>
                  {extracting[activeId] ? <Loader className="w-3 h-3 animate-spin" /> : <ScanText className="w-3 h-3" />} Text
                </button>
              </div>

              {!docText && !extracting[activeId] && (
                <button onClick={() => runExtraction(active)} className="text-[9px] font-bold text-purple-600 bg-purple-50 border border-purple-100 rounded-lg px-2 py-1 flex items-center gap-1">
                  <ScanText className="w-3 h-3" /> Run OCR / extract text
                </button>
              )}
              {extracting[activeId] && <span className="text-[9px] text-gray-400 flex items-center gap-1"><Loader className="w-3 h-3 animate-spin" /> Extracting text — this can take a minute for scanned documents…</span>}
              {searchTerm && (
                <span className="flex items-center gap-1 text-[9px] font-bold text-orange-700 bg-orange-50 border border-orange-200 rounded-full px-2 py-0.5">
                  Highlighting “{searchTerm}”
                  <button onClick={() => setSearchTerm("")} className="hover:text-orange-900" aria-label="Clear search highlight"><X className="w-2.5 h-2.5" /></button>
                </span>
              )}

              <span className="flex-1" />

              {/* Presence (subtle) */}
              {otherReaders.slice(0, 2).map(r => (
                <span key={r.id} className="text-[9px] text-gray-400 hidden md:inline">{(r.user_name || r.user_email || "").split(" ")[0]} is on p.{r.current_page}</span>
              ))}

              {/* Reading progress + manual status */}
              {progressPct != null && (
                <span className="text-[9px] text-gray-400 font-mono flex items-center gap-1"><BookOpen className="w-3 h-3" /> {progressPct}%</span>
              )}
              <select value={myReading?.status || "in_progress"}
                onChange={e => syncReading(activeId, state.page, { status: e.target.value })}
                className="text-[9px] border border-gray-200 rounded-lg px-1 py-0.5 bg-white text-gray-500" aria-label="Reading status">
                <option value="unread">Unread</option>
                <option value="in_progress">In progress</option>
                <option value="complete">Complete</option>
              </select>

              {/* Export */}
              <div className="relative">
                <button onClick={() => setShowExportMenu(s => !s)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50" title="Export" aria-label="Export options"><Download className="w-3.5 h-3.5" /></button>
                {showExportMenu && (
                  <div className="absolute right-0 top-8 bg-white border border-gray-200 rounded-xl shadow-xl z-30 w-52 p-1" onMouseLeave={() => setShowExportMenu(false)}>
                    <button onClick={() => { window.open(active?.src, "_blank"); setShowExportMenu(false); }} className="w-full text-left px-2 py-1.5 rounded-lg text-[10px] text-gray-600 hover:bg-gray-50">Download original PDF</button>
                    <button onClick={() => { exportAnnotationReport({ docTitle: active?.title, annotations: docAnnotations, options: { includeResolved: true } }); setShowExportMenu(false); }} className="w-full text-left px-2 py-1.5 rounded-lg text-[10px] text-gray-600 hover:bg-gray-50">Annotation report (all)</button>
                    <button onClick={() => { exportAnnotationReport({ docTitle: active?.title, annotations: docAnnotations, options: { includeResolved: false } }); setShowExportMenu(false); }} className="w-full text-left px-2 py-1.5 rounded-lg text-[10px] text-gray-600 hover:bg-gray-50">Annotation report (open only)</button>
                  </div>
                )}
              </div>
            </div>

            {/* ── Main area ── */}
            <div className="flex-1 flex min-h-0">
              <div className="flex-1 min-w-0 bg-gray-100">
                {/* Keep every open tab's iframe mounted so switching never reloads */}
                {openIds.map(id => {
                  const o = pdfObjects.find(p => p.id === id);
                  const st = docStates[id] || { page: 1, view: "doc" };
                  const isActive = id === activeId;
                  return (
                    <div key={id} className="w-full h-full" style={{ display: isActive ? "block" : "none" }}>
                      {isActive && st.view === "text" ? (
                        <PdfTextView docText={docTexts[id]} page={st.page}
                          highlights={annotations.filter(a => a.object_id === id && a.kind === "highlight")}
                          searchQuery={searchTerm}
                          canEdit={canEdit} canComment={canComment}
                          onAction={handleTextAction} onGoToPage={(p) => setState(id, { page: p })} />
                      ) : o?.src ? (
                        <iframe key={`${id}-${st.page}`} src={`${o.src}#page=${st.page}`} title={o.title || "PDF"} className="w-full h-full border-0" />
                      ) : (
                        <div className="h-full flex items-center justify-center text-xs text-gray-400">This PDF has no file attached — it may be damaged or still uploading.</div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Side panel */}
              <div className="w-[270px] border-l border-gray-200 flex flex-col flex-shrink-0 bg-white">
                <div className="flex border-b border-gray-100">
                  {PANELS.map(({ id, icon: Icon, label }) => (
                    <button key={id} onClick={() => setState(activeId, { panel: id })}
                      className={`flex-1 py-2 text-[9px] font-bold flex items-center justify-center gap-1 border-b-2 ${state.panel === id ? "border-purple-500 text-purple-700" : "border-transparent text-gray-400 hover:text-gray-600"}`}>
                      <Icon className="w-3 h-3" /> {label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 min-h-0">
                  {state.panel === "comments" && (
                    <PdfCommentsPanel annotations={docAnnotations} page={state.page} user={user} canComment={canComment}
                      onCreate={createAnnotation} onUpdate={updateAnnotation} onDelete={deleteAnnotation}
                      onGoToPage={(p) => setState(activeId, { page: p || 1 })} />
                  )}
                  {state.panel === "outline" && (
                    <PdfOutlinePanel docText={docText} src={active?.src} page={state.page}
                      onGoToPage={(p) => setState(activeId, { page: p || 1 })} onOutlineGenerated={saveOutline} />
                  )}
                  {state.panel === "ai" && (
                    <PdfAiPanel src={active?.src} docTitle={active?.title} page={state.page}
                      prefill={aiPrefill} onInsertSticky={insertAiSticky} canEdit={canEdit} />
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {citation && (
        <PdfCitationModal meta={docText?.meta || {}} page={citation.page} quote={citation.quote} canEdit={canEdit}
          onAddSticky={(text) => {
            const stamp = Date.now().toString();
            onAddObject({ id: stamp, type: "sticky", x: (active?.x || 0) + (active?.w || 480) + 30, y: active?.y || 0, w: 260, h: 200, color: "#bfdbfe", text, pdfSource: { objectId: activeId, page: citation.page } });
            linkToSource(stamp, citation.page);
          }}
          onClose={() => setCitation(null)} />
      )}
    </div>
  );
}
