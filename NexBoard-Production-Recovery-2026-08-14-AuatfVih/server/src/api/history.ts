import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";
import { compareSnapshots, insertSnapshotObjects, parseSnapshot, validateSnapshotAssets } from "../history/snapshots.js";

const projectParam = z.object({ projectId: z.string().uuid() });
const snapshotParams = z.object({ projectId: z.string().uuid(), snapshotId: z.string().uuid() });

async function loadSnapshot(projectId: string, snapshotId: string) {
  const result = await query<{ id: string; project_id: string; revision: number; compressed_snapshot: unknown; name: string | null; description: string | null; created_at: string }>(
    `select id,project_id,revision,compressed_snapshot,name,description,created_at from project_snapshots where id=$1 and project_id=$2`,
    [snapshotId, projectId],
  );
  if (!result.rows[0]) throw new ApiError(404, "SNAPSHOT_NOT_FOUND", "Snapshot not found.");
  return result.rows[0];
}

export async function historyRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/projects/:projectId/snapshots", async (request) => {
    const { projectId } = projectParam.parse(request.params);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const input = z.object({ cursor: z.string().datetime().optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }).parse(request.query);
    const snapshots = await query(
      `select s.id,s.revision,s.reason,s.name,s.description,s.object_count,s.retention_exempt,s.validation_warnings,s.created_at,
        jsonb_build_object('id',p.id,'name',p.full_name,'avatarAssetId',p.avatar_asset_id) creator,
        exists(select 1 from project_branches b where b.source_snapshot_id=s.id and b.status='active' and b.deleted_at is null) protected_by_branch
       from project_snapshots s left join profiles p on p.id=s.created_by
       where s.project_id=$1 and ($2::timestamptz is null or s.created_at<$2) order by s.created_at desc limit $3`,
      [projectId, input.cursor || null, input.limit + 1],
    );
    const hasMore = snapshots.rows.length > input.limit;
    const page = snapshots.rows.slice(0, input.limit);
    return { snapshots: page, hasMore, nextCursor: hasMore ? page.at(-1)?.created_at : null };
  });

  app.get("/v1/projects/:projectId/snapshots/:snapshotId", async (request) => {
    const { projectId, snapshotId } = snapshotParams.parse(request.params);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const snapshot = await loadSnapshot(projectId, snapshotId);
    return { snapshot: { ...snapshot, objects: parseSnapshot(snapshot.compressed_snapshot), compressed_snapshot: undefined } };
  });

  app.post("/v1/projects/:projectId/snapshots/:snapshotId/restore", async (request, reply) => {
    const { projectId, snapshotId } = snapshotParams.parse(request.params);
    await requireProjectRole(projectId, request.auth.userId, "editor");
    const input = z.object({ mode: z.enum(["branch", "copy"]).default("branch"), name: z.string().trim().min(1).max(160).optional() }).strict().parse(request.body || {});
    const created = await transaction(async (client) => {
      const source = await client.query<{ workspace_id: string; name: string; description: string; visibility: string }>(
        `select workspace_id,name,description,visibility from projects where id=$1 and deleted_at is null for update`, [projectId],
      );
      if (!source.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      const snapshotResult = await client.query<{ id: string; revision: number; compressed_snapshot: unknown; name: string | null }>(
        `select id,revision,compressed_snapshot,name from project_snapshots where id=$1 and project_id=$2 for update`, [snapshotId, projectId],
      );
      const snapshot = snapshotResult.rows[0];
      if (!snapshot) throw new ApiError(404, "SNAPSHOT_NOT_FOUND", "Snapshot not found.");
      const objects = parseSnapshot(snapshot.compressed_snapshot);
      const validated = await validateSnapshotAssets(client, source.rows[0].workspace_id, objects);
      const targetId = randomUUID();
      const suffix = input.mode === "branch" ? "branch" : "copy";
      const name = input.name || `${source.rows[0].name} — ${snapshot.name || `revision ${snapshot.revision}`} ${suffix}`;
      await client.query(
        `insert into projects(id,workspace_id,owner_id,name,description,visibility,settings,revision)
         values($1,$2,$3,$4,$5,'private',$6::jsonb,0)`,
        [targetId, source.rows[0].workspace_id, request.auth.userId, name, source.rows[0].description || "", JSON.stringify({ restoredFromProjectId: projectId, restoredFromSnapshotId: snapshotId, restoredFromRevision: Number(snapshot.revision) })],
      );
      if (input.mode === "branch") {
        const branch = await client.query<{ id: string }>(
          `insert into project_branches(project_id,source_project_id,source_snapshot_id,name,created_by) values($1,$2,$3,$4,$5) returning id`,
          [targetId, projectId, snapshotId, name, request.auth.userId],
        );
        await client.query(`update project_snapshots set retention_exempt=true,source_branch_id=coalesce(source_branch_id,$2),validation_warnings=$3::jsonb where id=$1`, [snapshotId, branch.rows[0]!.id, JSON.stringify(validated.warnings)]);
      }
      await insertSnapshotObjects(client, targetId, request.auth.userId, validated.objects, validated.validAssetIds);
      await client.query(`update project_snapshots set validation_warnings=$2::jsonb where id=$1`, [snapshotId, JSON.stringify(validated.warnings)]);
      return { projectId: targetId, mode: input.mode, objectCount: validated.objects.length, warnings: validated.warnings };
    });
    await writeAudit({ actorId: request.auth.userId, action: `snapshot.restore_${created.mode}`, targetType: "snapshot", targetId: snapshotId, requestId: request.id, ip: request.ip, after: created });
    return reply.status(201).send(created);
  });

  app.get("/v1/projects/:projectId/snapshots/compare", async (request) => {
    const { projectId } = projectParam.parse(request.params);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const input = z.object({ left: z.string().uuid(), right: z.string().uuid() }).parse(request.query);
    const snapshots = await query<{ id: string; compressed_snapshot: unknown }>(
      `select id,compressed_snapshot from project_snapshots where project_id=$1 and id=any($2::uuid[])`, [projectId, [input.left, input.right]],
    );
    const byId = new Map(snapshots.rows.map((snapshot) => [snapshot.id, parseSnapshot(snapshot.compressed_snapshot)]));
    if (!byId.has(input.left) || !byId.has(input.right)) throw new ApiError(404, "SNAPSHOT_NOT_FOUND", "One or both snapshots were not found.");
    return { comparison: compareSnapshots(byId.get(input.left)!, byId.get(input.right)!) };
  });

  app.get("/v1/projects/:projectId/branches", async (request) => {
    const { projectId } = projectParam.parse(request.params);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const branches = await query(
      `select b.id,b.project_id,b.source_snapshot_id,b.name,b.status,b.created_at,b.updated_at,p.revision,
        exists(select 1 from project_shares s where s.project_id=b.project_id and s.enabled=true and s.revoked_at is null) has_public_review
       from project_branches b join projects p on p.id=b.project_id where b.source_project_id=$1 and b.deleted_at is null order by b.updated_at desc`, [projectId],
    );
    return { branches: branches.rows };
  });

  app.patch("/v1/projects/:projectId/branches/:branchId", async (request) => {
    const params = z.object({ projectId: z.string().uuid(), branchId: z.string().uuid() }).parse(request.params);
    await requireProjectRole(params.projectId, request.auth.userId, "admin");
    const input = z.object({ name: z.string().trim().min(1).max(160).optional(), status: z.enum(["active", "merged", "archived"]).optional() }).strict().parse(request.body);
    const branch = await query(
      `update project_branches set name=coalesce($3,name),status=coalesce($4,status),merged_at=case when $4='merged' then now() else merged_at end,updated_at=now()
       where id=$1 and source_project_id=$2 and deleted_at is null returning id,project_id,source_snapshot_id,name,status,created_at,updated_at`,
      [params.branchId, params.projectId, input.name || null, input.status || null],
    );
    if (!branch.rows[0]) throw new ApiError(404, "BRANCH_NOT_FOUND", "Branch not found.");
    if (input.status && input.status !== "active") await query(
      `update project_snapshots s set retention_exempt=exists(select 1 from project_branches b where b.source_snapshot_id=s.id and b.status='active' and b.deleted_at is null) where s.id=$1`,
      [branch.rows[0].source_snapshot_id],
    );
    return { branch: branch.rows[0] };
  });
}
