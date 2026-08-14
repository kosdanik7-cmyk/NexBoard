import { base44 } from "@/api/base44Client";
import { STORAGE_MB } from "@/components/profile/planConfig";
import { validateFile, readVideoDuration, videoTooLong } from "@/lib/uploadLimits";
import { compressImage, hashFile } from "@/lib/imageCompression";
import { backendConfig } from "@/api/backend/config";
import { assetClient } from "@/api/backend/assetClient";

// ─────────────────────────────────────────────────────────────────────────────
// Global per-user asset store.
// Every file a user uploads (image / video / etc.) is saved here ONCE and is
// available across ALL of their canvases. Each asset records its EXACT byte size
// so the user's storage usage reflects real consumption, and stays consumed until
// they delete the asset from their library.
// ─────────────────────────────────────────────────────────────────────────────

export function kindFromType(type = "") {
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  return "other";
}

// Postgres bigint values are serialized as strings by the API. Coercing them
// before arithmetic prevents several asset sizes from being concatenated into
// a false multi-terabyte storage total.
export function assetSizeBytes(assetOrValue) {
  const raw = typeof assetOrValue === "object" && assetOrValue !== null
    ? assetOrValue.size_bytes
    : assetOrValue;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

// Bytes currently used by a user across their whole asset library.
export async function getUsedBytes(email) {
  if (!email) return 0;
  const assets = /** @type {any[]} */ (await base44.entities.UserAsset.filter({ owner_email: email }).catch(() => []));
  return assets.reduce((sum, asset) => sum + assetSizeBytes(asset), 0);
}

// Storage limit for a plan, in bytes.
/** @param {"free" | "pro" | "ultra" | string} plan */
export function planLimitBytes(plan) {
  const mb = STORAGE_MB[plan] ?? STORAGE_MB.free;
  return mb * 1024 * 1024;
}

// Upload a single file, enforce the plan's storage limit, and record it as a
// global UserAsset. Returns { asset } on success, or { error } if it would
// exceed the storage quota / failed to upload.
/**
 * @param {File} file
 * @param {{email?: string, plan?: "free" | "pro" | "ultra" | string, usedBytes?: number, onStage?: (stage: string, progress?: number) => void, workspaceId?: string, projectId?: string}} options
 */
export async function uploadUserAsset(file, { email, plan = "free", usedBytes, onStage, workspaceId, projectId } = {}) {
  if (!email) return { error: "You must be signed in to upload." };
  const stage = (name, progress) => onStage?.(name, progress);

  // 1. Plan rules — checked before any bytes leave the device, so an oversized
  //    or unsupported file never costs storage, transfer time or credits.
  stage("checking");
  const check = validateFile(file, plan);
  if (!check.ok) return { error: check.reason, upgradable: check.upgradable };

  if (check.category === "video") {
    const tooLong = videoTooLong(await readVideoDuration(file), plan);
    if (tooLong) return { error: tooLong, upgradable: plan !== "ultra" };
  }

  // 2. Shrink oversized photos locally — big quality win per byte stored.
  stage("preparing");
  const prepared = await compressImage(file).catch(() => file);

  if (backendConfig.provider === "nexboard" && backendConfig.newStorage) {
    if (!workspaceId) return { error: "Your NexBoard workspace is still loading. Try the upload again in a moment." };
    stage("uploading");
    const uploaded = await assetClient.upload(prepared, { workspaceId, projectId, onProgress: (progress) => stage("uploading", progress) });
    const assetId = uploaded.id || uploaded.assetId;
    const access = assetId ? await assetClient.access(assetId).catch(() => null) : null;
    stage("ready");
    return {
      asset: {
        ...uploaded,
        id: assetId,
        asset_id: assetId,
        original_name: uploaded.original_name || prepared.name,
        file_name: uploaded.original_name || prepared.name,
        mime_type: uploaded.mime_type || prepared.type,
        file_type: uploaded.mime_type || prepared.type,
        file_url: access?.url || null,
      },
      reused: !!uploaded.deduplicated,
    };
  }

  // 3. Reuse an identical file the user already uploaded instead of paying to
  //    store and transfer the same bytes twice.
  const contentHash = await hashFile(prepared).catch(() => "");
  if (contentHash) {
    const existing = await base44.entities.UserAsset
      .filter({ owner_email: email, content_hash: contentHash })
      .catch(() => []);
    if (existing?.[0]) { stage("ready"); return { asset: existing[0], reused: true }; }
  }

  const limit = planLimitBytes(plan);
  const used = usedBytes != null ? usedBytes : await getUsedBytes(email);
  if (used + prepared.size > limit) {
    return {
      error: `Not enough storage. This file is ${formatBytes(prepared.size)} but you only have ${formatBytes(Math.max(0, limit - used))} left on your plan.`,
      upgradable: plan !== "ultra",
    };
  }

  stage("uploading");
  const { file_url, asset_id } = /** @type {any} */ (await base44.integrations.Core.UploadFile({ file: prepared }).catch(() => ({})));
  if (!file_url) return { error: `“${file.name}” didn’t finish uploading. Check your connection and retry.` };

  stage("saving");
  const asset = await base44.entities.UserAsset.create({
    owner_email: email,
    file_url,
    asset_id,
    file_name: prepared.name,
    file_type: prepared.type,
    kind: kindFromType(prepared.type),
    size_bytes: prepared.size,
    content_hash: contentHash,
  }).catch(() => null);

  if (!asset) return { error: "The file uploaded but couldn’t be saved to your library. Please retry." };
  stage("ready");
  return { asset };
}

// Delete an asset from the user's library (frees the storage).
export async function deleteUserAsset(id) {
  if (backendConfig.provider === "nexboard" && backendConfig.newStorage) {
    await assetClient.delete?.(id);
    return;
  }
  await base44.entities.UserAsset.delete(id).catch(() => {});
}

export function formatBytes(bytes) {
  const normalized = assetSizeBytes(bytes);
  if (!normalized) return "0 MB";
  const mb = normalized / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(normalized / 1024))} KB`;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  return `${(mb / 1024).toFixed((mb / 1024) < 10 ? 2 : 1)} GB`;
}
