import React, { useState } from "react";
import { X, Download, Crop, Check, Lock, HardDrive } from "lucide-react";
import UpgradeModal from "./UpgradeModal";
import { packageClient } from "@/api/backend/packageClient";

const FORMATS = [
  { id: "png", label: "PNG", desc: "Lossless" },
  { id: "jpeg", label: "JPEG", desc: "Smaller file" },
  { id: "webp", label: "WebP", desc: "Modern" },
  { id: "pdf", label: "PDF", desc: "Print-ready" },
  { id: "nexboard", label: "NexBoard", desc: "Portable board" },
];

const RESOLUTIONS = [
  { id: "720p", label: "720p", desc: "1280 × 720", minPlan: null },
  { id: "1080p", label: "1080p", desc: "1920 × 1080", minPlan: null },
  { id: "1440p", label: "1440p", desc: "2560 × 1440", minPlan: "pro", badge: "Pro+" },
  { id: "4k", label: "4K", desc: "3840 × 2160", minPlan: "ultra", badge: "Ultra+" },
];

const PLAN_ORDER = ["free", "pro", "ultra", "business", "enterprise"];

function canUsePlan(userPlan, minPlan) {
  if (!minPlan) return true;
  return PLAN_ORDER.indexOf(userPlan || "free") >= PLAN_ORDER.indexOf(minPlan);
}

