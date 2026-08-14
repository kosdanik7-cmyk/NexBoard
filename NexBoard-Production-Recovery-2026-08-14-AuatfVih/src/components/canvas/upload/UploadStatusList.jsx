import React from "react";
import { Link } from "react-router-dom";
import { FileText, Film, Image as ImageIcon, Music, Loader2, Check, AlertCircle, X, RotateCcw } from "lucide-react";
import { formatBytes } from "@/lib/userAssets";

const STAGE_LABEL = {
  queued: "Waiting…",
  checking: "Checking file…",
  preparing: "Preparing…",
  uploading: "Uploading…",
  saving: "Finishing…",
  ready: "Ready",
  failed: "Failed",
};

function KindIcon({ name }) {
  const lower = (name || "").toLowerCase();
  if (lower.endsWith(".pdf")) return <FileText className="w-3.5 h-3.5 text-red-400" />;
  if (/\.(mp4|webm|mov|m4v)$/.test(lower)) return <Film className="w-3.5 h-3.5 text-blue-400" />;
  if (/\.(mp3|wav|ogg|m4a)$/.test(lower)) return <Music className="w-3.5 h-3.5 text-emerald-400" />;
  return <ImageIcon className="w-3.5 h-3.5 text-purple-400" />;
}

// Live per-file upload feedback — appears the instant a file is chosen.
export default function UploadStatusList({ items, onRetry, onDismiss, className = "" }) {
  if (!items?.length) return null;
  return (
    <div className={`space-y-1.5 ${className}`}>
      {items.map((item) => {
        const failed = item.stage === "failed";
        const done = item.stage === "ready";
        const progress = Math.round(Math.max(0, Math.min(1, item.progress || 0)) * 100);
        return (
          <div key={item.id} className={`rounded-xl border px-2.5 py-2 text-[11px] ${failed ? "bg-red-50 border-red-200" : done ? "bg-emerald-50 border-emerald-200" : "bg-white border-gray-200"}`}>
            <div className="flex items-center gap-2">
              <KindIcon name={item.name} />
              <span className="flex-1 truncate font-semibold text-gray-700">{item.name}</span>
              {failed ? <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                : done ? <Check className="w-3.5 h-3.5 text-emerald-600" />
                : <Loader2 className="w-3.5 h-3.5 text-purple-500 animate-spin" />}
              <button onClick={() => onDismiss?.(item.id)} className="text-gray-300 hover:text-gray-600">
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="mt-1 flex items-center gap-2 pl-[22px]">
              <span className={failed ? "text-red-600" : done ? "text-emerald-700" : "text-gray-500"}>
                {failed ? item.error : `${STAGE_LABEL[item.stage]}${item.stage === "uploading" ? ` ${progress}%` : ""}${item.size ? ` · ${formatBytes(item.size)}` : ""}${item.reused ? " · reused existing file" : ""}`}
              </span>
            </div>
            {!failed && !done && (
              <div className="mt-1.5 ml-[22px] h-1.5 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.stage === "uploading" ? progress : undefined}>
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-[width] duration-200 ${item.stage === "uploading" ? "" : "animate-pulse"}`}
                  style={{ width: item.stage === "uploading" ? `${Math.max(3, progress)}%` : "28%" }}
                />
              </div>
            )}
            {failed && (
              <div className="mt-1.5 flex items-center gap-2">
                {item.file && (
                  <button onClick={() => onRetry?.(item.id)} className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 hover:underline">
                    <RotateCcw className="w-3 h-3" /> Retry
                  </button>
                )}
                {item.upgradable && (
                  <Link to="/pricing" className="text-[10px] font-bold text-purple-600 hover:underline">Upgrade plan</Link>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
