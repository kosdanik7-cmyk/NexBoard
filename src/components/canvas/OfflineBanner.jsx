import React from "react";
import { CheckCircle2, WifiOff, RefreshCw } from "lucide-react";

export default function OfflineBanner({ isOnline, connectionState = isOnline ? "online" : "browser_offline", hasPendingSync, isSyncing, reconnectNotice, onSyncNow }) {
  if (reconnectNotice) {
    return (
      <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 bg-emerald-600 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-xl sync-banner-enter" role="status">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Offline work is safely synced to the cloud
      </div>
    );
  }
  if (isSyncing) {
    return <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 bg-blue-600 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-xl sync-banner-enter" role="status"><RefreshCw className="w-3.5 h-3.5 animate-spin" />{hasPendingSync ? "Syncing saved changes…" : "Saving…"}</div>;
  }
  if (!isOnline) {
    const message = connectionState === "api_unreachable"
      ? "NexBoard is temporarily unavailable · Changes are safe on this device"
      : connectionState === "auth_required"
        ? "Your session needs to be renewed — changes are safe on this device"
        : connectionState === "checking"
          ? "Checking the cloud connection…"
          : "Offline · Changes saved on this device";
    return <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 bg-amber-500 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-xl sync-banner-enter" role="status"><WifiOff className="w-3.5 h-3.5" />{message}</div>;
  }
  if (hasPendingSync) {
    return (
      <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 bg-slate-700 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-xl sync-banner-enter" role="status">
        <RefreshCw className="w-3.5 h-3.5" />Changes are waiting to sync
        <button onClick={onSyncNow} className="ml-1 rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25">Sync now</button>
      </div>
    );
  }
  return null;
}
