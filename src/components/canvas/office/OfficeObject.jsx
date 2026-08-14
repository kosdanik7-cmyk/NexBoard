import React, { useEffect, useState } from "react";
import { Download, ExternalLink, FileOutput, FileText, Loader2, Maximize2, Presentation, RefreshCw, Table2 } from "lucide-react";
import OfficeEditorHost from "./OfficeEditorHost";
import OfficeFocusWorkspace from "./OfficeFocusWorkspace";
import { assetClient } from "@/api/backend/assetClient";
import { convertOfficeSourceToNative } from "@/lib/officeFileRegistry";

const KIND_META = {
  document: { label: "Document", Icon: FileText, accent: "#2563eb" },
  spreadsheet: { label: "Spreadsheet", Icon: Table2, accent: "#15803d" },
  presentation: { label: "Presentation", Icon: Presentation, accent: "#c2410c" },
};

function Status({ value }) {
  const label = {
    loading: "Opening",
    saving: "Saving",
    saved: "Saved",
    ready: "Ready",
    processing: "Processing",
    conflict: "Conflict",
    offline: "Offline",
    error: "Needs attention",
  }[value] || value || "Ready";
  return <span className="text-[10px] font-medium text-slate-500" role="status">{label}</span>;
}

export default function OfficeObject({ object, selected, hovered, onSelect, onUpdate, onDelete, locked, interactionMode = "object", onInteractionModeChange = null }) {
  const meta = KIND_META[object.officeKind] || KIND_META.document;
  const Icon = meta.Icon;
  const [focusOpen, setFocusOpen] = useState(false);
  const [editorStatus, setEditorStatus] = useState(object.status || "ready");
  const [converting, setConverting] = useState(false);
  const [conversionError, setConversionError] = useState("");

  useEffect(() => {
    if (interactionMode === "edit" && window.matchMedia?.("(max-width: 767px)").matches) setFocusOpen(true);
  }, [interactionMode]);

  // Older boards may have persisted the temporary upload status. Asking the
  // asset endpoint once both resumes interrupted processing and replaces that
  // stale label with the authoritative server status.
  useEffect(() => {
    const assetId = object.assetId || object.asset_id;
    if (!assetId || object.status !== "processing") return undefined;
    let active = true;
    assetClient.get(assetId).then(({ asset }) => {
      if (!active || !asset?.status) return;
      const nextStatus = asset.status === "failed" ? "error" : asset.status;
      setEditorStatus(nextStatus);
      if (nextStatus !== object.status) onUpdate?.({ status: nextStatus });
    }).catch(() => {
      if (active) setEditorStatus("error");
    });
    return () => { active = false; };
  }, [object.assetId, object.asset_id, object.status, onUpdate]);

  const closeFocus = () => {
    setFocusOpen(false);
    onInteractionModeChange?.("object");
  };

  const convertToNative = async (event) => {
    event.stopPropagation();
    const assetId = object.assetId || object.asset_id;
    if (!assetId) { setConversionError("The original source asset is unavailable."); return; }
    setConverting(true); setConversionError("");
    try {
      const access = await assetClient.access(assetId);
      const response = await fetch(access.url, { credentials: "omit" });
      if (!response.ok) throw new Error("The source file could not be downloaded for conversion.");
      const converted = await convertOfficeSourceToNative(object, await response.blob());
      onUpdate?.(converted);
    } catch (error) { setConversionError(error?.message || "The Office file could not be converted."); }
    finally { setConverting(false); }
  };

  return (
    <div
      className="absolute flex flex-col overflow-hidden rounded-xl border bg-white"
      style={{
        left: object.x, top: object.y, width: object.w || 560, height: object.h || 360,
        borderColor: selected ? "#7c3aed" : hovered ? "#c4b5fd" : "#e2e8f0",
        boxShadow: selected ? "0 0 0 2px #7c3aed, 0 14px 34px rgba(15,23,42,.14)" : "0 8px 24px rgba(15,23,42,.10)",
        zIndex: selected ? 28 : 8,
      }}
      onClick={(event) => { event.stopPropagation(); onSelect?.(); }}
    >
      <div className="flex min-h-10 flex-shrink-0 items-center gap-2 border-b border-slate-100 bg-white px-3">
        <Icon className="h-4 w-4 flex-shrink-0" style={{ color: meta.accent }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-slate-800">{object.title || object.originalFilename || meta.label}</p>
          <Status value={editorStatus} />
        </div>
        {interactionMode === "edit" && (
          <div className="flex items-center gap-0.5" data-context-ui="true">
            <button type="button" onClick={(event) => { event.stopPropagation(); setFocusOpen(true); }} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" title="Focus workspace"><Maximize2 className="h-3.5 w-3.5" /></button>
            {object.src && <a href={object.src} download onClick={(event) => event.stopPropagation()} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" title="Download"><Download className="h-3.5 w-3.5" /></a>}
            {object.sourceUrl && <a href={object.sourceUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" title="Open source"><ExternalLink className="h-3.5 w-3.5" /></a>}
            <button type="button" onClick={(event) => { event.stopPropagation(); onUpdate?.({ sourceRefreshRequestedAt: new Date().toISOString() }); }} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" title="Refresh source"><RefreshCw className="h-3.5 w-3.5" /></button>
            {object.nativeConversionAvailable && <button type="button" onClick={convertToNative} disabled={converting} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50" title="Convert to an independent native NexBoard copy; the original source remains stored">{converting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileOutput className="h-3.5 w-3.5" />}</button>}
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1 bg-slate-50">
        {conversionError && <div className="absolute inset-x-2 top-2 z-20 rounded-lg border border-red-100 bg-red-50 px-2 py-1.5 text-[9px] text-red-700">{conversionError}</div>}
        {interactionMode === "edit" ? (
          <OfficeEditorHost assetId={object.assetId || object.asset_id} onStatusChange={setEditorStatus} />
        ) : object.thumbnail ? (
          <img src={object.thumbnail} alt="" className="h-full w-full object-contain" loading="lazy" draggable="false" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
            <Icon className="h-10 w-10" style={{ color: meta.accent }} />
            <div>
              <p className="text-sm font-semibold text-slate-700">{meta.label} preview</p>
              <p className="mt-1 text-xs text-slate-500">Double-click to edit. The full editor stays unloaded while you move around the board.</p>
            </div>
          </div>
        )}
      </div>

      {focusOpen && <OfficeFocusWorkspace object={object} onClose={closeFocus} onStatusChange={setEditorStatus} />}
    </div>
  );
}
