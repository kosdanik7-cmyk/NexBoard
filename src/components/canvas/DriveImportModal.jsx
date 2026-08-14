import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, HardDrive, Link2, Loader2, MousePointerClick, X } from "lucide-react";
import { integrationClient } from "@/api/backend/integrationClient";
import { openDrivePicker } from "./googlePicker";

export default function DriveImportModal({ user, onClose, onImported }) {
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState(false);
  const [mode, setMode] = useState("copy");
  const [done, setDone] = useState([]);
  const [error, setError] = useState("");
  const workspaceId = user?.default_workspace_id;
  const projectId = new URLSearchParams(window.location.search).get("id");
  const connection = connections[0];

  const loadConnections = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await integrationClient.googleConnections();
      setConnections(result.connections || []);
    } catch (nextError) {
      setError(nextError?.message || "Google Drive connections could not be loaded.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadConnections(); }, [loadConnections]);

  const handleConnect = async () => {
    if (!workspaceId) { setError("Your workspace is still loading. Try again in a moment."); return; }
    setError("");
    try {
      const { url } = await integrationClient.connect("google_drive", workspaceId, `${window.location.pathname}${window.location.search}`);
      window.location.assign(url);
    } catch (nextError) { setError(nextError?.message || "Google Drive could not be connected."); }
  };

  const openPicker = async () => {
    if (!connection || !projectId) { setError("Open a saved project before importing a Drive file."); return; }
    setPicking(true); setError("");
    try {
      const config = await integrationClient.googlePicker(connection.id);
      const picked = await openDrivePicker({ ...config, mode: "all" });
      for (const file of picked) {
        const result = await integrationClient.googleImport(connection.id, { fileId: file.id, projectId, mode });
        setDone((current) => [...current, result.asset.original_name || file.name]);
        onImported?.(result);
      }
    } catch (nextError) {
      setError(nextError?.message || "The selected Drive file could not be imported.");
    } finally { setPicking(false); }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800"><HardDrive className="h-4 w-4 text-blue-600" /> Import from Google Drive</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>

        {loading ? (
          <div className="grid min-h-72 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : !connection ? (
          <div className="flex min-h-72 flex-col items-center justify-center px-8 text-center">
            <HardDrive className="h-10 w-10 text-blue-600" />
            <h4 className="mt-4 text-base font-bold text-slate-800">Connect your Google Drive</h4>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">NexBoard requests the narrow Drive file permission. You choose each file; tokens stay encrypted on the NexBoard backend.</p>
            <button type="button" onClick={handleConnect} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700">Connect Google Drive</button>
          </div>
        ) : (
          <div className="p-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-700">Connected as {connection.display_name}</p>
              <p className="mt-1 text-[11px] text-slate-500">Only files selected through Google Picker are available to NexBoard.</p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2" aria-label="Import mode">
              <button type="button" onClick={() => setMode("copy")} className={`rounded-xl border p-3 text-left ${mode === "copy" ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}>
                <span className="text-xs font-bold text-slate-800">Import a copy</span><span className="mt-1 block text-[11px] leading-4 text-slate-500">Independent NexBoard version.</span>
              </button>
              <button type="button" onClick={() => setMode("linked")} className={`rounded-xl border p-3 text-left ${mode === "linked" ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}>
                <span className="flex items-center gap-1 text-xs font-bold text-slate-800"><Link2 className="h-3 w-3" /> Keep source link</span><span className="mt-1 block text-[11px] leading-4 text-slate-500">Detect newer Drive versions.</span>
              </button>
            </div>
            <button type="button" onClick={openPicker} disabled={picking} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {picking ? <Loader2 className="h-4 w-4 animate-spin" /> : <MousePointerClick className="h-4 w-4" />}
              {picking ? "Importing selected files…" : "Choose files"}
            </button>
            {!!done.length && <div className="mt-4 space-y-1.5">{done.map((name, index) => <p key={`${name}_${index}`} className="flex items-center gap-2 text-xs text-emerald-700"><Check className="h-3.5 w-3.5" />{name}</p>)}</div>}
          </div>
        )}
        {error && <div role="alert" className="mx-6 mb-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
      </motion.div>
    </div>
  );
}
