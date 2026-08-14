import { pool } from "../database/pool.js";
import { isZipOfficeFile, officeKindFor } from "../office/fileTypes.js";
import { readObjectMetadata, readObjectPrefix } from "./r2.js";
import { classifyStorageAsset } from "./classification.js";
import { reconcileStorageUsage } from "./entitlements.js";
import { extractionTypesFor, PROCESSOR_VERSION } from "./assetIntelligence.js";

function signatureMatches(mimeType: string, data: Buffer, filename = "") {
  const hex = data.toString("hex");
  const ascii = data.toString("ascii");
  if (isZipOfficeFile(filename) || /vnd\.oasis\.opendocument/.test(mimeType)) return hex.startsWith("504b0304") || hex.startsWith("504b0506") || hex.startsWith("504b0708");
  if (/\.(doc|xls|ppt)$/i.test(filename)) return hex.startsWith("d0cf11e0a1b11ae1");
  if (/\.rtf$/i.test(filename) || /rtf/.test(mimeType)) return ascii.startsWith("{\\rtf");
  if (mimeType === "image/png") return hex.startsWith("89504e470d0a1a0a");
  if (mimeType === "image/jpeg") return hex.startsWith("ffd8ff");
  if (mimeType === "image/gif") return ascii.startsWith("GIF87a") || ascii.startsWith("GIF89a");
  if (mimeType === "image/webp") return ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP";
  if (mimeType === "application/pdf") return ascii.startsWith("%PDF-");
  if (mimeType === "video/webm" || mimeType === "audio/webm") return hex.startsWith("1a45dfa3");
  if (mimeType === "video/mp4" || mimeType === "audio/mp4") return ascii.slice(4, 8) === "ftyp";
  if (mimeType === "audio/wav" || mimeType === "audio/x-wav") return ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WAVE";
  if (mimeType === "audio/mpeg") return ascii.startsWith("ID3") || hex.startsWith("fffb") || hex.startsWith("fff3") || hex.startsWith("fff2");
  return true;
}

export async function processAsset(assetId: string) {
  const result = await pool.query<{ object_key: string; mime_type: string; original_name: string; workspace_id: string; project_id: string | null; owner_id: string; metadata: Record<string, unknown> }>(
    `select object_key,mime_type,original_name,workspace_id,project_id,owner_id,metadata from assets where id=$1 and deleted_at is null`,
    [assetId],
  );
  const asset = result.rows[0];
  if (!asset) return null;
  const [metadata, prefix] = await Promise.all([readObjectMetadata(asset.object_key), readObjectPrefix(asset.object_key)]);
  const classification = classifyStorageAsset({ mimeType: asset.mime_type, originalName: asset.original_name, signature: prefix, metadata: asset.metadata });
  if (!signatureMatches(asset.mime_type, prefix, asset.original_name)) {
    await pool.query(`update assets set status='quarantined',storage_category=$2,verified_mime_type=$3,classification_source=$4,counts_toward_quota=$5,
      metadata=metadata||$6::jsonb,updated_at=now() where id=$1`, [assetId, classification.category, classification.verifiedMimeType, classification.reason, classification.countsTowardQuota, JSON.stringify({ validation: "signature_mismatch" })]);
    await pool.query(`update office_files set status='quarantined',import_warnings=import_warnings||$2::jsonb,updated_at=now() where asset_id=$1`, [assetId, JSON.stringify(["The file signature did not match its declared Office format."])]).catch(() => {});
    await reconcileStorageUsage(asset.workspace_id);
    return "quarantined";
  }
  const officeKind = officeKindFor(asset.original_name, asset.mime_type);
  const macroWarning = /\.xlsm$/i.test(asset.original_name) ? ["Macros are preserved as file data but are never executed by NexBoard."] : [];
  await pool.query(`update assets set status='ready',storage_category=$2,verified_mime_type=$3,classification_source=$4,counts_toward_quota=$5,
    metadata=metadata || $6::jsonb,updated_at=now() where id=$1`, [assetId, classification.category, classification.verifiedMimeType, classification.reason, classification.countsTowardQuota, JSON.stringify({ etag: metadata.ETag, contentType: metadata.ContentType, officeKind, macrosExecutable: false })]);
  if (officeKind) await pool.query(`update office_files set status='ready',import_warnings=$2::jsonb,metadata=metadata||$3::jsonb,updated_at=now() where asset_id=$1`, [assetId, JSON.stringify(macroWarning), JSON.stringify({ inspected: true, previewStatus: "native" })]);
  for (const extractionType of extractionTypesFor({ mimeType: asset.mime_type, name: asset.original_name })) await pool.query(
    `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('asset.intelligence','asset',$1::jsonb,'queued',now(),$2)
     on conflict(idempotency_key) where idempotency_key is not null do update set status=case when jobs.status in ('failed','dead_letter','cancelled') then 'queued' else jobs.status end,run_after=case when jobs.status in ('failed','dead_letter','cancelled') then now() else jobs.run_after end,updated_at=now()`,
    [JSON.stringify({ assetId, extractionType }), `asset-intelligence:${assetId}:${extractionType}:${PROCESSOR_VERSION}`],
  );
  await reconcileStorageUsage(asset.workspace_id);
  return "ready";
}
