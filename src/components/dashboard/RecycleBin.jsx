import React, { useCallback, useEffect, useState } from "react";
import { File, Folder, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { projectClient } from "@/api/backend";

function expiresIn(item) {
  if (!item.purge_after) return "Retention date unavailable";
  const date = new Date(item.purge_after);
  return Number.isNaN(date.getTime()) ? "Retention date unavailable" : `Deletes ${formatDistanceToNow(date, { addSuffix: true })}`;
}

export default function RecycleBin({ workspaceId, onProjectRestored }) {
  const [data, setData] = useState({ projects: [], assets: [], branches: [] });
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(null);
  const [confirmation, setConfirmation] = useState("");

  const load = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError("");
    try { setData(await projectClient.recycleBin(workspaceId)); }
    catch (loadError) { setError(loadError?.message || "The recycle bin could not be loaded."); }
    finally { setLoading(false); }
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  const restore = async (kind, item) => {
    setWorking(`restore:${item.id}`);
    setError("");
    try {
      if (kind === "project") {
        await projectClient.restoreProject(item.id);
        onProjectRestored?.();
      } else await projectClient.restoreAsset(item.id);
      await load();
    } catch (restoreError) { setError(restoreError?.message || "This item could not be restored."); }
    finally { setWorking(""); }
  };

  const permanentlyDelete = async () => {
    if (!confirming || confirmation !== confirming.name) return;
    setWorking(`delete:${confirming.id}`);
    setError("");
    try {
      if (confirming.kind === "project") await projectClient.permanentlyDeleteProject(confirming.id, confirmation);
      else await projectClient.permanentlyDeleteAsset(confirming.id, confirmation);
      setConfirming(null);
      setConfirmation("");
      await load();
    } catch (deleteError) { setError(deleteError?.message || "This item could not be permanently deleted."); }
    finally { setWorking(""); }
  };

  const rows = [
    ...(data.projects || []).map((item) => ({ ...item, kind: "project", displayName: item.name, Icon: Folder })),
    ...(data.assets || []).map((item) => ({ ...item, kind: "asset", displayName: item.original_name, Icon: File })),
  ];

  if (loading) return <div className="flex items-center justify-center gap-2 py-24 text-sm text-gray-400"><Loader2 className="h-5 w-5 animate-spin" /> Loading recycle bin…</div>;

  return (
    <section aria-labelledby="recycle-heading">
      <div className="mb-6">
        <h1 id="recycle-heading" className="text-2xl font-bold text-gray-900">Recycle bin</h1>
        <p className="mt-1 text-sm text-gray-500">Restore projects and files before their plan-based retention period ends. Restored projects keep public links revoked for safety.</p>
      </div>
      {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {!rows.length ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white py-20 text-center"><Trash2 className="mx-auto h-8 w-8 text-gray-300" /><p className="mt-3 text-sm font-semibold text-gray-600">Recycle bin is empty</p></div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {rows.map((item) => <div key={`${item.kind}:${item.id}`} className="flex flex-col gap-3 border-b border-gray-100 p-4 last:border-0 sm:flex-row sm:items-center"><div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-gray-50 text-gray-500"><item.Icon className="h-4 w-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-gray-800">{item.displayName}</p><p className="mt-0.5 text-xs text-gray-400">{item.kind === "asset" ? `${item.storage_category || "File"} · ${Math.max(1, Math.round((item.size_bytes || 0) / 1024)).toLocaleString()} KB · ` : "Project · "}{expiresIn(item)}</p></div><div className="flex gap-2"><button disabled={!!working} onClick={() => restore(item.kind, item)} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"><RotateCcw className="h-3.5 w-3.5" />{working === `restore:${item.id}` ? "Restoring…" : "Restore"}</button><button disabled={!!working} onClick={() => { setConfirming({ id: item.id, kind: item.kind, name: item.displayName }); setConfirmation(""); }} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Delete forever</button></div></div>)}
        </div>
      )}

      {confirming && <div className="fixed inset-0 z-[100] grid place-items-center bg-gray-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-forever-title"><div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"><h2 id="delete-forever-title" className="text-lg font-bold text-gray-900">Delete forever?</h2><p className="mt-2 text-sm leading-6 text-gray-600">This cannot be undone. Type <strong>{confirming.name}</strong> to confirm.</p><input autoFocus value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-4 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100" aria-label="Confirmation name" /><div className="mt-5 flex justify-end gap-2"><button onClick={() => setConfirming(null)} className="rounded-xl px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100">Cancel</button><button disabled={confirmation !== confirming.name || !!working} onClick={permanentlyDelete} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{working.startsWith("delete:") ? "Deleting…" : "Delete forever"}</button></div></div></div>}
    </section>
  );
}
