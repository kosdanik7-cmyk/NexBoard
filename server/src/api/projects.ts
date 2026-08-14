import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { query, transaction } from "../database/pool.js";
import { projectCapabilities, requireProjectRole } from "../middleware/permissions.js";
import { commitOperations } from "../sync/operations.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";
import { createAccessUrl } from "../storage/r2.js";
import { recycleRetentionDays } from "../storage/retention.js";
import { workspaceEntitlements } from "../storage/entitlements.js";

const createWorkspaceSchema = z.object({ name: z.string().trim().min(1).max(120) });
const visibilitySchema = z.enum(["workspace", "private"]);
const createProjectSchema = z.object({ workspaceId: z.string().uuid(), name: z.string().trim().min(1).max(160), description: z.string().max(2000).optional(), visibility: visibilitySchema.default("workspace") });

export function frontendObject(row: Record<string, unknown>) {
  return {
    ...(row.data as Record<string, unknown> || {}), id: row.id, type: row.type, x: Number(row.x), y: Number(row.y),
    w: Number(row.width), h: Number(row.height), rotation: Number(row.rotation), zIndex: Number(row.z_index),
    parentId: row.parent_id, locked: row.locked, hidden: row.hidden, hiddenFromOthers: Boolean(row.private_to_user_id), objectVersion: Number(row.object_version),
  };
}

export async function hydratePublicAssetUrls(projectId: string, objects: Record<string, unknown>[]) {
  const assetIds = new Set<string>();
  const collect = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(collect); return; }
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (["asset_id", "assetId"].includes(key) && typeof child === "string" && z.string().uuid().safeParse(child).success) assetIds.add(child);
      else collect(child);
    }
  };
  objects.forEach(collect);
  if (!assetIds.size) return objects;
  const assets = await query<{ id: string; object_key: string }>(
    `select distinct a.id,a.object_key from assets a join asset_references ar on ar.asset_id=a.id and ar.project_id=$2
     where a.id=any($1::uuid[]) and a.deleted_at is null and a.status='ready'`, [[...assetIds], projectId],
  );
  const urls = new Map(await Promise.all(assets.rows.map(async (asset) => [asset.id, await createAccessUrl(asset.object_key)] as const)));
  const visit = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const node = value as Record<string, unknown>;
    const id = String(node.asset_id || node.assetId || "");
    const url = urls.get(id);
    if (url) for (const key of ["file_url", "src", "url", "audio_url", "imageUrl"]) if (key in node) node[key] = url;
    Object.values(node).forEach(visit);
  };
  const hydrated = structuredClone(objects);
  hydrated.forEach(visit);
  return hydrated;
}

