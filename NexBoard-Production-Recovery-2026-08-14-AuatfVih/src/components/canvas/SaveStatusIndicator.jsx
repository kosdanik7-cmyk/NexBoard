import React, { useState } from "react";
import { AlertTriangle, Cloud, HardDriveDownload, Loader, WifiOff, X } from "lucide-react";

export default function SaveStatusIndicator({ status, revision = 0, hasPendingSync, isOnline, connectionState = isOnline ? "online" : "browser_offline", onRetry, onExportRecovery, onImportRecovery, recoveryIssues = [], onRetryRecovery }) {
  const [open, setOpen] = useState(false);
  const cfg = {
    idle: { icon: Cloud, text: hasPendingSync ? "Pending" : "Synced", cls: "text-slate-500 bg-white/90 border-slate-200" },
    saving: { icon: Loader, text: "Saving…", cls: "text-blue-600 bg-white border-blue-100", spin: true },
    saved_locally: { icon: HardDriveDownload, text: "On device", cls: "text-amber-700 bg-amber-50 border-amber-100" },
    offline: { icon: WifiOff, text: "Offline", cls: "text-amber-700 bg-amber-50 border-amber-100" },
    failed: { icon: AlertTriangle, text: "Not synced", cls: "text-red-700 bg-red-50 border-red-100" },
    conflict: { icon: AlertTriangle, text: "Conflict", cls: "text-red-700 bg-red-50 border-red-100" },
  }[status] || null;
  if (!cfg) return null;
  const Icon = cfg.icon;

  return (
    <div className="absolute bottom-24 md:bottom-3 right-3 z-30">
      {open && (
        <div className="absolute bottom-full right-0 mb-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-600 shadow-xl" data-context-ui="true">
          <div className="mb-2 flex items-center"><strong className="text-slate-900">Save details</strong><span className="flex-1" /><button onClick={() => setOpen(false)} className="rounded-md p-1 hover:bg-slate-100" aria-label="Close save details"><X className="h-3.5 w-3.5" /></button></div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5"><dt>Connection</dt><dd className="text-right font-semibold text-slate-800">{{ online: "Cloud connected", browser_offline: "Device offline", api_unreachable: "Cloud unreachable", auth_required: "Sign-in required", checking: "Checking" }[connectionState] || (isOnline ? "Online" : "Offline")}</dd><dt>Cloud revision</dt><dd className="text-right font-mono text-slate-800">{String(revision)}</dd><dt>Local changes</dt><dd className="text-right font-semibold text-slate-800">{recoveryIssues.length ? `${recoveryIssues.length} need recovery` : hasPendingSync ? "Waiting to sync" : "Up to date"}</dd></dl>
          {recoveryIssues.length > 0 && <div className="mt-3 max-h-52 space-y-2 overflow-y-auto border-t border-slate-100 pt-3">
            <p className="font-bold text-amber-800">Saved locally, not discarded</p>
            {recoveryIssues.slice(0, 20).map((issue) => <div key={issue.operationId} className="rounded-xl border border-amber-100 bg-amber-50 p-2.5">
              <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="truncate font-bold text-slate-900">{issue.toolType || issue.operationType || "Canvas change"}{issue.objectId ? ` · ${issue.objectId}` : ""}</p><p className="mt-0.5 text-[10px] font-semibold text-amber-700">{issue.code}</p><p className="mt-1 leading-4 text-slate-600">{issue.message}</p>{issue.path?.length > 0 && <p className="mt-1 break-all font-mono text-[9px] text-slate-400">{issue.path.join(".")}</p>}</div>{onRetryRecovery && issue.operationId !== "corrupt" && <button onClick={() => onRetryRecovery(issue.operationId)} className="shrink-0 rounded-lg bg-white px-2 py-1 font-bold text-slate-700 shadow-sm">Retry</button>}</div>
            </div>)}
          </div>}
          {(status === "failed" || status === "conflict") && onRetry && <button onClick={onRetry} className="mt-3 w-full rounded-xl bg-slate-900 px-3 py-2 font-bold text-white">Retry sync</button>}
          {(status === "failed" || status === "conflict" || recoveryIssues.length > 0) && onExportRecovery && <button onClick={onExportRecovery} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 font-bold text-slate-700 hover:bg-slate-50">Export recovery file</button>}
          {(status === "failed" || status === "conflict") && onImportRecovery && <label className="mt-2 block cursor-pointer rounded-xl border border-slate-200 px-3 py-2 text-center font-bold text-slate-700 hover:bg-slate-50">Import recovery file<input type="file" accept=".nexboard-recovery,application/json" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) onImportRecovery(file); event.target.value = ""; }} /></label>}
        </div>
      )}
      <button onClick={() => setOpen((value) => !value)} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold shadow-sm transition hover:shadow-md ${cfg.cls}`} role="status" aria-live="polite" aria-expanded={open}>
        <Icon className={`h-3 w-3 ${cfg.spin ? "animate-spin" : ""}`} />{cfg.text}
      </button>
    </div>
  );
}
