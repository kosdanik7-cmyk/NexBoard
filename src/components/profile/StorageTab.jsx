import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { HardDrive, Image as ImageIcon, Film, FolderOpen, Files, ChevronRight, Mic2, FileText, Sheet, Code2, Layers3, Sparkles } from "lucide-react";
import { PLAN_META } from "./planConfig";
import { formatBytes } from "@/lib/userAssets";
import { useStorageBreakdown } from "./useStorageBreakdown";

const KIND_STYLE = {
  images: { label: "Images", icon: ImageIcon, color: "#8b5cf6", bg: "bg-violet-50", text: "text-violet-600", help: "Photos, screenshots, illustrations and image assets" },
  video: { label: "Videos", icon: Film, color: "#3b82f6", bg: "bg-blue-50", text: "text-blue-600" },
  audio: { label: "Audio", icon: Mic2, color: "#ec4899", bg: "bg-pink-50", text: "text-pink-600", help: "Audio uploads and voice notes" },
  pdfs: { label: "PDFs", icon: FileText, color: "#ef4444", bg: "bg-red-50", text: "text-red-600" },
  office_documents: { label: "Office documents", icon: FileText, color: "#2563eb", bg: "bg-indigo-50", text: "text-indigo-600" },
  spreadsheets: { label: "Spreadsheets", icon: Sheet, color: "#16a34a", bg: "bg-green-50", text: "text-green-600" },
  code_text: { label: "Code and text", icon: Code2, color: "#0f766e", bg: "bg-teal-50", text: "text-teal-700" },
  derivatives: { label: "Previews", icon: Layers3, color: "#64748b", bg: "bg-slate-50", text: "text-slate-600", help: "Generated previews and thumbnails; not counted against your quota" },
  ai_artifacts: { label: "AI artefacts", icon: Sparkles, color: "#7c3aed", bg: "bg-purple-50", text: "text-purple-600" },
  other: { label: "Other", icon: Files, color: "#94a3b8", bg: "bg-slate-50", text: "text-slate-500" },
};

const PROJECT_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#06b6d4", "#a855f7"];

export default function StorageTab({ user }) {
  const plan = user.subscription_plan || "free";
  const { data, loading } = useStorageBreakdown(user);
  const meta = PLAN_META[plan] || PLAN_META.free;
  const [expanded, setExpanded] = useState(null);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map(i => <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />)}
      </div>
    );
  }

  const { totalBytes, limitBytes, projectUsage, unassignedBytes, unassignedCount, byKind } = data;
  const usedPct = limitBytes ? Math.min(100, (totalBytes / limitBytes) * 100) : 0;
  const barColor = usedPct >= 90 ? "from-red-400 to-red-500" : usedPct >= 70 ? "from-amber-400 to-orange-500" : "from-violet-500 to-blue-500";

  const kinds = Object.keys(KIND_STYLE).filter(k => byKind[k]?.count > 0);
  const projectRows = [
    ...projectUsage,
    ...(unassignedCount > 0 ? [{ id: "__unassigned", name: "Unassigned (not on any board)", bytes: unassignedBytes, count: unassignedCount, images: 0, videos: 0 }] : []),
  ];
  const maxProjBytes = Math.max(1, ...projectRows.map(p => p.bytes));

  return (
    <div className="space-y-6">
      {/* Hero total usage */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-violet-500" /> Storage Breakdown
          </h3>
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize bg-gradient-to-r ${meta.gradient} text-white`}>
            {meta.label} plan
          </span>
        </div>

        <div className="flex items-end justify-between mb-2">
          <p className="text-3xl font-black text-gray-900">{formatBytes(totalBytes)}</p>
          <p className="text-sm text-gray-400 font-medium mb-1">of {formatBytes(limitBytes)}</p>
        </div>
        <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${usedPct}%` }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className={`h-full rounded-full bg-gradient-to-r ${barColor}`}
          />
        </div>
        <p className="text-[11px] text-gray-400 mt-2">{Math.round(usedPct)}% used · {limitBytes ? `${formatBytes(Math.max(0, limitBytes - totalBytes))} free` : "Contract-defined allowance"}</p>

        {/* Kind split */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5" aria-label="Storage by file category">
          {kinds.map(k => {
            const s = KIND_STYLE[k];
            const Icon = s.icon;
            return (
              <div key={k} className={`${s.bg} rounded-xl p-4`} title={s.help || `${s.label} stored in this workspace`}>
                <div className="w-8 h-8 rounded-lg bg-white/70 flex items-center justify-center mb-2">
                  <Icon className={`w-4 h-4 ${s.text}`} />
                </div>
                <p className="text-lg font-black text-gray-900">{formatBytes(byKind[k]?.bytes || 0)}</p>
                <p className="text-[11px] text-gray-500">{s.label} · {byKind[k]?.count || 0} file{byKind[k]?.count !== 1 ? "s" : ""}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-project breakdown */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-gray-400" /> Usage by Project
        </h3>
        <p className="text-xs text-gray-400 mb-5">How much of your storage each board is taking up.</p>

        {projectRows.length === 0 ? (
          <div className="text-center py-10 text-gray-400">
            <ImageIcon className="w-8 h-8 opacity-30 mx-auto mb-2" />
            <p className="text-sm">No uploads yet. Add images or videos to a canvas to see them here.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {projectRows.map((p, i) => {
              const color = p.id === "__unassigned" ? "#94a3b8" : PROJECT_COLORS[i % PROJECT_COLORS.length];
              const pct = (p.bytes / maxProjBytes) * 100;
              const totalPct = totalBytes ? Math.round((p.bytes / totalBytes) * 100) : 0;
              const isOpen = expanded === p.id;
              return (
                <div key={p.id} className="rounded-xl border border-gray-100 overflow-hidden">
                  <button
                    onClick={() => setExpanded(isOpen ? null : p.id)}
                    className="w-full px-4 py-3 hover:bg-gray-50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
                      <span className="text-sm font-semibold text-gray-800 truncate flex-1">{p.name}</span>
                      <span className="text-xs font-bold text-gray-900">{formatBytes(p.bytes)}</span>
                      <span className="text-[11px] text-gray-400 w-9 text-right">{totalPct}%</span>
                      <ChevronRight className={`w-4 h-4 text-gray-300 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden ml-5">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, ease: "easeOut", delay: i * 0.04 }}
                        className="h-full rounded-full"
                        style={{ background: color }}
                      />
                    </div>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && p.id !== "__unassigned" && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden bg-gray-50/60"
                      >
                        <div className="px-4 py-3 flex gap-6 text-xs ml-5">
                          <span className="flex items-center gap-1.5 text-gray-600">
                            <Files className="w-3.5 h-3.5 text-violet-500" /> {p.count} file{p.count !== 1 ? "s" : ""}
                          </span>
                          <span className="flex items-center gap-1.5 text-gray-600">
                            <span className="text-gray-400">Categorised server-side</span>
                          </span>
                          <a href={`/Canvas?id=${p.id}`} className="ml-auto font-semibold text-violet-600 hover:text-violet-700">Open board →</a>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
