import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { backendConfig, projectClient } from "@/api/backend";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, Clock, Copy, GitBranch, Loader2, RefreshCw, X } from "lucide-react";
import { format } from "date-fns";

function snapshotDate(snapshot) {
  return snapshot.created_at || snapshot.created_date;
}

export default function VersionHistory({ projectId, onRestore, onClose }) {
  const independent = backendConfig.provider === "nexboard";
  const navigate = useNavigate();
  const [versions, setVersions] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [selected, setSelected] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState("");

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (independent) {
        const [history, branchResult] = await Promise.all([
          projectClient.listSnapshots(projectId),
          projectClient.listBranches(projectId),
        ]);
        setVersions(history.snapshots || []);
        setBranches(branchResult.branches || []);
      } else {
        const legacy = await base44.entities.CanvasVersion.filter({ project_id: projectId }, "-created_date", 30);
        setVersions(legacy || []);
      }
    } catch (loadError) {
      setError(loadError?.message || "History could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [independent, projectId]);

  useEffect(() => { if (projectId) void loadVersions(); }, [projectId, loadVersions]);

  const openHistoricalCopy = async (version, mode) => {
    setWorking(`${mode}:${version.id}`);
    setError("");
    try {
      if (!independent) {
        const response = await fetch(version.snapshot_url);
        if (!response.ok) throw new Error("This legacy snapshot is unavailable.");
        const data = await response.json();
        onRestore(data.objects || []);
        return;
      }
      const result = await projectClient.restoreSnapshot(projectId, version.id, mode);
      navigate(`/Canvas?id=${encodeURIComponent(result.projectId)}`);
    } catch (restoreError) {
      setError(restoreError?.message || "The historical copy could not be created.");
    } finally {
      setWorking("");
    }
  };

  const toggleCompare = (id) => {
    setComparison(null);
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current.slice(-1), id]);
  };

  const compare = async () => {
    if (selected.length !== 2) return;
    setWorking("compare");
    setError("");
    try {
      const result = await projectClient.compareSnapshots(projectId, selected[0], selected[1]);
      setComparison(result.comparison);
    } catch (compareError) {
      setError(compareError?.message || "These checkpoints could not be compared.");
    } finally {
      setWorking("");
    }
  };

  const archiveBranch = async (branch) => {
    setWorking(`archive:${branch.id}`);
    try {
      await projectClient.updateBranch(projectId, branch.id, { status: "archived" });
      await loadVersions();
    } catch (branchError) {
      setError(branchError?.message || "The branch could not be archived.");
    } finally {
      setWorking("");
    }
  };

  return (
    <aside className="canvas-side-panel flex w-[min(24rem,92vw)] flex-shrink-0 flex-col overflow-hidden border-l border-gray-100 bg-white" style={{ animation: "fadeSlideIn 0.2s ease" }} aria-label="Time travel and branches">
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-gray-100 px-4 py-3">
        <Clock className="h-4 w-4 text-purple-500" />
        <span className="text-sm font-bold text-gray-800">Time travel</span>
        <button onClick={loadVersions} className="ml-auto rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Refresh history"><RefreshCw className="h-3.5 w-3.5" /></button>
        <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Close history"><X className="h-3.5 w-3.5" /></button>
      </div>

      <div className="border-b border-gray-100 bg-gray-50 px-4 py-3 text-xs leading-5 text-gray-600">
        Checkpoints are immutable. Opening one creates a private branch or copy, so your current board is never overwritten.
      </div>

      {error && <div role="alert" className="m-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

      {independent && selected.length > 0 && (
        <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
          <span className="text-xs font-medium text-gray-500">{selected.length}/2 selected</span>
          <button disabled={selected.length !== 2 || working === "compare"} onClick={compare} className="ml-auto rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">
            {working === "compare" ? "Comparing…" : "Compare"}
          </button>
        </div>
      )}

      {comparison && (
        <div className="border-b border-purple-100 bg-purple-50 p-3 text-xs text-purple-900">
          <p className="font-bold">Checkpoint comparison</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white p-2"><strong>{comparison.added?.length || 0}</strong><span className="block text-[10px] text-gray-500">added</span></div>
            <div className="rounded-lg bg-white p-2"><strong>{comparison.removed?.length || 0}</strong><span className="block text-[10px] text-gray-500">removed</span></div>
            <div className="rounded-lg bg-white p-2"><strong>{comparison.changed?.length || 0}</strong><span className="block text-[10px] text-gray-500">changed</span></div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading history…</div>
        ) : versions.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-gray-400"><Clock className="mx-auto mb-2 h-8 w-8 opacity-30" /><p className="font-semibold text-gray-600">No checkpoints yet</p><p className="mt-1">Use Save to create the first one.</p></div>
        ) : versions.map((version, index) => {
          const compareSelected = selected.includes(version.id);
          const creator = version.creator?.name || version.user_name || "NexBoard member";
          return (
            <article key={version.id} className="border-b border-gray-100 px-4 py-3 hover:bg-gray-50">
              <div className="flex items-start gap-3">
                {independent && <button onClick={() => toggleCompare(version.id)} className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded border ${compareSelected ? "border-purple-600 bg-purple-600 text-white" : "border-gray-300 bg-white"}`} aria-label={`${compareSelected ? "Remove" : "Add"} checkpoint from comparison`}>{compareSelected && <Check className="h-3 w-3" />}</button>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><p className="truncate text-xs font-bold text-gray-800">{version.name || (index === 0 ? "Latest checkpoint" : `Revision ${version.revision ?? versions.length - index}`)}</p>{version.protected_by_branch && <GitBranch className="h-3 w-3 text-purple-500" aria-label="Protected by an active branch" />}</div>
                  <p className="mt-0.5 text-[11px] text-gray-500">{creator} · {snapshotDate(version) ? format(new Date(snapshotDate(version)), "MMM d, h:mm a") : "Unknown time"}</p>
                  {version.object_count != null && <p className="mt-1 text-[10px] text-gray-400">{version.object_count.toLocaleString()} objects · {String(version.reason || "saved").replaceAll("_", " ")}</p>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button onClick={() => openHistoricalCopy(version, "branch")} disabled={!!working} className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"><GitBranch className="h-3 w-3" /> {working === `branch:${version.id}` ? "Creating…" : "Create branch"}</button>
                    {independent && <button onClick={() => openHistoricalCopy(version, "copy")} disabled={!!working} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-gray-600 disabled:opacity-50"><Copy className="h-3 w-3" /> {working === `copy:${version.id}` ? "Creating…" : "Create copy"}</button>}
                  </div>
                </div>
              </div>
            </article>
          );
        })}

        {independent && branches.length > 0 && (
          <section className="p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">Branches</h3>
            <div className="space-y-2">
              {branches.map((branch) => <div key={branch.id} className="rounded-xl border border-gray-200 bg-white p-3"><div className="flex items-center gap-2"><GitBranch className="h-3.5 w-3.5 text-purple-500" /><span className="min-w-0 flex-1 truncate text-xs font-bold text-gray-700">{branch.name}</span><span className="rounded-full bg-gray-100 px-2 py-0.5 text-[9px] font-bold uppercase text-gray-500">{branch.status}</span></div><div className="mt-2 flex gap-2"><button onClick={() => navigate(`/Canvas?id=${encodeURIComponent(branch.project_id)}`)} className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-600">Open <ArrowRight className="h-3 w-3" /></button>{branch.status === "active" && <button disabled={!!working} onClick={() => archiveBranch(branch)} className="ml-auto text-[11px] font-semibold text-gray-500 hover:text-gray-800">Archive</button>}</div></div>)}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
