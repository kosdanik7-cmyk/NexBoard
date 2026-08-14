import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { projectRole, requireProjectRole } from "../middleware/permissions.js";
import { query } from "../database/pool.js";
import { createAccessUrl } from "../storage/r2.js";
import { ApiError } from "../utilities/errors.js";

const roleRank: Record<string, number> = { viewer: 1, commenter: 2, editor: 3, admin: 4, owner: 5 };
const positionSchema = z.discriminatedUnion("anchorKind", [
  z.object({ anchorKind: z.literal("canvas"), worldX: z.number().finite().default(0), worldY: z.number().finite().default(0) }).strict(),
  z.object({ anchorKind: z.literal("object"), localX: z.number().min(-2).max(3).default(1), localY: z.number().min(-2).max(3).default(0), lastWorldX: z.number().finite(), lastWorldY: z.number().finite() }).strict(),
]);

async function commentRows(projectId: string, viewerId: string) {
  const result = await query<{
    id: string; project_id: string; object_id: string | null; parent_id: string | null; body: string;
    position: Record<string, unknown>; resolved: boolean; created_at: string; updated_at: string;
    author_id: string; author_name: string; author_email: string; profile_colour: string; avatar_object_key: string | null;
  }>(
    `select c.id,c.project_id,c.object_id,c.parent_id,c.body,c.position,c.resolved,c.created_at,c.updated_at,
            c.author_id,p.full_name author_name,p.email author_email,p.profile_colour,a.object_key avatar_object_key
       from project_comments c join profiles p on p.id=c.author_id
       left join assets a on a.id=p.avatar_asset_id and a.deleted_at is null and a.status='ready'
      where c.project_id=$1 and c.deleted_at is null and (c.visibility_user_id is null or c.visibility_user_id=$2) order by c.created_at asc`,
    [projectId, viewerId],
  );
  return Promise.all(result.rows.map(async ({ avatar_object_key, ...row }) => ({
    ...row,
    author_name: row.author_name || row.author_email,
    avatar_url: avatar_object_key ? await createAccessUrl(avatar_object_key).catch(() => "") : "",
  })));
}

export async function commentRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/projects/:projectId/comments", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    return { comments: await commentRows(projectId, request.auth.userId) };
  });

  app.post("/v1/projects/:projectId/comments", { config: { rateLimit: { max: 40, timeWindow: "1 minute" } } }, async (request, reply) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "commenter");
    const input = z.object({
      body: z.string().trim().min(1).max(10_000), objectId: z.string().min(1).max(200).nullable().optional(),
      parentId: z.string().uuid().nullable().optional(), position: positionSchema.optional(),
    }).strict().parse(request.body);

    let objectId = input.objectId || null;
    let position = input.position;
    if (input.parentId) {
      const parent = await query<{ object_id: string | null; position: Record<string, unknown> }>(`select object_id,position from project_comments where id=$1 and project_id=$2 and parent_id is null and deleted_at is null`, [input.parentId, projectId]);
      if (!parent.rows[0]) throw new ApiError(404, "COMMENT_THREAD_NOT_FOUND", "The comment thread no longer exists.");
      objectId = parent.rows[0].object_id;
      position = parent.rows[0].position as z.infer<typeof positionSchema>;
    }
    if (!position) position = objectId
      ? { anchorKind: "object", localX: 1, localY: 0, lastWorldX: 0, lastWorldY: 0 }
      : { anchorKind: "canvas", worldX: 0, worldY: 0 };
    if ((objectId && position.anchorKind !== "object") || (!objectId && position.anchorKind !== "canvas")) throw new ApiError(400, "COMMENT_ANCHOR_INVALID", "The comment anchor does not match its target.");

    let visibilityUserId: string | null = null;
    if (objectId) {
      const target = await query<{ private_to_user_id: string | null }>(`select private_to_user_id from canvas_objects where project_id=$1 and id=$2 and deleted_at is null and (private_to_user_id is null or private_to_user_id=$3)`, [projectId, objectId, request.auth.userId]);
      if (!target.rows[0]) throw new ApiError(404, "COMMENT_TARGET_NOT_FOUND", "The comment target is unavailable.");
      visibilityUserId = target.rows[0].private_to_user_id;
    }
    const created = await query(`insert into project_comments(project_id,object_id,parent_id,author_id,body,position,visibility_user_id) values($1,$2,$3,$4,$5,$6::jsonb,$7) returning id`, [projectId, objectId, input.parentId || null, request.auth.userId, input.body, JSON.stringify(position), visibilityUserId]);
    const createdId = String(created.rows[0]?.id || "");
    const comments = await commentRows(projectId, request.auth.userId);
    return reply.status(201).send({ comment: comments.find((comment) => comment.id === createdId) });
  });

  app.patch("/v1/projects/:projectId/comments/:commentId", async (request) => {
    const params = z.object({ projectId: z.string().uuid(), commentId: z.string().uuid() }).parse(request.params);
    await requireProjectRole(params.projectId, request.auth.userId, "commenter");
    const input = z.object({ body: z.string().trim().min(1).max(10_000).optional(), resolved: z.boolean().optional(), position: positionSchema.optional() }).strict().parse(request.body);
    const existing = await query<{ author_id: string; object_id: string | null }>(`select author_id,object_id from project_comments where id=$1 and project_id=$2 and deleted_at is null and (visibility_user_id is null or visibility_user_id=$3)`, [params.commentId, params.projectId, request.auth.userId]);
    if (!existing.rows[0]) throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found.");
    const role = await projectRole(params.projectId, request.auth.userId);
    if (existing.rows[0].author_id !== request.auth.userId && (roleRank[role || ""] || 0) < (roleRank.editor || 3)) throw new ApiError(403, "COMMENT_UPDATE_DENIED", "Only the author or an editor can update this comment.");
    if (input.position && Boolean(existing.rows[0].object_id) !== (input.position.anchorKind === "object")) throw new ApiError(400, "COMMENT_ANCHOR_INVALID", "The comment anchor does not match its target.");
    await query(`update project_comments set body=coalesce($3,body),resolved=coalesce($4,resolved),position=coalesce($5::jsonb,position),updated_at=now() where id=$1 and project_id=$2`, [params.commentId, params.projectId, input.body ?? null, input.resolved ?? null, input.position ? JSON.stringify(input.position) : null]);
    return { updated: true };
  });

  app.delete("/v1/projects/:projectId/comments/:commentId", async (request) => {
    const params = z.object({ projectId: z.string().uuid(), commentId: z.string().uuid() }).parse(request.params);
    await requireProjectRole(params.projectId, request.auth.userId, "commenter");
    const existing = await query<{ author_id: string }>(`select author_id from project_comments where id=$1 and project_id=$2 and deleted_at is null and (visibility_user_id is null or visibility_user_id=$3)`, [params.commentId, params.projectId, request.auth.userId]);
    if (!existing.rows[0]) return { deleted: true };
    const role = await projectRole(params.projectId, request.auth.userId);
    if (existing.rows[0].author_id !== request.auth.userId && (roleRank[role || ""] || 0) < (roleRank.editor || 3)) throw new ApiError(403, "COMMENT_DELETE_DENIED", "Only the author or an editor can delete this comment.");
    await query(`update project_comments set deleted_at=now(),updated_at=now() where (id=$1 or parent_id=$1) and project_id=$2`, [params.commentId, params.projectId]);
    return { deleted: true };
  });
}
