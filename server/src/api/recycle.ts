import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { query, transaction } from "../database/pool.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { recycleRetentionDays } from "../storage/retention.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";

async function requireWorkspaceRecycleAdmin(workspaceId: string, userId: string) {
  const membership = await query<{ role: string }>(
    `select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [workspaceId, userId],
  );
  if (!membership.rows[0] || !["owner", "admin"].includes(membership.rows[0].role)) throw new ApiError(403, "RECYCLE_PERMISSION_DENIED", "Workspace owner or administrator access is required.");
  return membership.rows[0].role;
}

export async function recycleRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/recycle", async (request) => {
    const workspaceId = z.string().uuid().parse((request.query as Record<string, string>).workspaceId);
    await requireWorkspaceRecycleAdmin(workspaceId, request.auth.userId);
    const [projects, assets, branches] = await Promise.all([
      query(`select id,name,description,deleted_at,purge_after,deleted_by from projects where workspace_id=$1 and deleted_at is not null order by deleted_at desc limit 500`, [workspaceId]),
      query(`select id,original_name,mime_type,storage_category,size_bytes,deleted_at,purge_after,deleted_by from assets where workspace_id=$1 and deleted_at is not null order by deleted_at desc limit 500`, [workspaceId]),
      query(`select b.id,b.name,b.project_id,b.source_project_id,b.deleted_at,b.purge_after,b.deleted_by from project_branches b join projects p on p.id=b.source_project_id where p.workspace_id=$1 and b.deleted_at is not null order by b.deleted_at desc limit 500`, [workspaceId]),
    ]);
    return { projects: projects.rows, assets: assets.rows, branches: branches.rows };
  });

  app.get("/v1/projects/:projectId/recycle/objects", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    const objects = await query(
      `select id,type,x,y,width,height,rotation,z_index,data,deleted_at,purge_after,deleted_by from canvas_objects where project_id=$1 and deleted_at is not null order by deleted_at desc limit 1000`, [projectId],
    );
    return { objects: objects.rows };
  });

  app.post("/v1/recycle/projects/:projectId/restore", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const restored = await transaction(async (client) => {
      const project = await client.query<{ workspace_id: string; owner_id: string }>(`select workspace_id,owner_id from projects where id=$1 and deleted_at is not null and (purge_after is null or purge_after>now()) for update`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "RECYCLED_PROJECT_NOT_FOUND", "The recycled project was not found or its retention window expired.");
      const member = await client.query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [project.rows[0].workspace_id, request.auth.userId]);
      if (project.rows[0].owner_id !== request.auth.userId && !["owner", "admin"].includes(member.rows[0]?.role || "")) throw new ApiError(403, "RECYCLE_PERMISSION_DENIED", "Only the project owner or a workspace administrator can restore this project.");
      const result = await client.query(`update projects set deleted_at=null,deleted_by=null,purge_after=null,visibility=coalesce(previous_visibility,'private'),updated_at=now() where id=$1 returning *`, [projectId]);
      await client.query(`update jobs set status='cancelled',cancel_requested_at=now(),updated_at=now() where idempotency_key=$1 and status in ('queued','retry')`, [`project-purge:${projectId}`]);
      return result.rows[0];
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.recycle_restore", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    return { project: restored, shareLinksRemainRevoked: true };
  });

  app.delete("/v1/recycle/projects/:projectId/permanent", async (request, reply) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const input = z.object({ confirmationName: z.string().min(1).max(160) }).strict().parse(request.body);
    await transaction(async (client) => {
      const project = await client.query<{ name: string; workspace_id: string; owner_id: string }>(`select name,workspace_id,owner_id from projects where id=$1 and deleted_at is not null for update`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "RECYCLED_PROJECT_NOT_FOUND", "Recycled project not found.");
      const member = await client.query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [project.rows[0].workspace_id, request.auth.userId]);
      if (project.rows[0].owner_id !== request.auth.userId && !["owner", "admin"].includes(member.rows[0]?.role || "")) throw new ApiError(403, "RECYCLE_PERMISSION_DENIED", "Only the project owner or a workspace administrator can permanently delete this project.");
      if (input.confirmationName !== project.rows[0].name) throw new ApiError(409, "PERMANENT_DELETE_CONFIRMATION_MISMATCH", "Type the exact project name to confirm permanent deletion.");
      await client.query(`update projects set purge_after=now(),updated_at=now() where id=$1`, [projectId]);
      await client.query(
        `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('project.purge','storage',$1::jsonb,'queued',now(),$2)
         on conflict(idempotency_key) where idempotency_key is not null do update set status='queued',run_after=now(),cancel_requested_at=null,updated_at=now()`,
        [JSON.stringify({ projectId, permanent: true }), `project-purge:${projectId}`],
      );
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.permanent_delete", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    return reply.status(202).send({ queued: true, irreversible: true });
  });

  app.post("/v1/projects/:projectId/recycle/objects/:objectId/restore", async (request) => {
    const params = z.object({ projectId: z.string().uuid(), objectId: z.string().min(1).max(200) }).parse(request.params);
    await requireProjectRole(params.projectId, request.auth.userId, "admin");
    const object = await transaction(async (client) => {
      const restored = await client.query(`update canvas_objects set deleted_at=null,deleted_by=null,purge_after=null,updated_by=$3,updated_at=now() where project_id=$1 and id=$2 and deleted_at is not null and (purge_after is null or purge_after>now()) returning *`, [params.projectId, params.objectId, request.auth.userId]);
      if (!restored.rows[0]) throw new ApiError(404, "RECYCLED_OBJECT_NOT_FOUND", "The recycled object was not found or its retention window expired.");
      const assetIds = await client.query<{ id: string }>(`select distinct a.id from assets a where a.id in (select asset_id from asset_references where project_id=$1 and object_id=$2) and a.deleted_at is null`, [params.projectId, params.objectId]);
      return { ...restored.rows[0], availableAssetIds: assetIds.rows.map((asset) => asset.id) };
    });
    return { object };
  });

  app.delete("/v1/projects/:projectId/recycle/objects/:objectId/permanent", async (request) => {
    const params = z.object({ projectId: z.string().uuid(), objectId: z.string().min(1).max(200) }).parse(request.params);
    await requireProjectRole(params.projectId, request.auth.userId, "admin");
    const result = await query(`delete from canvas_objects where project_id=$1 and id=$2 and deleted_at is not null returning id`, [params.projectId, params.objectId]);
    if (!result.rowCount) throw new ApiError(404, "RECYCLED_OBJECT_NOT_FOUND", "Recycled object not found.");
    return { deleted: true, irreversible: true };
  });

  app.post("/v1/recycle/assets/:assetId/restore", async (request) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    const restored = await transaction(async (client) => {
      const asset = await client.query<{ workspace_id: string; owner_id: string }>(`select workspace_id,owner_id from assets where id=$1 and deleted_at is not null and (purge_after is null or purge_after>now()) for update`, [assetId]);
      if (!asset.rows[0]) throw new ApiError(404, "RECYCLED_ASSET_NOT_FOUND", "The recycled asset was not found or its retention window expired.");
      const member = await client.query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [asset.rows[0].workspace_id, request.auth.userId]);
      if (asset.rows[0].owner_id !== request.auth.userId && !["owner", "admin"].includes(member.rows[0]?.role || "")) throw new ApiError(403, "RECYCLE_PERMISSION_DENIED", "Only the asset owner or a workspace administrator can restore this asset.");
      const result = await client.query(`update assets set deleted_at=null,deleted_by=null,purge_after=null,updated_at=now() where id=$1 returning id,workspace_id,original_name,mime_type,storage_category,size_bytes,status`, [assetId]);
      await client.query(`update jobs set status='cancelled',cancel_requested_at=now(),updated_at=now() where idempotency_key=$1 and status in ('queued','retry')`, [`asset-delete:${assetId}`]);
      return result.rows[0];
    });
    return { asset: restored };
  });

  app.delete("/v1/recycle/assets/:assetId/permanent", async (request, reply) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    const input = z.object({ confirmationName: z.string().min(1).max(500) }).strict().parse(request.body);
    await transaction(async (client) => {
      const asset = await client.query<{ workspace_id: string; owner_id: string; original_name: string }>(`select workspace_id,owner_id,original_name from assets where id=$1 and deleted_at is not null for update`, [assetId]);
      if (!asset.rows[0]) throw new ApiError(404, "RECYCLED_ASSET_NOT_FOUND", "Recycled asset not found.");
      const member = await client.query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [asset.rows[0].workspace_id, request.auth.userId]);
      if (asset.rows[0].owner_id !== request.auth.userId && !["owner", "admin"].includes(member.rows[0]?.role || "")) throw new ApiError(403, "RECYCLE_PERMISSION_DENIED", "Only the asset owner or a workspace administrator can permanently delete this asset.");
      if (input.confirmationName !== asset.rows[0].original_name) throw new ApiError(409, "PERMANENT_DELETE_CONFIRMATION_MISMATCH", "Type the exact file name to confirm permanent deletion.");
      const references = await client.query(`select 1 from asset_references where asset_id=$1 limit 1`, [assetId]);
      if (references.rowCount) throw new ApiError(409, "ASSET_IN_USE", "This file is still referenced and cannot be permanently deleted.");
      await client.query(`update assets set purge_after=now(),updated_at=now() where id=$1`, [assetId]);
      await client.query(
        `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('asset.delete','asset',$1::jsonb,'queued',now(),$2)
         on conflict(idempotency_key) where idempotency_key is not null do update set status='queued',run_after=now(),cancel_requested_at=null,payload=excluded.payload,updated_at=now()`,
        [JSON.stringify({ assetId, permanent: true }), `asset-delete:${assetId}`],
      );
    });
    return reply.status(202).send({ queued: true, irreversible: true });
  });

  app.delete("/v1/projects/:projectId/branches/:branchId", async (request) => {
    const params = z.object({ projectId: z.string().uuid(), branchId: z.string().uuid() }).parse(request.params);
    await requireProjectRole(params.projectId, request.auth.userId, "admin");
    const result = await transaction(async (client) => {
      const branch = await client.query<{ id: string; project_id: string; source_snapshot_id: string; workspace_id: string }>(
        `select b.id,b.project_id,b.source_snapshot_id,p.workspace_id from project_branches b join projects p on p.id=b.source_project_id where b.id=$1 and b.source_project_id=$2 and b.deleted_at is null for update`, [params.branchId, params.projectId],
      );
      if (!branch.rows[0]) throw new ApiError(404, "BRANCH_NOT_FOUND", "Branch not found.");
      const days = await recycleRetentionDays(branch.rows[0].workspace_id, client);
      await client.query(`update project_branches set deleted_at=now(),deleted_by=$2,purge_after=now()+($3::text||' days')::interval,updated_at=now() where id=$1`, [params.branchId, request.auth.userId, days]);
      await client.query(`update projects set deleted_at=coalesce(deleted_at,now()),deleted_by=coalesce(deleted_by,$2),purge_after=coalesce(purge_after,now()+($3::text||' days')::interval),updated_at=now() where id=$1`, [branch.rows[0].project_id, request.auth.userId, days]);
      await client.query(`update project_snapshots s set retention_exempt=exists(select 1 from project_branches b where b.source_snapshot_id=s.id and b.status='active' and b.deleted_at is null) where s.id=$1`, [branch.rows[0].source_snapshot_id]);
      return days;
    });
    return { deleted: true, retentionDays: result };
  });
}