export async function projectRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/workspaces", async (request) => {
    const result = await query(
      `select w.*,wm.role,coalesce(s.entitlements,pe.entitlements,'{}'::jsonb) entitlements
       from workspaces w join workspace_members wm on wm.workspace_id=w.id and wm.user_id=$1 and wm.status='active'
       left join subscriptions s on s.workspace_id=w.id and s.status in ('active','trialing','past_due')
       left join plan_entitlements pe on pe.plan_id=w.plan_id where w.deleted_at is null order by w.updated_at desc`, [request.auth.userId],
    );
    return { workspaces: result.rows };
  });

  app.post("/v1/workspaces", async (request, reply) => {
    const input = createWorkspaceSchema.parse(request.body);
    const workspace = await transaction(async (client) => {
      const id = randomUUID();
      const slugBase = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "workspace";
      const result = await client.query(
        `insert into workspaces(id,name,slug,owner_id,plan_id) values($1,$2,$3,$4,'free') returning *`,
        [id, input.name, `${slugBase}-${id.slice(0, 8)}`, request.auth.userId],
      );
      await client.query(`insert into workspace_members(workspace_id,user_id,role,status,joined_at) values($1,$2,'owner','active',now())`, [id, request.auth.userId]);
      await client.query(`update profiles set default_workspace_id=coalesce(default_workspace_id,$2),updated_at=now() where id=$1`, [request.auth.userId, id]);
      return result.rows[0];
    });
    return reply.status(201).send({ workspace });
  });

  app.get("/v1/projects", async (request) => {
    const workspaceId = z.string().uuid().optional().parse((request.query as Record<string, string>).workspaceId);
    const result = await query(
      `select distinct p.*,owner.email owner_email,owner.full_name owner_name,effective_project_role(p.id,$1) role
       from projects p join profiles owner on owner.id=p.owner_id where p.deleted_at is null and effective_project_role(p.id,$1) is not null
       and ($2::uuid is null or p.workspace_id=$2) order by p.updated_at desc`, [request.auth.userId, workspaceId || null],
    );
    return { projects: result.rows.map((project: Record<string, unknown>) => ({
      ...project,
      capabilities: projectCapabilities(String(project.role || "")),
    })) };
  });

  app.post("/v1/projects", async (request, reply) => {
    const input = createProjectSchema.parse(request.body);
    const project = await transaction(async (client) => {
      const member = await client.query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, request.auth.userId]);
      if (!member.rows[0] || !["owner", "admin", "editor"].includes(member.rows[0].role)) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "You cannot create projects in this workspace.");
      const limit = await client.query<{ project_limit: string; current_count: string }>(
        `select coalesce((coalesce(s.entitlements,pe.entitlements)->>'project_limit')::int,0)::text project_limit,
         (select count(*) from projects p where p.workspace_id=w.id and p.deleted_at is null)::text current_count
         from workspaces w left join subscriptions s on s.workspace_id=w.id and s.status in ('active','trialing','past_due')
         left join plan_entitlements pe on pe.plan_id=w.plan_id where w.id=$1 for update of w`, [input.workspaceId],
      );
      const quota = limit.rows[0];
      if (quota && Number(quota.project_limit) > 0 && Number(quota.current_count) >= Number(quota.project_limit)) throw new ApiError(403, "PROJECT_LIMIT_REACHED", "This workspace has reached its project limit.");
      const result = await client.query(
        `insert into projects(workspace_id,owner_id,name,description,visibility) values($1,$2,$3,$4,$5) returning *`,
        [input.workspaceId, request.auth.userId, input.name, input.description || "", input.visibility],
      );
      return result.rows[0];
    });
    return reply.status(201).send({ project });
  });

  app.get("/v1/projects/:projectId", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const role = await requireProjectRole(projectId, request.auth.userId, "viewer");
    const [project, objects, members] = await Promise.all([
      query(`select p.*,w.plan_id,owner.email owner_email,owner.full_name owner_name from projects p join workspaces w on w.id=p.workspace_id join profiles owner on owner.id=p.owner_id where p.id=$1 and p.deleted_at is null`, [projectId]),
      query(`select * from canvas_objects where project_id=$1 and deleted_at is null and (private_to_user_id is null or private_to_user_id=$2) order by z_index,id`, [projectId, request.auth.userId]),
      query(`with candidate as (
        select pm.user_id,pm.role,pm.created_at from project_members pm where pm.project_id=$1 and pm.status='active'
        union all
        select wm.user_id,case when wm.role in ('owner','admin') then 'admin' else w.default_project_role end role,wm.created_at
        from projects pr join workspaces w on w.id=pr.workspace_id join workspace_members wm on wm.workspace_id=pr.workspace_id
        where pr.id=$1 and pr.visibility='workspace' and wm.status='active'
      ), ranked as (
        select distinct on(user_id) user_id,role,created_at from candidate order by user_id,
        case role when 'owner' then 5 when 'admin' then 4 when 'editor' then 3 when 'commenter' then 2 else 1 end desc
      ) select r.user_id,r.role,p.email,p.full_name from ranked r join profiles p on p.id=r.user_id order by r.created_at`, [projectId]),
    ]);
    const projectRecord = project.rows[0];
    if (!projectRecord) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    const collaborators = members.rows.filter((member) => member.user_id !== projectRecord.owner_id).map((member) => member.email);
    const collaboratorRoles = Object.fromEntries(members.rows.map((member) => [member.email, member.role[0].toUpperCase() + member.role.slice(1)]));
    return {
      project: {
        ...projectRecord,
        role,
        capabilities: projectCapabilities(role),
        collaborators,
        collaborator_roles: JSON.stringify(collaboratorRoles),
        members: members.rows,
      },
      objects: objects.rows.map(frontendObject),
      revision: Number(projectRecord.revision),
    };
  });

  app.get("/v1/projects/:projectId/operations", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const since = z.coerce.number().int().nonnegative().default(0).parse((request.query as Record<string, string>).since);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const [project, earliest, operationPage] = await Promise.all([
      query<{ revision: number }>(`select revision from projects where id=$1 and deleted_at is null`, [projectId]),
      query<{ revision: number | null }>(`select min(result_revision)::bigint revision from project_operations where project_id=$1 and status='applied' and (visibility_user_id is null or visibility_user_id=$2)`, [projectId, request.auth.userId]),
      query(`select operation_id,actor_id,client_id,client_sequence,base_revision,result_revision,operation_type,object_id,payload,status,created_at
             from project_operations where project_id=$1 and result_revision>$2 and status='applied' and (visibility_user_id is null or visibility_user_id=$3) order by result_revision limit 5001`, [projectId, since, request.auth.userId]),
    ]);
    const revision = Number(project.rows[0]?.revision || 0);
    const earliestRevision = earliest.rows[0]?.revision == null ? null : Number(earliest.rows[0].revision);
    const historyGap = revision > since && (earliestRevision == null || earliestRevision > since + 1);
    if (historyGap) {
      const snapshot = await query(`select * from canvas_objects where project_id=$1 and deleted_at is null and (private_to_user_id is null or private_to_user_id=$2) order by z_index,id`, [projectId, request.auth.userId]);
      return { projectId, revision, throughRevision: revision, operations: [], hasMore: false, historyGap: true, snapshot: snapshot.rows.map(frontendObject) };
    }
    const hasMore = operationPage.rows.length > 5000;
    const operations = operationPage.rows.slice(0, 5000);
    const throughRevision = operations.length ? Number(operations.at(-1)?.result_revision || revision) : revision;
    return { projectId, revision, throughRevision, operations, hasMore, historyGap: false };
  });

  app.post("/v1/projects/:projectId/operations", { config: { rateLimit: { max: 300, timeWindow: "1 minute" } } }, async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    return commitOperations(projectId, request.auth.userId, request.body);
  });

  app.post("/v1/projects/:projectId/snapshots", async (request, reply) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "editor");
    const input = z.object({ reason: z.enum(["manual_save", "checkpoint", "pre_migration", "pre_restore", "periodic"]), name: z.string().max(160).optional(), description: z.string().max(2000).optional() }).parse(request.body);
    const project = await query<{ revision: number }>(`select revision from projects where id=$1`, [projectId]);
    const snapshot = await query(
      `insert into project_snapshots(project_id,revision,compressed_snapshot,created_by,reason,name,description,object_count)
       select $1,$2,coalesce(jsonb_agg(jsonb_build_object('id',id,'type',type,'x',x,'y',y,'w',width,'h',height,'rotation',rotation,'zIndex',z_index,'parentId',parent_id,'locked',locked,'hidden',hidden) || data)
         filter(where id is not null),'[]'::jsonb),$3,$4,$5,$6,count(id)::int
       from canvas_objects where project_id=$1 and deleted_at is null and private_to_user_id is null returning id,revision,reason,name,description,object_count,created_at`,
      [projectId, project.rows[0]?.revision || 0, request.auth.userId, input.reason, input.name || null, input.description || null],
    );
    return reply.status(201).send({ snapshot: snapshot.rows[0] });
  });

  app.patch("/v1/projects/:projectId", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const input = z.object({
      name: z.string().trim().min(1).max(160).optional(),
      isStarred: z.boolean().optional(),
      boardTheme: z.record(z.unknown()).optional(),
      settings: z.record(z.unknown()).optional(),
      visibility: visibilitySchema.optional(),
    }).strict().parse(request.body);
    await requireProjectRole(projectId, request.auth.userId, input.visibility ? "admin" : "editor");
    if (input.boardTheme && Object.prototype.hasOwnProperty.call(input.boardTheme, "watermark")) {
      const project = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      const entitlements = await workspaceEntitlements(project.rows[0].workspace_id);
      if (entitlements.watermark_branding !== true) throw new ApiError(403, "FEATURE_NOT_AVAILABLE", "Custom watermark branding requires Business or Enterprise.");
    }
    const result = await query(
      `update projects set name=coalesce($2,name),settings=settings||$3::jsonb,board_theme=board_theme||$4::jsonb,
       visibility=coalesce($5,visibility),visibility_updated_at=case when $5::text is null then visibility_updated_at else now() end,updated_at=now()
       where id=$1 and deleted_at is null returning *`,
      [projectId, input.name || null, JSON.stringify({ ...(input.settings || {}), ...(input.isStarred == null ? {} : { isStarred: input.isStarred }) }), JSON.stringify(input.boardTheme || {}), input.visibility || null],
    );
    if (!result.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    if (input.visibility) await writeAudit({ actorId: request.auth.userId, action: "project.visibility_change", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip, after: { visibility: input.visibility } });
    return { project: result.rows[0] };
  });

  app.delete("/v1/projects/:projectId", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "owner");
    const retentionDays = await transaction(async (client) => {
      const project = await client.query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null for update`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      const days = await recycleRetentionDays(project.rows[0].workspace_id, client);
      await client.query(
        `update guest_access_grants set revoked_at=coalesce(revoked_at,now())
         where share_id in (select id from project_shares where project_id=$1) and revoked_at is null`,
        [projectId],
      );
      await client.query(`update project_shares set enabled=false,revoked_at=coalesce(revoked_at,now()),access_version=access_version+1,updated_at=now() where project_id=$1`, [projectId]);
      await client.query(`update meeting_participants set left_at=coalesce(left_at,now()),last_seen_at=now() where meeting_id in (select id from meetings where project_id=$1 and status='active')`, [projectId]);
      await client.query(`update meetings set status='ended',ended_at=coalesce(ended_at,now()),updated_at=now() where project_id=$1 and status='active'`, [projectId]);
      await client.query(`update projects set previous_visibility=visibility,visibility='private',public_share_enabled=false,deleted_at=now(),deleted_by=$2,purge_after=now()+($3::text||' days')::interval,updated_at=now() where id=$1`, [projectId, request.auth.userId, days]);
      return days;
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.delete", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    return { ok: true, retentionDays };
  });

  app.post("/v1/projects/:projectId/transfer", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const input = z.object({ newOwnerId: z.string().uuid() }).strict().parse(request.body);
    await requireProjectRole(projectId, request.auth.userId, "owner");
    const project = await transaction(async (client) => {
      const current = await client.query<{ owner_id: string }>(`select owner_id from projects where id=$1 and deleted_at is null for update`, [projectId]);
      if (!current.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      if (current.rows[0].owner_id === input.newOwnerId) return current.rows[0];
      const eligible = await client.query(
        `select 1 from project_members where project_id=$1 and user_id=$2 and status='active'
         union all select 1 from projects p join workspace_members wm on wm.workspace_id=p.workspace_id
         where p.id=$1 and wm.user_id=$2 and wm.status='active' limit 1`, [projectId, input.newOwnerId],
      );
      if (!eligible.rowCount) throw new ApiError(409, "OWNER_TRANSFER_TARGET_INVALID", "The new owner must already be an active project or workspace member.");
      await client.query(`update projects set owner_id=$2,updated_at=now() where id=$1`, [projectId, input.newOwnerId]);
      return (await client.query(`select * from projects where id=$1`, [projectId])).rows[0];
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.owner_transfer", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip, after: { newOwnerId: input.newOwnerId } });
    return { project };
  });
}
