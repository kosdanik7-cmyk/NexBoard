import { useEffect, useState } from "react";
import { usageClient } from "@/api/backend/usageClient";
import { bytesToMegabytes, parseDecimalCount } from "./usageNumbers";

export function useUsageStats(user, _plan) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.id && !user?.email) { setLoading(false); return undefined; }
    let cancelled = false;
    setLoading(true);
    setError("");
    usageClient.mine().then(({ analytics }) => {
      if (cancelled) return;
      setStats({
        storageBytes: String(analytics.storageBytes || "0"),
        storageMb: bytesToMegabytes(analytics.storageBytes),
        storageLimitMb: bytesToMegabytes(analytics.storageLimitBytes),
        aiUsed: parseDecimalCount(analytics.aiRequestsUsed),
        aiLimit: parseDecimalCount(analytics.aiRequestsLimit),
        totalWorkspaces: Number(analytics.workspaceCount || 0),
        totalProjects: Number(analytics.projectCount || 0),
        starredProjects: Number(analytics.starredProjectCount || 0),
        sharedProjects: Number(analytics.sharedProjectCount || 0),
        totalAssets: Number(analytics.assetCount || 0),
        totalMessages: Number(analytics.messageCount || 0),
        totalVoiceNotes: Number(analytics.voiceNoteCount || 0),
        plan: analytics.plan,
        projects: (analytics.projects || []).map((project) => ({ ...project, updated_date: project.updatedAt })),
      });
    }).catch((failure) => {
      if (!cancelled) setError(`${failure?.message || "Usage analytics could not be loaded."}${failure?.requestId ? ` Request ${failure.requestId}.` : ""}`);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.email, user?.id]);

  return { stats, loading, error };
}

export function formatStorage(mb) {
  if (mb == null || !Number.isFinite(mb) || mb < 0) return "—";
  if (mb === 0) return "0 MB";
  if (mb < 1) return `${Math.max(1, Math.round(mb * 1024))} KB`;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  return `${(mb / 1024).toFixed((mb / 1024) < 10 ? 2 : 1)} GB`;
}
