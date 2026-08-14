import React, { useState, useEffect, useRef, useCallback } from "react";
import { Search, X, ChevronUp, ChevronDown, Crosshair, CaseSensitive, WholeWord, BoxSelect, Eye, FileText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { runSearch } from "./searchIndex";
import SearchIndicators from "./SearchIndicators";
import { SEARCH_PANEL_TOP_PX } from "./searchOverlayGeometry";

const SEARCH_PANEL_STYLE = /** @type {React.CSSProperties & {"--nexboard-search-panel-top": string}} */ ({
  "--nexboard-search-panel-top": `max(${SEARCH_PANEL_TOP_PX}px, calc(env(safe-area-inset-top, 0px) + 64px))`,
  top: "var(--nexboard-search-panel-top)",
  animation: "slideDown 0.18s ease",
});

// Ctrl/Cmd+K canvas search — rendered INSIDE the board container so overlays
// always align with the canvas. Navigating results glides the viewport
// smoothly so the object lands in the center of the screen.

function Toggle({ on, onClick, title, children }) {
  return (
    <button onClick={onClick} title={title}
      className={`px-1.5 py-1 rounded-lg flex items-center gap-1 text-[10px] font-semibold border transition-colors ${
        on ? "bg-indigo-50 border-indigo-300 text-indigo-700" : "border-gray-200 text-gray-400 hover:text-gray-600 hover:bg-gray-50"
      }`}>
      {children}
    </button>
  );
}

export default function CanvasSearch({ objects, pan, zoom, onPanChange, selectedIds, onClose, projectId }) {
  const [query, setQuery] = useState("");
  const [pdfTexts, setPdfTexts] = useState({}); // objectId → { pages, joined }
  const [opts, setOpts] = useState({ matchCase: false, exact: false, selectionOnly: false, visibleOnly: false, includeHidden: false });
  const [results, setResults] = useState([]);
  const [current, setCurrent] = useState(0);
  const inputRef = useRef(null);
  const animRef = useRef(null);
  const panRef = useRef(pan);
  useEffect(() => { panRef.current = pan; }, [pan]);

  const boardRect = () => document.querySelector("[data-canvas-bg]")?.getBoundingClientRect();

  useEffect(() => {
    inputRef.current?.focus();
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  // Load extracted PDF text once so search can look INSIDE documents
  useEffect(() => {
    if (!projectId) return;
    base44.entities.PdfDocText.filter({ project_id: projectId }).then(recs => {
      const map = {};
      (recs || []).forEach(r => {
        try {
          const pages = JSON.parse(r.pages || "[]");
          map[r.object_id] = { pages, joined: pages.map(p => p.text || "").join(" \n ") };
        } catch { /* unparsable extraction skipped */ }
      });
      setPdfTexts(map);
    }).catch(() => {});
  }, [projectId]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // ── Smooth glide: eases the viewport until the object is dead-center ──
  const glideTo = useCallback((obj) => {
    const rect = boardRect();
    if (!rect || !obj) return;
    const cx = obj.x + Math.abs(obj.w || 100) / 2;
    const cy = obj.y + Math.abs(obj.h || 60) / 2;
    const target = { x: rect.width / 2 - cx * zoom, y: rect.height / 2 - cy * zoom };
    cancelAnimationFrame(animRef.current);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced) { onPanChange(target); return; }
    const start = { ...panRef.current };
    const dx = target.x - start.x, dy = target.y - start.y;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    // Longer glide for longer distances (450–900ms), eased in-out
    const dist = Math.sqrt(dx * dx + dy * dy);
    const dur = Math.min(900, Math.max(450, dist * 0.35));
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; // easeInOutCubic
      onPanChange({ x: start.x + dx * e, y: start.y + dy * e });
      if (p < 1) animRef.current = requestAnimationFrame(step);
    };
    animRef.current = requestAnimationFrame(step);
  }, [zoom, onPanChange]);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      const rect = boardRect();
      const viewport = rect ? { x: -panRef.current.x / zoom, y: -panRef.current.y / zoom, w: rect.width / zoom, h: rect.height / zoom } : null;
      const extraTexts = {};
      Object.entries(pdfTexts).forEach(([id, v]) => { extraTexts[id] = v.joined; });
      const res = runSearch(objects, query, { ...opts, selectedIds, viewport, extraTexts });
      setResults(res);
      setCurrent(c => Math.min(c, Math.max(0, res.length - 1)));
    }, 150);
    return () => clearTimeout(t);
  }, [query, opts, objects, selectedIds, zoom, pdfTexts]);

  // Navigating automatically glides to the result
  const nav = (dir) => {
    if (!results.length) return;
    const next = (((current + dir) % results.length) + results.length) % results.length;
    setCurrent(next);
    glideTo(results[next]);
  };

  const handleIndicatorJump = (obj, idx) => {
    setCurrent(idx);
    glideTo(obj);
  };

  const toggle = (k) => setOpts(o => ({ ...o, [k]: !o[k] }));

  // When the current result is a PDF whose extracted text contains the query,
  // offer opening the focused reader at the matching page with the term highlighted.
  const activePdfMatch = (() => {
    const r = results[current];
    const q = query.trim().toLowerCase();
    if (!r || r.type !== "pdf" || !q) return null;
    const rec = pdfTexts[r.id];
    if (!rec) return null;
    const pg = rec.pages.find(p => (p.text || "").toLowerCase().includes(q));
    return pg ? { id: r.id, page: pg.page } : null;
  })();

  const openInPdf = () => {
    if (!activePdfMatch) return;
    window.dispatchEvent(new CustomEvent("nexboard-open-pdf-reader", { detail: { objectId: activePdfMatch.id, page: activePdfMatch.page, query: query.trim() } }));
    onClose();
  };

  return (
    <>
      {/* Slight darkening — canvas stays interactive underneath */}
      <div className="absolute inset-0 z-30 bg-black/10 pointer-events-none" style={{ animation: "fadeIn 0.15s ease" }} />

      <SearchIndicators results={results} current={current} pan={pan} zoom={zoom} onJump={handleIndicatorJump} />

      {/* Search panel */}
      <div className="absolute z-50 left-1/2 -translate-x-1/2 w-[620px] max-w-[94%]" style={SEARCH_PANEL_STYLE}
        onPointerDown={e => e.stopPropagation()}>
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-3.5 py-2.5">
            <Search className="w-4 h-4 text-indigo-500 flex-shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") { e.preventDefault(); nav(e.shiftKey ? -1 : 1); }
                if (e.key === "ArrowDown") { e.preventDefault(); nav(1); }
                if (e.key === "ArrowUp") { e.preventDefault(); nav(-1); }
              }}
              placeholder="Search anything on this canvas — text, tasks, documents, object types…"
              className="flex-1 text-sm text-gray-800 bg-transparent focus:outline-none placeholder:text-gray-400 min-w-0"
            />
            <span className="text-[11px] font-semibold text-gray-400 flex-shrink-0 tabular-nums">
              {query.trim() ? (results.length ? `${current + 1} of ${results.length}` : "No results") : ""}
            </span>
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <button onClick={() => nav(-1)} disabled={!results.length} title="Previous result (Shift+Enter)"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-30 transition-colors">
                <ChevronUp className="w-4 h-4" />
              </button>
              <button onClick={() => nav(1)} disabled={!results.length} title="Next result (Enter)"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-30 transition-colors">
                <ChevronDown className="w-4 h-4" />
              </button>
              <button onClick={() => glideTo(results[current])} disabled={!results.length} title="Glide to result"
                className="p-1.5 rounded-lg text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 disabled:opacity-30 transition-colors">
                <Crosshair className="w-4 h-4" />
              </button>
              <button onClick={onClose} title="Close (Esc)"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3.5 pb-2.5 flex-wrap">
            <Toggle on={opts.matchCase} onClick={() => toggle("matchCase")} title="Match case">
              <CaseSensitive className="w-3 h-3" /> Case
            </Toggle>
            <Toggle on={opts.exact} onClick={() => toggle("exact")} title="Exact whole-word match">
              <WholeWord className="w-3 h-3" /> Exact
            </Toggle>
            <Toggle on={opts.selectionOnly} onClick={() => toggle("selectionOnly")} title="Search only the current selection">
              <BoxSelect className="w-3 h-3" /> Selection
            </Toggle>
            <Toggle on={opts.visibleOnly} onClick={() => toggle("visibleOnly")} title="Search only what's visible on screen">
              <Eye className="w-3 h-3" /> Visible only
            </Toggle>
            <Toggle on={opts.includeHidden} onClick={() => toggle("includeHidden")} title="Include hidden objects">
              Hidden
            </Toggle>
            {activePdfMatch && (
              <button onClick={openInPdf}
                className="px-2 py-1 rounded-lg flex items-center gap-1 text-[10px] font-bold bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 transition-colors">
                <FileText className="w-3 h-3" /> Found inside PDF — open at p.{activePdfMatch.page}
              </button>
            )}
            <span className="ml-auto text-[9px] text-gray-300 font-medium">Enter glides to next · Shift+Enter previous · Esc close</span>
          </div>
        </div>
      </div>
    </>
  );
}
