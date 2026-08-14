import React, { useState } from "react";
import { X, Palette, Check, Lock, Droplets } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { BOARD_THEMES, resolveTheme } from "./boardThemes";

const PLAN_RANK = { free: 0, pro: 1, ultra: 2, business: 3, enterprise: 4 };
const POSITIONS = ["top-left", "top-right", "center", "bottom-left", "bottom-right"];

// Settings-owned panel: preset themes (free), custom colors (Pro+), watermark (Business+).
export default function ThemePanel({ themeConfig, plan = "free", readOnly, onApplyTheme, onSaveWatermark, onUpgrade, onClose }) {
  const rank = PLAN_RANK[plan] ?? 0;
  const active = resolveTheme(themeConfig);
  const [mode, setMode] = useState("background"); // background | board
  const [wm, setWm] = useState(themeConfig?.watermark || { enabled: false, text: "", imageUrl: "", position: "bottom-right", opacity: 0.35, size: 1, contexts: { canvas: true, presentation: true } });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [customAccent, setCustomAccent] = useState(themeConfig?.custom?.accent || active.accent);
  const [customCanvas, setCustomCanvas] = useState(themeConfig?.custom?.canvasColor || "#ffffff");

  const pickTheme = (t) => {
    if (readOnly) return;
    onApplyTheme({ themeId: t.id, custom: null }, mode);
  };

  const applyCustom = () => {
    if (rank < 1) { onUpgrade?.("pro"); return; }
    onApplyTheme({ themeId: themeConfig?.themeId || "classic", custom: { accent: customAccent, canvasColor: customCanvas } }, mode);
  };

  const saveWatermark = (next) => { setWm(next); onSaveWatermark(next); };

  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const { file_url, asset_id } = await base44.integrations.Core.UploadFile({ file });
      saveWatermark({ ...wm, imageUrl: file_url, asset_id });
    } catch (error) {
      setUploadError(error?.message || "The watermark image could not be uploaded. Please retry.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="absolute right-0 top-0 bottom-0 w-[300px] bg-white border-l border-gray-200 shadow-xl z-40 flex flex-col" style={{ animation: "fadeSlideIn 0.18s ease" }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-purple-600" />
          <h3 className="text-sm font-bold text-gray-800">Themes & Branding</h3>
        </div>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400"><X className="w-4 h-4" /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Apply mode */}
        {!readOnly && (
          <div className="flex rounded-lg bg-gray-100 p-0.5 text-[10px] font-bold">
            <button onClick={() => setMode("background")} className={`flex-1 py-1.5 rounded-md ${mode === "background" ? "bg-white shadow text-purple-700" : "text-gray-500"}`}>Background only</button>
            <button onClick={() => setMode("board")} className={`flex-1 py-1.5 rounded-md ${mode === "board" ? "bg-white shadow text-purple-700" : "text-gray-500"}`}>Restyle board</button>
          </div>
        )}
        {mode === "board" && <p className="text-[10px] text-gray-400 -mt-3">Recolors existing notes, text and shapes. One Ctrl+Z undoes it.</p>}

        {/* Preset themes */}
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Themes</p>
          <div className="grid grid-cols-2 gap-2">
            {BOARD_THEMES.map(t => {
              const isActive = (themeConfig?.themeId || "classic") === t.id && !themeConfig?.custom;
              return (
                <button key={t.id} onClick={() => pickTheme(t)} disabled={readOnly}
                  className={`rounded-xl border p-2 text-left transition-all ${isActive ? "border-purple-400 ring-2 ring-purple-100" : "border-gray-200 hover:border-gray-300"} disabled:opacity-60`}>
                  <div className="h-10 rounded-lg mb-1.5 relative overflow-hidden border border-black/5" style={{ background: t.canvasColor || "#f8fafc" }}>
                    <div className="absolute left-1.5 top-1.5 flex gap-1">
                      {t.stickyColors.slice(0, 3).map((c, i) => <span key={i} className="w-3 h-3 rounded-sm border border-black/10" style={{ background: c }} />)}
                    </div>
                    <span className="absolute right-1.5 bottom-1.5 w-2.5 h-2.5 rounded-full" style={{ background: t.accent }} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-gray-700">{t.name}</span>
                    {isActive && <Check className="w-3 h-3 text-purple-600" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom colors — Pro+ */}
        {!readOnly && (
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
              Custom colors {rank < 1 && <Lock className="w-2.5 h-2.5 text-amber-500" />}
            </p>
            <div className={`space-y-2 ${rank < 1 ? "opacity-60" : ""}`}>
              <label className="flex items-center justify-between text-xs text-gray-600">
                Canvas color
                <input type="color" value={customCanvas} onChange={e => setCustomCanvas(e.target.value)} className="w-8 h-6 rounded cursor-pointer border border-gray-200" />
              </label>
              <label className="flex items-center justify-between text-xs text-gray-600">
                Accent color
                <input type="color" value={customAccent} onChange={e => setCustomAccent(e.target.value)} className="w-8 h-6 rounded cursor-pointer border border-gray-200" />
              </label>
              <button onClick={applyCustom} className="w-full py-1.5 rounded-lg text-[11px] font-bold text-white" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                {rank < 1 ? "Upgrade to Pro to apply" : "Apply custom colors"}
              </button>
            </div>
          </div>
        )}

        {/* Watermark — Business+ */}
        {!readOnly && (
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
              <Droplets className="w-2.5 h-2.5" /> Watermark {rank < 3 && <Lock className="w-2.5 h-2.5 text-amber-500" />}
            </p>
            {rank < 3 ? (
              <button onClick={() => onUpgrade?.("business")} className="w-full py-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-[11px] font-bold">
                Business branding controls
              </button>
            ) : (
              <div className="space-y-2.5">
                <label className="flex items-center justify-between text-xs text-gray-600">
                  Show watermark
                  <input type="checkbox" checked={wm.enabled} onChange={e => saveWatermark({ ...wm, enabled: e.target.checked })} className="accent-purple-600" />
                </label>
                <input value={wm.text} onChange={e => saveWatermark({ ...wm, text: e.target.value })} placeholder="Watermark text (e.g. company name)"
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-200" />
                <label className="block">
                  <span className="text-[10px] text-gray-400">Or logo image</span>
                  <input type="file" accept="image/*" onChange={uploadLogo} className="block w-full text-[10px] text-gray-500 mt-0.5" />
                  {uploading && <span className="text-[10px] text-purple-500">Uploading…</span>}
                  {uploadError && <span role="alert" className="mt-1 block text-[10px] text-red-600">{uploadError}</span>}
                  {wm.imageUrl && (
                    <span className="flex items-center gap-2 mt-1">
                      <img src={wm.imageUrl} alt="logo" className="h-6 object-contain" />
                      <button onClick={() => saveWatermark({ ...wm, imageUrl: "" })} className="text-[10px] text-red-400 hover:text-red-600">Remove</button>
                    </span>
                  )}
                </label>
                <div className="flex flex-wrap gap-1">
                  {POSITIONS.map(p => (
                    <button key={p} onClick={() => saveWatermark({ ...wm, position: p })}
                      className={`px-2 py-1 rounded-md text-[9px] font-bold border ${wm.position === p ? "border-purple-300 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-500"}`}>{p}</button>
                  ))}
                </div>
                <label className="block text-[10px] text-gray-500">
                  Opacity: {Math.round((wm.opacity ?? 0.35) * 100)}%
                  <input type="range" min={5} max={100} value={Math.round((wm.opacity ?? 0.35) * 100)}
                    onChange={e => saveWatermark({ ...wm, opacity: Number(e.target.value) / 100 })} className="w-full accent-purple-600" />
                </label>
                <div className="flex gap-2 text-[10px] text-gray-600">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={wm.contexts?.canvas !== false} onChange={e => saveWatermark({ ...wm, contexts: { ...wm.contexts, canvas: e.target.checked } })} className="accent-purple-600" /> Canvas</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={wm.contexts?.presentation !== false} onChange={e => saveWatermark({ ...wm, contexts: { ...wm.contexts, presentation: e.target.checked } })} className="accent-purple-600" /> Presentations</label>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
