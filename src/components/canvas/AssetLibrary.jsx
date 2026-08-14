import React, { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Upload, Image as ImageIcon, Plus, Film, HardDrive, ArrowDownWideNarrow, ArrowUpNarrowWide, Files } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { assetSizeBytes, deleteUserAsset, formatBytes, planLimitBytes } from "@/lib/userAssets";
import useUploadQueue from "@/hooks/useUploadQueue";
import UploadStatusList from "./upload/UploadStatusList";
import { uploadHint } from "@/lib/uploadLimits";
import { checkStorageQuota } from "@/lib/storageNotify";
import DriveImportModal from "./DriveImportModal";
import { createNativeOfficeCanvasObject, routeUploadedAsset } from "@/lib/officeFileRegistry";
import { assetClient } from "@/api/backend/assetClient";
import { backendConfig } from "@/api/backend/config";

const SORTS = [
  { id: "newest", label: "Newest", apply: (a, b) => Date.parse(b.created_date || 0) - Date.parse(a.created_date || 0) },
  { id: "size-desc", label: "Largest", icon: ArrowDownWideNarrow, apply: (a, b) => assetSizeBytes(b) - assetSizeBytes(a) },
  { id: "size-asc", label: "Smallest", icon: ArrowUpNarrowWide, apply: (a, b) => assetSizeBytes(a) - assetSizeBytes(b) },
];

const libraryKind = (asset) => {
  const category = asset.storage_category;
  if (category === "images" || String(asset.mime_type || asset.file_type || "").startsWith("image/")) return "image";
  if (category === "video" || String(asset.mime_type || asset.file_type || "").startsWith("video/")) return "video";
  return "file";
};

