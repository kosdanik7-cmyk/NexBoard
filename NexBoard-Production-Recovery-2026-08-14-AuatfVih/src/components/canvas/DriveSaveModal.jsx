import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, FileUp, FolderOpen, HardDrive, Loader2, X } from "lucide-react";
import { integrationClient } from "@/api/backend/integrationClient";
import { openDrivePicker } from "./googlePicker";

function uploadToDrive({ accessToken, blob, fileName, mimeType, folderId, onProgress }) {
  const boundary = `nexboard_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = { name: fileName, ...(folderId ? { parents: [folderId] } : {}) };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    blob,
    `\r\n--${boundary}--`,
  ], { type: `multipart/related; boundary=${boundary}` });
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,webContentLink,parents");
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("Content-Type", `multipart/related; boundary=${boundary}`);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress?.(Math.round((event.loaded / event.total) * 100));
    xhr.onerror = () => reject(new Error("Google Drive upload failed. Check your connection and try again."));
    xhr.onload = () => {
      let payload = {};
      try { payload = JSON.parse(xhr.responseText || "{}"); } catch { /* Google returned a non-JSON error. */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(payload);
      else reject(new Error(payload?.error?.message || "Google Drive did not accept the export."));
    };
    xhr.send(body);
  });
}

export default function DriveSaveModal({ blob, fileName, mimeType, user, onClose }) {
  const [connections, setConnections] = useState([]);
  const [connectionId, setConnectionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [folder, setFolder] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const workspaceId = user?.default_workspace_id;

  const loadConnections = useCallback(async () => {
    setLoading(true);
    try {
      const response = await integrationClient.googleConnections();
      const next = response.connections || [];
      setConnections(next);
      setConnectionId((current) => current || next[0]?.id || "");
    } catch (nextError) { setError(nextError?.message || "Google Drive connections could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadConnections(); }, [loadConnections]);

  const connect = async () => {
    if (!workspaceId) return setError("Your workspace is still loading.");
    try {
      const { url } = await integrationClient.connect("google_drive", workspaceId, `${location.pathname}${location.search}`);
      location.assign(url);
    } catch (nextError) { setError(nextError?.message || "Google Drive could not be connected."); }
  };

  const chooseFolder = async () => {
    if (!connectionId) return;
    setError("");
    try {
      const config = await integrationClient.googlePicker(connectionId);
      const picked = await openDrivePicker({ ...config, mode: "folder" });
      if (picked[0]) setFolder(picked[0]);
    } catch (nextError) { setError(nextError?.message || "That Drive folder could not be selected."); }
  };

  const save = async () => {
    setSaving(true); setProgress(0); setError("");
    try {
      const config = await integrationClient.googlePicker(connectionId);
      const uploaded = await uploadToDrive({ accessToken: config.accessToken, blob, fileName, mimeType, folderId: folder?.id, onProgress: setProgress });
      setProgress(100); setResult(uploaded);
    } catch (nextError) { setError(nextError?.message || "The export could not be saved to Drive."); }
    finally { setSaving(false); }
  };

  const connection = connections.find((item) => item.id === connectionId);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800"><HardDrive className="h-4 w-4 text-blue-600" /> Save export to Google Drive</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </header>
        {loading ? <div className="grid min-h-72 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div> : !connections.length ? (
          <div className="flex min-h-72 flex-col items-center justify-center px-8 text-center">
            <HardDrive className="h-10 w-10 text-blue-600" /><h4 className="mt-4 font-bold text-slate-800">Connect Google Drive</h4>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Choose exactly where exports are saved. NexBoard only receives access to files you select or create.</p>
            <button type="button" onClick={connect} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700">Connect Google Drive</button>
          </div>
        ) : result ? (
          <div className="flex min-h-72 flex-col items-center justify-center px-8 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50"><Check className="h-7 w-7 text-emerald-600" /></span>
            <h4 className="mt-4 font-bold text-slate-800">Saved to Google Drive</h4><p className="mt-1 text-sm text-slate-500">{result.name}</p>
            <div className="mt-5 flex gap-2">{result.webViewLink && <a href={result.webViewLink} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white">Open in Drive <ExternalLink className="h-3.5 w-3.5" /></a>}<button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">Done</button></div>
          </div>
        ) : (
          <div className="space-y-4 p-6">
            <div><label className="text-xs font-bold text-slate-700">Google account</label><select value={connectionId} onChange={(event) => { setConnectionId(event.target.value); setFolder(null); }} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500">{connections.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}</select></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-bold text-slate-700">{fileName}</p><p className="mt-1 text-[11px] text-slate-500">{connection?.display_name} · {Math.max(1, Math.round(blob.size / 1024))} KB</p></div>
            <button type="button" onClick={chooseFolder} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left hover:border-blue-300 hover:bg-blue-50"><FolderOpen className="h-5 w-5 text-blue-600" /><span><span className="block text-xs font-bold text-slate-800">{folder?.name || "My Drive"}</span><span className="block text-[11px] text-slate-500">Choose a destination folder</span></span></button>
            {saving && <div><div className="mb-1.5 flex justify-between text-[11px] font-semibold text-slate-500"><span>Uploading securely</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} /></div></div>}
            {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
            <button type="button" onClick={save} disabled={saving || !connectionId} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}{saving ? "Saving to Drive…" : "Save to Drive"}</button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
