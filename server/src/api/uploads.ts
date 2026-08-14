import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { abortUpload, assetAccess, completeUpload, initiateUpload } from "../storage/uploads.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { reconcileStorageUsage, workspaceEntitlements } from "../storage/entitlements.js";
import { recycleRetentionDays } from "../storage/retention.js";

export async function uploadRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.post("/v1/uploads/initiate", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request, reply) => reply.status(201).send(await initiateUpload(request.auth.userId, request.body)));
  app.post("/v1/uploads/:uploadId/complete", async (request) => completeUpload(request.auth.userId, z.string().uuid().parse((request.params as Record<string, string>).uploadId), request.body));
  app.post("/v1/uploads/:uploadId/abort", async (request) => abortUpload(request.auth.userId, z.string().uuid().parse((request.params as Record<string, string>).uploadId)));
  app.get("/v1/assets/:assetId/access", async (request) => assetAccess(request.auth.userId, z.string().uuid().parse((request.params as Record<string, string>).assetId), (request.query as Record<string, string>).download === "true"));
  app.get("/v1/assets", async (request) => {
    const workspaceId = z.string().uuid().optional().parse((request.query as Record<string, string>).workspaceId);
    const result = await query(
      `select id,workspace_id,project_id,original_name,mime_type,verified_mime_type,storage_category,counts_toward_quota,size_bytes,sha256,status,metadata,created_at,updated_at
       from assets where owner_id=$1 and deleted_at is null and ($2::uuid is null or workspace_id=$2) order by updated_at desc limit 500`,
      [request.auth.userId, workspaceId || null],
    );
    return { assets: result.rows };
  });
  app.get("/v1/assets/:assetId", async (request) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    await assetAccess(request.auth.userId, assetId);
    const asset = await query(`select id,workspace_id,project_id,original_name,mime_type,verified_mime_type,storage_category,counts_toward_quota,size_bytes,sha256,status,metadata,created_at,updated_at from assets where id=$1 and deleted_at is null`, [assetId]);
    if (!asset.rows[0]) throw new ApiError(404, "ASSET_NOT_FOUND", "Asset not found.");
    return { asset: asset.rows[0] };
  });
  app.delete("/v1/assets/:assetId", async (request) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    const retentionDays = await transaction(async (client) => {
      const asset = await client.query<{ id: string; workspace_id: string }>(`select id,workspace_id from assets where id=$1 and owner_id=$2 and deleted_at is null for update`, [assetId, request.auth.userId]);
      if (!asset.rows[0]) throw new ApiError(404, "ASSET_NOT_FOUND", "Asset not found.");
      const references = await client.query<{ count: string }>(`select count(*)::text count from asset_references where asset_id=$1`, [assetId]);
      if (Number(references.rows[0]?.count || 0) > 0) throw new ApiError(409, "ASSET_IN_USE", "Remove this file from every canvas before deleting it.", { references: Number(references.rows[0]?.count || 0) });
      const linked = await client.query<{ used: boolean }>(
        `select exists(select 1 from profiles where avatar_asset_id=$1)
          or exists(select 1 from workspaces where logo_asset_id=$1)
          or exists(select 1 from projects where thumbnail_asset_id=$1)
          or exists(select 1 from project_snapshots where snapshot_asset_id=$1)
          or exists(select 1 from assets where thumbnail_asset_id=$1 and deleted_at is null) used`,
        [assetId],
      );
      if (linked.rows[0]?.used) throw new ApiError(409, "ASSET_IN_USE", "Remove this file from the profile, project, workspace, or snapshot using it before deleting it.");
      const days = await recycleRetentionDays(asset.rows[0].workspace_id, client);
      await client.query(`update assets set deleted_at=now(),deleted_by=$2,purge_after=now()+($3::text||' days')::interval,updated_at=now() where id=$1`, [assetId, request.auth.userId, days]);
      await client.query(`insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('asset.delete','asset',$1::jsonb,'queued',now()+($2::text||' days')::interval,$3) on conflict(idempotency_key) where idempotency_key is not null do nothing`, [JSON.stringify({ assetId }), days, `asset-delete:${assetId}`]);
      await reconcileStorageUsage(asset.rows[0].workspace_id, client);
      return days;
    });
    return { deleted: true, retentionDays };
  });

  app.get("/v1/storage/usage", async (request) => {
    const workspaceId = z.string().uuid().parse((request.query as Record<string, string>).workspaceId);
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [workspaceId, request.auth.userId]);
    if (!membership.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "You cannot view storage for this workspace.");
    let result = await query(`select workspace_id,total_bytes,asset_count,breakdown,reconciliation_status,reconciliation_details,reconciled_at,updated_at from storage_usage where workspace_id=$1`, [workspaceId]);
    if (!result.rows[0]) {
      await reconcileStorageUsage(workspaceId);
      result = await query(`select workspace_id,total_bytes,asset_count,breakdown,reconciliation_status,reconciliation_details,reconciled_at,updated_at from storage_usage where workspace_id=$1`, [workspaceId]);
    }
    const entitlements = await workspaceEntitlements(workspaceId);
    return {
      usage: result.rows[0] || { workspace_id: workspaceId, total_bytes: "0", asset_count: "0", breakdown: {}, reconciliation_status: "complete" },
      quotaBytes: Number(entitlements.storage_bytes || 0),
      derivativesCountTowardQuota: false,
    };
  });
}