export default function ExportModal({ projectId, selectedIds = [], onClose, onExport, onSelectArea, onPreparePackage, exportRegion, userPlan = "free" }) {
  const [format, setFormat] = useState("png");
  const [quality, setQuality] = useState(95);
  const [resolution, setResolution] = useState("1080p");
  const [destination, setDestination] = useState("download"); // "download" | "drive"
  const [upgradeInfo, setUpgradeInfo] = useState(null);
  const [packageAssets, setPackageAssets] = useState("referenced");
  const [packagePassword, setPackagePassword] = useState("");
  const [packageBusy, setPackageBusy] = useState(false);
  const [packageError, setPackageError] = useState("");

  const handleExportClick = async () => {
    if (format === "nexboard" && projectId) {
      setPackageBusy(true); setPackageError("");
      try {
        const prepared = await onPreparePackage?.();
        if (prepared?.status && !["cloud_saved", "no_changes"].includes(prepared.status)) throw new Error("The selected objects are still saved on this device. Resolve the items in Save details, then export again.");
        const created = await packageClient.create(projectId, { mode: selectedIds.length ? "selection" : "board", assetMode: packageAssets, objectIds: selectedIds, ...(packagePassword ? { password: packagePassword } : {}) });
        const deadline = Date.now() + 90_000; let record;
        while (Date.now() < deadline) { const list = await packageClient.list(projectId); record = (list.packages || []).find((item) => item.id === created.packageId); if (["ready", "failed"].includes(record?.status)) break; await new Promise((resolve) => setTimeout(resolve, 1200)); }
        if (record?.status !== "ready") throw Object.assign(new Error(record?.error?.message || (record?.status === "failed" ? "The Board Package could not be built." : "The Board Package is still processing. You can download it from exports shortly.")), { code: record?.error?.code || "BOARD_PACKAGE_NOT_READY" });
        const access = await packageClient.access(projectId, created.packageId); const anchor = document.createElement("a"); anchor.href = access.url; anchor.download = "board.nexboard"; anchor.rel = "noopener"; anchor.click(); onClose();
      } catch (error) { setPackageError(`${error?.code ? `${error.code}: ` : ""}${error?.message || "Board Package export failed."}${error?.requestId ? ` Request ${error.requestId}.` : ""}`); }
      finally { setPackageBusy(false); }
      return;
    }
    const res = RESOLUTIONS.find(r => r.id === resolution);
    if (res && !canUsePlan(userPlan, res.minPlan)) return;
    onExport({ format, quality: quality / 100, resolution, region: exportRegion, destination });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" style={{ animation: "fadeIn 0.2s ease" }} />
      <div
        className="relative bg-white rounded-2xl shadow-2xl w-[500px] max-h-[90vh] overflow-auto m-4"
        style={{ animation: "popIn 0.2s cubic-bezier(0.34,1.56,0.64,1)" }}
        onClick={e => e.stopPropagation()}
      >
        <style>{`
          @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
          @keyframes popIn { from { opacity: 0; transform: scale(0.9) } to { opacity: 1; transform: scale(1) } }
        `}</style>

        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Export Canvas</h2>
              <p className="text-xs text-gray-400 mt-0.5">Choose format, resolution, and area</p>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400 transition-colors" aria-label="Close export dialog">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Area selection */}
          <div className="mb-5">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 block">Export Area</label>
            <button
              onClick={onSelectArea}
              className="flex items-center gap-2.5 px-4 py-3 rounded-xl border-2 border-dashed border-purple-300 hover:border-purple-500 bg-purple-50 hover:bg-purple-100 text-purple-700 text-sm font-medium transition-all w-full"
            >
              <Crop className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1 text-left">{exportRegion ? "Change selected area" : "Select area on canvas"}</span>
              {exportRegion && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Check className="w-3 h-3" />{Math.round(exportRegion.w)} × {Math.round(exportRegion.h)}
                </span>
              )}
            </button>
            {!exportRegion && <p className="text-xs text-gray-400 mt-1.5">Without selection, the full visible canvas is exported</p>}
          </div>

          {/* Format */}
          <div className="mb-5">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 block">Format</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {FORMATS.map(f => (
                <button key={f.id} onClick={() => setFormat(f.id)}
                  className={`p-3 rounded-xl border-2 text-center transition-all ${format === f.id ? "border-purple-500 bg-purple-50" : "border-gray-200 hover:border-gray-300"}`}
                  style={format === f.id ? { boxShadow: "0 0 0 3px rgba(124,58,237,0.1)" } : {}}>
                  <p className="text-sm font-bold text-gray-800">{f.label}</p>
                  <p className="text-xs text-gray-400 mt-0.5 leading-tight">{f.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Quality slider */}
          {(format === "jpeg" || format === "webp") && (
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Compression Quality</label>
                <span className="text-purple-600 text-xs font-bold">{quality}%</span>
              </div>
              <input type="range" min="50" max="100" value={quality}
                onChange={e => setQuality(Number(e.target.value))} className="w-full accent-purple-600" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>Smaller file</span><span>Highest quality</span></div>
            </div>
          )}

          {/* Resolution */}
          {!['pdf', 'nexboard'].includes(format) && (
            <div className="mb-6">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 block">Output Resolution</label>
              <div className="grid grid-cols-2 gap-2">
                {RESOLUTIONS.map(r => {
                  const locked = !canUsePlan(userPlan, r.minPlan);
                  const isSelected = resolution === r.id && !locked;
                  return (
                    <button key={r.id}
                      onClick={() => {
                        if (locked) { setUpgradeInfo({ feature: `${r.label} export`, plan: r.minPlan }); return; }
                        setResolution(r.id);
                      }}
                      className={`relative p-3.5 rounded-xl border-2 text-left transition-all ${isSelected ? "border-purple-500 bg-purple-50" : locked ? "border-gray-100 bg-gray-50 cursor-pointer opacity-70 hover:opacity-100 hover:border-amber-300" : "border-gray-200 hover:border-gray-300 cursor-pointer"}`}
                      style={isSelected ? { boxShadow: "0 0 0 3px rgba(124,58,237,0.1)" } : {}}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className={`text-sm font-black ${isSelected ? "text-purple-700" : "text-gray-800"}`}>{r.label}</span>
                        {locked ? (
                          <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5">
                            <Lock className="w-2.5 h-2.5 text-amber-500" />
                            <span className="text-[10px] font-bold text-amber-600">{r.badge}</span>
                          </div>
                        ) : isSelected ? (
                          <Check className="w-3.5 h-3.5 text-purple-500" />
                        ) : null}
                      </div>
                      <p className="text-xs text-gray-400 font-mono">{r.desc}</p>
                    </button>
                  );
                })}
              </div>
              {RESOLUTIONS.some(r => !canUsePlan(userPlan, r.minPlan)) && (
                <p className="text-xs text-gray-400 mt-2">
                  <button onClick={() => setUpgradeInfo({ feature: "higher resolution exports", plan: "pro" })} className="text-purple-500 hover:underline font-semibold">Upgrade your plan</button>
                  {" "}to unlock 1440p and 4K exports.
                </p>
              )}
            </div>
          )}

          {format === "nexboard" && <div className="mb-6 space-y-3 rounded-2xl border border-violet-100 bg-violet-50/50 p-4"><div><p className="text-xs font-bold text-gray-700">Portable Board Package</p><p className="mt-1 text-[11px] leading-5 text-gray-500">Includes canvas objects and canonical project data. Embedded code imports with execution disabled.</p></div><label className="block text-[10px] font-bold uppercase text-gray-400">Assets<select value={packageAssets} onChange={(event) => setPackageAssets(event.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs normal-case text-gray-700"><option value="referenced">Reference metadata</option><option value="embedded">Embed files up to 55 MB</option><option value="none">Do not include assets</option></select></label><label className="block text-[10px] font-bold uppercase text-gray-400">Password protection (optional)<input type="password" value={packagePassword} onChange={(event) => setPackagePassword(event.target.value)} placeholder="At least 8 characters" className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs normal-case" /></label>{packagePassword && packagePassword.length < 8 && <p className="text-[10px] text-amber-700">Use at least 8 characters or leave the password empty.</p>}{selectedIds.length > 0 && <p className="text-[10px] font-semibold text-violet-700">Exporting {selectedIds.length} selected object{selectedIds.length === 1 ? "" : "s"}.</p>}{packageError && <p className="rounded-xl bg-red-50 p-2 text-xs text-red-700">{packageError}</p>}</div>}

          {/* Destination */}
          {format !== "nexboard" && <div className="mb-6">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 block">Save To</label>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setDestination("download")}
                className={`flex items-center gap-2.5 p-3.5 rounded-xl border-2 text-left transition-all ${destination === "download" ? "border-purple-500 bg-purple-50" : "border-gray-200 hover:border-gray-300"}`}
                style={destination === "download" ? { boxShadow: "0 0 0 3px rgba(124,58,237,0.1)" } : {}}>
                <Download className={`w-4 h-4 ${destination === "download" ? "text-purple-600" : "text-gray-400"}`} />
                <div>
                  <p className="text-sm font-bold text-gray-800">Download</p>
                  <p className="text-[11px] text-gray-400 leading-tight">To this device</p>
                </div>
              </button>
              <button onClick={() => setDestination("drive")}
                className={`flex items-center gap-2.5 p-3.5 rounded-xl border-2 text-left transition-all ${destination === "drive" ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-gray-300"}`}
                style={destination === "drive" ? { boxShadow: "0 0 0 3px rgba(59,130,246,0.1)" } : {}}>
                <HardDrive className={`w-4 h-4 ${destination === "drive" ? "text-blue-600" : "text-gray-400"}`} />
                <div>
                  <p className="text-sm font-bold text-gray-800">Google Drive</p>
                  <p className="text-[11px] text-gray-400 leading-tight">Save to a folder</p>
                </div>
              </button>
            </div>
          </div>}

          <button
            onClick={handleExportClick}
            disabled={packageBusy || (format === "nexboard" && Boolean(packagePassword) && packagePassword.length < 8)}
            className="w-full py-3 rounded-xl text-white font-bold flex items-center justify-center gap-2.5 transition-all hover:opacity-90 active:scale-[0.98]"
            style={{ background: destination === "drive" ? "linear-gradient(135deg, #1d4ed8, #2563eb)" : "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}
          >
            {packageBusy ? "Building secure package…" : <>{destination === "drive" && format !== "nexboard" ? <HardDrive className="w-4 h-4" /> : <Download className="w-4 h-4" />}{format === "nexboard" ? "Export Board Package" : <>{destination === "drive" ? "Save to Drive" : "Export"} as {format.toUpperCase()}{format !== "pdf" ? ` · ${resolution}` : ""}</>}</>}
          </button>
        </div>
      </div>
      {upgradeInfo && (
        <UpgradeModal
          feature={upgradeInfo.feature}
          requiredPlan={upgradeInfo.plan}
          onClose={() => setUpgradeInfo(null)}
        />
      )}
    </div>
  );
}
