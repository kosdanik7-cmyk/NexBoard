import React from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Clock3, Download, ExternalLink, History, Link2 } from "lucide-react";
import OfficeEditorHost from "./OfficeEditorHost";

export default function OfficeFocusWorkspace({ object, onClose, onStatusChange }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col bg-slate-950/45 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Edit ${object.title || "office file"}`}>
      <div className="flex min-h-14 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:px-5">
        <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100" aria-label="Return to canvas">
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Return to canvas</span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{object.title || object.originalFilename || "Office file"}</p>
          <p className="truncate text-[11px] text-slate-500">{object.originalFilename || object.officeKind}</p>
        </div>
        <div className="hidden items-center gap-1 lg:flex">
          <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Version history"><History className="h-4 w-4" /></button>
          {object.sourceUrl && <a href={object.sourceUrl} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Open source"><Link2 className="h-4 w-4" /></a>}
          {object.src && <a href={object.src} download className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Download"><Download className="h-4 w-4" /></a>}
          {object.src && <a href={object.src} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Open file"><ExternalLink className="h-4 w-4" /></a>}
        </div>
      </div>
      <div className="min-h-0 flex-1 bg-slate-100 p-0 sm:p-3">
        <div className="mx-auto h-full w-full max-w-[1800px] overflow-hidden bg-white shadow-2xl sm:rounded-xl">
          <OfficeEditorHost assetId={object.assetId || object.asset_id} mode="edit" onStatusChange={onStatusChange} />
        </div>
      </div>
      <div className="flex min-h-9 items-center gap-2 border-t border-slate-200 bg-white px-4 text-xs text-slate-500">
        <Clock3 className="h-3.5 w-3.5" /> Office revisions save independently and never block canvas movement.
      </div>
    </div>,
    document.body,
  );
}