export default function AssetLibrary({ onAddImage, onClose, pan, zoom, user, userPlan }) {
  const [assets, setAssets] = useState([]);
  const [tab, setTab] = useState("image"); // "image" | "video"
  const [sort, setSort] = useState("newest");
  const [showDrive, setShowDrive] = useState(false);
  const inputRef = useRef(null);

  const email = user?.email;
  const plan = userPlan || user?.subscription_plan || "free";
  const limitBytes = planLimitBytes(plan);

  // Load the user's GLOBAL asset library (shared across every project).
  useEffect(() => {
    if (!email) return;
    if (backendConfig.provider === "nexboard" && backendConfig.newStorage) {
      assetClient.list(user?.default_workspace_id).then(async ({ assets: list = [] }) => {
        const hydrated = await Promise.all(list.map(async (asset) => {
          const access = await assetClient.access(asset.id).catch(() => null);
          return {
            ...asset,
            asset_id: asset.id,
            file_name: asset.original_name,
            file_type: asset.mime_type,
            file_url: access?.url || null,
            kind: libraryKind(asset),
            created_date: asset.created_at,
          };
        }));
        setAssets(hydrated);
      }).catch(() => {});
      return;
    }
    base44.entities.UserAsset.filter({ owner_email: email }, "-created_date")
      .then(list => setAssets(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [email, user?.default_workspace_id]);

  const usedBytes = assets.reduce((sum, asset) => sum + assetSizeBytes(asset), 0);
  const usedPct = limitBytes ? Math.min(100, (usedBytes / limitBytes) * 100) : 0;

  // Fire an in-app notification when usage crosses 80% / 90% of the quota.
  useEffect(() => {
    if (email && limitBytes && usedBytes > 0) {
      checkStorageQuota({ email, usedBytes, limitBytes });
    }
  }, [email, usedBytes, limitBytes]);
  const barColor = usedPct >= 90 ? "bg-red-400" : usedPct >= 70 ? "bg-amber-400" : "bg-gradient-to-r from-violet-500 to-blue-500";

  const imageCount = assets.filter(a => a.kind === "image").length;
  const videoCount = assets.filter(a => a.kind === "video").length;
  const fileCount = assets.filter(a => a.kind === "file").length;

  // Only the active tab's assets — images and videos never mix.
  const visible = useMemo(() => {
    const sortFn = (SORTS.find(s => s.id === sort) || SORTS[0]).apply;
    return assets
      .filter(a => a.kind === tab)
      .sort(sortFn);
  }, [assets, tab, sort]);

  // Finished uploads are inserted straight into the list — the library never
  // refetches itself, and an already-stored file is reused rather than doubled.
  const { items: uploads, addFiles, retry, dismiss, busy } = useUploadQueue({
    email, plan, workspaceId: user?.default_workspace_id, projectId: new URLSearchParams(window.location.search).get("id") || undefined,
    onUploaded: (asset) => setAssets(prev => prev.some(a => a.id === asset.id) ? prev : [{ ...asset, kind: libraryKind(asset) }, ...prev]),
  });

  const handleUpload = (e) => {
    const wantVideo = tab === "video";
    addFiles(e.target.files, {
      accept: (file) => wantVideo ? file.type.startsWith("video/") : tab === "image" ? file.type.startsWith("image/") : !file.type.startsWith("image/") && !file.type.startsWith("video/"),
    });
    e.target.value = "";
  };

  const addToCanvas = async (asset) => {
    const cx = (-pan.x + window.innerWidth / 2) / zoom;
    const cy = (-pan.y + window.innerHeight / 2) / zoom;
    if (asset.kind === "video") {
      onAddImage({ id: Date.now().toString(), type: "video", x: cx - 200, y: cy - 120, w: 400, h: 240, src: asset.file_url, asset_id: asset.asset_id });
    } else if (asset.kind === "image") {
      onAddImage({ id: Date.now().toString(), type: "image", x: cx - 150, y: cy - 100, w: 300, h: 200, src: asset.file_url, asset_id: asset.asset_id });
    } else {
      const route = routeUploadedAsset(asset, { name: asset.original_name || asset.file_name, type: asset.mime_type || asset.file_type });
      if (route.kind === "office") {
        const officeObject = await createNativeOfficeCanvasObject(asset, { name: asset.original_name || asset.file_name, type: asset.mime_type || asset.file_type }, { x: cx - 280, y: cy - 180 });
        if (officeObject) onAddImage(officeObject);
      } else if (route.kind === "pdf") {
        onAddImage({ id: `pdf_${Date.now()}`, type: "pdf", x: cx - 240, y: cy - 280, w: 480, h: 560, src: asset.file_url, asset_id: asset.asset_id, title: (asset.original_name || "PDF").replace(/\.pdf$/i, ""), page: 1, annotations: [] });
      } else if (route.kind === "audio") {
        onAddImage({ id: `audio_${Date.now()}`, type: "voicenote", x: cx - 150, y: cy - 70, w: 300, h: 140, title: (asset.original_name || "Audio").replace(/\.[^.]+$/, ""), audio_url: asset.file_url, asset_id: asset.asset_id, transcript: "", duration: 0 });
      } else if (route.kind === "attachment" && asset.storage_category === "code_text") {
        const name = asset.original_name || asset.file_name || "text.txt";
        const extension = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "txt";
        const language = ({ js: "javascript", jsx: "react", ts: "typescript", tsx: "react", py: "python", md: "markdown", yml: "yaml", htm: "html" })[extension] || extension;
        const code = await fetch(asset.file_url).then((response) => response.ok ? response.text() : "").catch(() => "");
        onAddImage({ id: `code_${Date.now()}`, type: "code", x: cx - 260, y: cy - 170, w: 520, h: 340, title: name, language, code, asset_id: asset.asset_id });
      }
    }
  };

  const removeAsset = async (asset, e) => {
    e.stopPropagation();
    setAssets(prev => prev.filter(a => a.id !== asset.id));
    await deleteUserAsset(asset.id);
  };

  const isVideoTab = tab === "video";

  return (
    <div className="canvas-side-panel w-64 bg-white border-l border-gray-100 flex flex-col overflow-hidden flex-shrink-0"
      style={{ animation: "slideInRight 0.2s ease" }}>
      <style>{`@keyframes slideInRight { from { transform: translateX(100%); opacity: 0 } to { transform: translateX(0); opacity: 1 } }`}</style>

      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-purple-500" /> My Assets
        </h3>
        <button type="button" onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition-colors" aria-label="Close asset library">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Storage usage */}
      <div className="px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
            <HardDrive className="w-3 h-3" /> Storage
          </span>
          <span className="text-[11px] font-bold text-gray-700">
            {formatBytes(usedBytes)} <span className="text-gray-400 font-medium">/ {formatBytes(limitBytes)}</span>
          </span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${usedPct}%` }} />
        </div>
      </div>

      {/* Image / Video tabs */}
      <div className="px-3 pt-3 flex-shrink-0">
        <div className="relative flex bg-gray-100 rounded-xl p-1">
          {[
            { id: "image", label: "Images", icon: ImageIcon, count: imageCount },
            { id: "video", label: "Videos", icon: Film, count: videoCount },
            { id: "file", label: "Files", icon: Files, count: fileCount },
          ].map(t => {
            const TabIcon = t.icon;
            const active = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className="relative flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-colors z-10"
                style={{ color: active ? "#6d28d9" : "#6b7280" }}>
                {active && (
                  <motion.span layoutId="assetTabPill" className="absolute inset-0 bg-white rounded-lg shadow-sm"
                    transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                )}
                <span className="relative flex items-center gap-1.5">
                  <TabIcon className="w-3.5 h-3.5" /> {t.label}
                  <span className={`text-[9px] font-bold px-1 rounded ${active ? "bg-purple-100 text-purple-600" : "bg-gray-200 text-gray-500"}`}>{t.count}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sort filter */}
      <div className="px-3 pt-2.5 flex items-center gap-1.5 flex-shrink-0">
        <span className="text-[10px] font-medium text-gray-400 mr-0.5">Sort</span>
        {SORTS.map(s => {
          const SIcon = s.icon;
          const active = sort === s.id;
          return (
            <button key={s.id} onClick={() => setSort(s.id)}
              className={`flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md transition-all ${active ? "bg-purple-100 text-purple-700" : "text-gray-400 hover:bg-gray-100"}`}>
              {SIcon && <SIcon className="w-3 h-3" />} {s.label}
            </button>
          );
        })}
      </div>

      {/* Upload (scoped to active tab) */}
      <div className="p-3 flex-shrink-0">
        <input ref={inputRef} type="file" accept={isVideoTab ? "video/*" : tab === "image" ? "image/*" : ".pdf,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.xlsm,.ods,.csv,.ppt,.pptx,.ppsx,.odp,audio/*"} multiple className="hidden" onChange={handleUpload} />
        <button onClick={() => inputRef.current?.click()}
          className="w-full py-2.5 rounded-xl border-2 border-dashed border-purple-200 hover:border-purple-400 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold flex items-center justify-center gap-2 transition-all">
          <Upload className="w-3.5 h-3.5" />
          {busy ? "Uploading…" : isVideoTab ? "Upload Videos" : tab === "image" ? "Upload Images" : "Upload Files"}
        </button>
        <p className="mt-1.5 text-[10px] text-gray-400 leading-snug">{uploadHint(plan)}</p>
        <button onClick={() => setShowDrive(true)}
          className="w-full mt-2 py-2 rounded-xl border border-gray-200 hover:border-blue-300 hover:bg-blue-50 text-gray-600 hover:text-blue-700 text-xs font-semibold flex items-center justify-center gap-2 transition-all">
          <HardDrive className="w-3.5 h-3.5" /> Import from Google Drive
        </button>
        <UploadStatusList items={uploads} onRetry={retry} onDismiss={dismiss} className="mt-2" />
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3">
        {visible.length === 0 ? (
          <div className="text-center py-10 text-gray-400">
            <div className="w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center mx-auto mb-3">
              {isVideoTab ? <Film className="w-6 h-6 opacity-30" /> : tab === "image" ? <ImageIcon className="w-6 h-6 opacity-30" /> : <Files className="w-6 h-6 opacity-30" />}
            </div>
            <p className="text-xs">No {isVideoTab ? "videos" : tab === "image" ? "images" : "files"} yet</p>
            <p className="text-xs text-gray-300 mt-1">Upload to get started</p>
          </div>
        ) : (
          <motion.div layout className="grid grid-cols-2 gap-2">
            <AnimatePresence mode="popLayout">
              {visible.map(asset => (
                <motion.div
                  key={asset.id}
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="relative group"
                >
                  <button onClick={() => addToCanvas(asset)}
                    className="w-full aspect-square rounded-xl overflow-hidden border-2 border-transparent hover:border-purple-400 transition-all bg-gray-50"
                    title="Click to add to canvas">
                    {asset.kind === "video" ? (
                      <div className="w-full h-full relative">
                        <video src={asset.file_url} className="w-full h-full object-cover" muted />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <Film className="w-6 h-6 text-white drop-shadow" />
                        </div>
                      </div>
                    ) : asset.kind === "image" ? (
                      <img src={asset.file_url} alt={asset.file_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 text-center"><Files className="h-7 w-7 text-slate-400" /><span className="line-clamp-2 text-[9px] font-semibold text-slate-600">{asset.file_name || asset.original_name}</span></div>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-xl">
                      <Plus className="w-5 h-5 text-white" />
                    </div>
                  </button>
                  <span className="absolute bottom-1 left-1 text-[9px] font-semibold text-white bg-black/55 rounded px-1 py-0.5 pointer-events-none">
                    {formatBytes(asset.size_bytes)}
                  </span>
                  <button onMouseDown={e => e.stopPropagation()} onClick={e => removeAsset(asset, e)}
                    className="absolute top-1.5 right-1.5 z-30 w-6 h-6 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center md:opacity-0 md:group-hover:opacity-100 transition-opacity shadow-md ring-2 ring-white"
                    title="Delete (frees storage)">
                    <X className="w-3 h-3 text-white" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {showDrive && (
        <DriveImportModal
          user={user}
          onClose={() => setShowDrive(false)}
          onImported={async (result) => {
            const asset = result.asset;
            setAssets(prev => prev.some(a => a.id === asset.id) ? prev : [{ ...asset, kind: libraryKind(asset) }, ...prev]);
            const cx = (-pan.x + window.innerWidth / 2) / zoom;
            const cy = (-pan.y + window.innerHeight / 2) / zoom;
            const route = routeUploadedAsset(asset, { name: asset.original_name, type: asset.mime_type });
            if (route.kind === "office") {
              const officeObject = await createNativeOfficeCanvasObject(asset, { name: asset.original_name, type: asset.mime_type }, { x: cx - 280, y: cy - 180 });
              if (officeObject) onAddImage({ ...officeObject, ...result.office });
            } else if (route.kind === "image") {
              onAddImage({ id: `drive_${Date.now()}`, type: "image", x: cx - 150, y: cy - 100, w: 300, h: 200, src: asset.file_url, asset_id: asset.asset_id });
            } else if (route.kind === "video") {
              onAddImage({ id: `drive_${Date.now()}`, type: "video", x: cx - 200, y: cy - 120, w: 400, h: 240, src: asset.file_url, asset_id: asset.asset_id });
            }
          }}
        />
      )}
    </div>
  );
}
