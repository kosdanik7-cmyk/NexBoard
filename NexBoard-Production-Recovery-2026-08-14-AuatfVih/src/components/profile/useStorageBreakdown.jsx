import { useEffect, useState } from "react";
import { assetClient } from "@/api/backend/assetClient";
import { projectClient } from "@/api/backend/projectClient";
import { assetSizeBytes } from "@/lib/userAssets";

export const STORAGE_CATEGORY_KEYS = [
  "images", "video", "audio", "pdfs", "office_documents", "spreadsheets",
  "code_text", "derivatives", "ai_artifacts", "other",
];

const emptyCategories = () => Object.fromEntries(STORAGE_CATEGORY_KEYS.map((key) => [key, { bytes: 0, physicalBytes: 0, count: 0 }]));

function buildProjectUsage(assets, projects) {
  const map = new Map((projects || []).map((project) => [project.id, { id: project.id, name: project.name || "Untitled", bytes: 0, count: 0, categories: {} }]));
  let unassignedBytes = 0;
  let unassignedCount = 0;
  for (const asset of assets) {
    const size = assetSizeBytes(asset);
    const project = asset.project_id ? map.get(asset.project_id) : null;
    if (!project) { unassignedBytes += size; unassignedCount += 1; continue; }
    project.bytes += size;
    project.count += 1;
    const category = STORAGE_CATEGORY_KEYS.includes(asset.storage_category) ? asset.storage_category : "other";
    project.categories[category] = (project.categories[category] || 0) + 1;
  }
  return {
    projectUsage: [...map.values()].filter((row) => row.count).sort((a, b) => b.bytes - a.bytes),
    unassignedBytes,
    unassignedCount,
  };
}

export function useStorageBreakdown(user) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const workspaceId = user?.default_workspace_id;

  useEffect(() => {
    if (!user?.email) return undefined;
    let cancelled = false;
    setLoading(true);

    const load = async () => {
      const [{ assets = [] }, usageResult, projectResult] = await Promise.all([
        assetClient.list(workspaceId), assetClient.usage(workspaceId), projectClient.list(workspaceId),
      ]);
      const byKind = emptyCategories();
      for (const [category, value] of Object.entries(usageResult.usage?.breakdown || {})) {
        const key = STORAGE_CATEGORY_KEYS.includes(category) ? category : "other";
        byKind[key].bytes += Number(value?.bytes || 0);
        byKind[key].physicalBytes += Number(value?.physical_bytes || value?.bytes || 0);
        byKind[key].count += Number(value?.asset_count || 0);
      }
      const project = buildProjectUsage(assets, projectResult.projects || []);
      return {
        assets,
        totalBytes: Number(usageResult.usage?.total_bytes || 0),
        limitBytes: Number(usageResult.quotaBytes || 0),
        byKind,
        reconciliationStatus: usageResult.usage?.reconciliation_status || "pending",
        derivativesCountTowardQuota: Boolean(usageResult.derivativesCountTowardQuota),
        ...project,
      };
    };

    if (!workspaceId) {
      setData(null);
      setLoading(false);
      return () => { cancelled = true; };
    }
    load().then((next) => { if (!cancelled) setData(next); }).catch(() => { if (!cancelled) setData(null); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.email, workspaceId]);

  return { data, loading };
}
