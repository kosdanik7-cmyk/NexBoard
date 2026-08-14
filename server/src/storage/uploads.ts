import { randomUUID } from "node:crypto";
import { uploadCompleteSchema, uploadInitiateSchema } from "@nexboard/contracts";
import { transaction, query } from "../database/pool.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { ApiError } from "../utilities/errors.js";
import { assertUploadAllowed, reconcileStorageUsage } from "./entitlements.js";
import { createAccessUrl, createUploadTarget, deleteObject, readObjectMetadata, safeObjectKey, storageProvider } from "./r2.js";
import { env } from "../config.js";
import { officeKindFor } from "../office/fileTypes.js";
import { processAsset } from "./processAsset.js";
import { classifyStorageAsset } from "./classification.js";

export async function initiateUpload(userId: string, raw: unknown) {
  const input = uploadInitiateSchema.parse(raw);
  const upload = await transaction(async (client) => {
    if (input.projectId) {
      await requireProjectRole(input.projectId, userId, "editor", client);
      const project = await client.query(`select 1 from projects where id=$1 and workspace_id=$2 and deleted_at is null`, [input.projectId, input.workspaceId]);
      if (!project.rowCount) throw new ApiError(409, "UPLOAD_WORKSPACE_MISMATCH", "The upload workspace does not match the project.");
    } else {
      const member = await client.query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, userId]);
      if (!member.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "You cannot upload to this workspace.");
    }
    const { entitlements } = await assertUploadAllowed({ workspaceId: input.workspaceId, mimeType: input.mimeType, sizeBytes: input.sizeBytes }, client);
    const concurrentLimit = Number(entitlements.max_concurrent_uploads || 0);
    if (concurrentLimit > 0) {
      const active = await client.query<{ count: string }>(`select count(*)::text count from upload_sessions where workspace_id=$1 and user_id=$2 and state='pending' and expires_at>now()`, [input.workspaceId, userId]);
      if (Number(active.rows[0]?.count || 0) >= concurrentLimit) throw new ApiError(429, "CONCURRENT_UPLOAD_LIMIT", "Finish or cancel an active upload before starting another.", { limit: concurrentLimit });
    }
    if (input.sha256) {
      const existing = await client.query<{ id: string; original_name: string }>(
        `select id,original_name from assets where workspace_id=$1 and sha256=$2 and size_bytes=$3 and status='ready' and deleted_at is null
         and (($4::text is null and coalesce(metadata->>'purpose','')='') or metadata->>'purpose'=$4) limit 1`,
        [input.workspaceId, input.sha256, input.sizeBytes, input.purpose || null],
      );
      if (existing.rows[0]) return { deduplicated: true as const, assetId: existing.rows[0].id };
    }
    const uploadId = randomUUID();
    const objectKey = safeObjectKey(input.workspaceId, uploadId, input.originalName);
    await client.query(
      `insert into upload_sessions(id,user_id,workspace_id,project_id,expected_size,mime_type,original_name,object_key,state,expires_at,sha256,purpose)
       values($1,$2,$3,$4,$5,$6,$7,$8,'pending',now()+interval '15 minutes',$9,$10)`,
      [uploadId, userId, input.workspaceId, input.projectId || null, input.sizeBytes, input.mimeType, input.originalName, objectKey, input.sha256 || null, input.purpose || null],
    );
    return { deduplicated: false as const, uploadId, objectKey, input };
  });
  if (upload.deduplicated) return upload;
  return { uploadId: upload.uploadId, ...(await createUploadTarget(upload.objectKey, upload.input.mimeType, upload.input.sizeBytes)), expiresIn: 600 };
}

export async function completeUpload(userId: string, uploadId: string, raw: unknown) {
  const input = uploadCompleteSchema.parse(raw);
  const completed = await transaction(async (client) => {
    const session = await client.query<{
      id: string; user_id: string; workspace_id: string; project_id: string | null; expected_size: string;
      mime_type: string; original_name: string; object_key: string; state: string; sha256: string | null; purpose: string | null;
    }>(`select * from upload_sessions where id=$1 for update`, [uploadId]);
    const upload = session.rows[0];
    if (!upload || upload.user_id !== userId) throw new ApiError(404, "UPLOAD_NOT_FOUND", "Upload session not found.");
    if (upload.state === "completed") {
      const asset = await client.query(`select * from assets where upload_session_id=$1`, [uploadId]);
      return { asset: asset.rows[0], duplicate: true };
    }
    if (upload.state !== "pending") throw new ApiError(409, "UPLOAD_STATE_INVALID", "This upload cannot be completed.");
    const metadata = await readObjectMetadata(upload.object_key);
    if (Number(metadata.ContentLength) !== Number(upload.expected_size)) throw new ApiError(409, "UPLOAD_SIZE_MISMATCH", "The uploaded file size does not match the expected size.");
    if (metadata.ContentType && metadata.ContentType !== upload.mime_type) throw new ApiError(409, "UPLOAD_TYPE_MISMATCH", "The uploaded file type does not match the request.");
    const assetId = randomUUID();
    const officeKind = officeKindFor(upload.original_name, upload.mime_type);
    const assetMetadata = upload.purpose ? { purpose: upload.purpose } : {};
    const classification = classifyStorageAsset({ mimeType: upload.mime_type, originalName: upload.original_name, metadata: assetMetadata });
    const needsProcessing = /^(image|video|audio)\//.test(upload.mime_type) || upload.mime_type === "application/pdf" || !!officeKind;
    const result = await client.query(
      `insert into assets(id,workspace_id,owner_id,project_id,storage_provider,bucket,object_key,original_name,mime_type,size_bytes,sha256,status,upload_session_id,
        storage_category,verified_mime_type,classification_source,counts_toward_quota,metadata)
       values($1,$2,$3,$4,$13,$5,$6,$7,$8,$9,$10,$12,$11,$14,$15,$16,$17,$18::jsonb) returning *`,
      [assetId, upload.workspace_id, userId, upload.project_id, env.R2_BUCKET, upload.object_key, upload.original_name,
        upload.mime_type, upload.expected_size, input.sha256 || upload.sha256, uploadId, needsProcessing ? "processing" : "ready", storageProvider(),
        classification.category, classification.verifiedMimeType, classification.reason, classification.countsTowardQuota, JSON.stringify(assetMetadata)],
    );
    await client.query(`update upload_sessions set state='completed',completed_at=now(),etag=$2 where id=$1`, [uploadId, input.etag || metadata.ETag || null]);
    if (officeKind) {
      await client.query(
        `insert into office_files(asset_id,workspace_id,project_id,office_kind,current_revision,status,last_imported_at)
         values($1,$2,$3,$4,1,'processing',now()) on conflict(asset_id) do nothing`,
        [assetId, upload.workspace_id, upload.project_id, officeKind],
      );
      await client.query(
        `insert into office_file_revisions(asset_id,revision,object_key,mime_type,size_bytes,sha256,author_id,source,change_summary)
         values($1,1,$2,$3,$4,$5,$6,'upload','Original upload') on conflict(asset_id,revision) do nothing`,
        [assetId, upload.object_key, upload.mime_type, upload.expected_size, input.sha256 || upload.sha256, userId],
      );
    }
    await reconcileStorageUsage(upload.workspace_id, client);
    return { asset: result.rows[0], duplicate: false };
  });
  if (completed.asset?.status === "processing") {
    await processAsset(completed.asset.id).catch(async (error) => {
      await query(`update assets set status='failed',metadata=metadata||$2::jsonb,updated_at=now() where id=$1`, [completed.asset.id, JSON.stringify({ processingError: error instanceof Error ? error.message : String(error) })]);
      await query(`update office_files set status='failed',import_warnings=import_warnings||$2::jsonb,updated_at=now() where asset_id=$1`, [completed.asset.id, JSON.stringify(["File inspection failed. Retry the upload or download the original."])]).catch(() => {});
    });
    const refreshed = await query(`select * from assets where id=$1`, [completed.asset.id]);
    return { ...completed, asset: refreshed.rows[0] || completed.asset };
  }
  return completed;
}

export async function abortUpload(userId: string, uploadId: string) {
  const result = await query<{ object_key: string }>(`update upload_sessions set state='aborted',updated_at=now() where id=$1 and user_id=$2 and state='pending' returning object_key`, [uploadId, userId]);
  const aborted = result.rows[0];
  if (!aborted) throw new ApiError(404, "UPLOAD_NOT_FOUND", "Upload session not found.");
  await deleteObject(aborted.object_key).catch(() => {});
  return { ok: true };
}

export async function assetAccess(userId: string, assetId: string, download = false) {
  const result = await query<{ object_key: string; status: string }>(
    `select a.object_key,a.status from assets a
     where a.id=$1 and a.deleted_at is null and a.status in ('ready','processing') and (
       a.owner_id=$2 or exists(select 1 from workspace_members wm where wm.workspace_id=a.workspace_id and wm.user_id=$2 and wm.status='active')
       or (a.project_id is not null and has_project_role(a.project_id,'viewer',$2))
     )`, [assetId, userId],
  );
  if (!result.rows[0]) throw new ApiError(404, "ASSET_NOT_FOUND", "Asset not found.");
  return { url: await createAccessUrl(result.rows[0].object_key, download ? "attachment" : "inline"), expiresIn: 3600 };
}
