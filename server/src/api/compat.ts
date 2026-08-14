import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { query } from "../database/pool.js";
import { requireProjectRole, roleAllows } from "../middleware/permissions.js";
import { ApiError } from "../utilities/errors.js";
import { compatPolicy, validateCompatMutation, type CompatAction, type CompatPolicy, type CompatRole } from "../compat/policies.js";

const entityName = (value: string) => {
  compatPolicy(value);
  return value;
};
const output = (row: Record<string, unknown>) => ({ id: row.id, ...(row.data as Record<string, unknown> || {}), created_date: row.created_at, updated_date: row.updated_at });
const projectScopedEntities = new Set(["AIAction", "CanvasVersion", "ChatMessage", "Meeting", "MeetingMessage", "Milestone", "ObjectRelationship", "PdfAnnotation", "PdfDocText", "Presence", "VoiceNote"]);

async function assertScope(userId: string, data: Record<string, unknown>, required: CompatRole) {
  const projectId = String(data.project_id || data.projectId || "");
  if (projectId) { await requireProjectRole(projectId, userId, required); return; }
  const workspaceId = String(data.workspace_id || data.workspaceId || "");
  if (workspaceId) {
    const member = await query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [workspaceId, userId]);
    if (!member.rows[0] || !roleAllows(member.rows[0].role, required)) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", `${required} workspace access is required.`);
  }
}

function requiredRole(policy: CompatPolicy, action: CompatAction) {
  const role = policy[action];
  if (!role) throw new ApiError(410, "ENTITY_MUTATION_RETIRED", "This compatibility record is server-managed.");
  return role;
}

export async function compatRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.post("/v1/compat/entities/:entity/query", async (request) => {
    const entity = entityName((request.params as Record<string, string>).entity || "");
    const policy = compatPolicy(entity);
    const input = z.object({ filter: z.record(z.unknown()).default({}), sort: z.string().max(80).optional(), limit: z.number().int().min(1).max(500).default(100) }).parse(request.body || {});
    await assertScope(request.auth.userId, input.filter, policy.read);
    const clauses = ["entity_name=$1", "deleted_at is null", policy.ownerOnly ? "owner_user_id=$2" : `(owner_user_id=$2 or (project_id is not null and has_project_role(project_id,'viewer',$2)) or (workspace_id is not null and workspace_role(workspace_id,$2) is not null))`];
    const values: unknown[] = [entity, request.auth.userId];
    for (const [key, value] of Object.entries(input.filter)) {
      if (["project_id", "projectId"].includes(key)) { values.push(z.string().uuid().parse(value)); clauses.push(`project_id=$${values.length}`); continue; }
      if (["workspace_id", "workspaceId"].includes(key)) { values.push(z.string().uuid().parse(value)); clauses.push(`workspace_id=$${values.length}`); continue; }
      if (["owner_email", "ownerEmail", "user_email", "userEmail"].includes(key)) {
        if (String(value).toLowerCase() !== request.auth.email.toLowerCase()) throw new ApiError(403, "COMPAT_OWNER_FILTER_DENIED", "Compatibility records can only be filtered to your own account.");
        continue;
      }
      if (key.length > 100) throw new ApiError(400, "COMPAT_FILTER_INVALID", "Compatibility filter keys are limited to 100 characters.");
      values.push(key, String(value)); clauses.push(`data->>$${values.length - 1}=$${values.length}`);
    }
    values.push(input.limit);
    const direction = input.sort?.startsWith("-") ? "desc" : "asc";
    const result = await query(`select * from app_records where ${clauses.join(" and ")} order by updated_at ${direction} limit $${values.length}`, values);
    return { records: result.rows.map(output) };
  });
  app.post("/v1/compat/entities/:entity", async (request, reply) => {
    const entity = entityName((request.params as Record<string, string>).entity || "");
    const policy = compatPolicy(entity);
    const data = { ...z.record(z.unknown()).parse(request.body || {}) };
    for (const serverOwnerField of ["owner_email", "ownerEmail", "user_email", "userEmail"]) delete data[serverOwnerField];
    validateCompatMutation(policy, "create", data);
    const projectId = String(data.project_id || data.projectId || "") || null;
    let workspaceId = String(data.workspace_id || data.workspaceId || "") || null;
    if (projectScopedEntities.has(entity) && !projectId) throw new ApiError(400, "PROJECT_SCOPE_REQUIRED", `${entity} records require an explicit project scope.`);
    await assertScope(request.auth.userId, data, requiredRole(policy, "create"));
    if (projectId) {
      const project = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      if (workspaceId && workspaceId !== project.rows[0].workspace_id) throw new ApiError(400, "COMPAT_SCOPE_MISMATCH", "Project and workspace scope do not match.");
      workspaceId = project.rows[0].workspace_id;
    }
    const serverData = { ...data, ...(projectId ? { project_id: projectId } : {}), ...(workspaceId ? { workspace_id: workspaceId } : {}), owner_email: request.auth.email, user_email: request.auth.email };
    const result = await query(
      `insert into app_records(entity_name,owner_user_id,workspace_id,project_id,data) values($1,$2,$3,$4,$5::jsonb) returning *`,
      [entity, request.auth.userId, workspaceId, projectId, JSON.stringify(serverData)],
    );
    if (!result.rows[0]) throw new ApiError(500, "RECORD_CREATE_FAILED", "The record was not created.");
    return reply.status(201).send({ record: output(result.rows[0]) });
  });
  app.patch("/v1/compat/entities/:entity/:id", async (request) => {
    const entity = entityName((request.params as Record<string, string>).entity || "");
    const policy = compatPolicy(entity);
    const id = z.string().uuid().parse((request.params as Record<string, string>).id);
    const patch = z.record(z.unknown()).parse(request.body || {});
    validateCompatMutation(policy, "update", patch);
    const current = await query<Record<string, unknown>>(`select * from app_records where id=$1 and entity_name=$2 and deleted_at is null`, [id, entity]);
    if (!current.rows[0]) throw new ApiError(404, "RECORD_NOT_FOUND", "Record not found.");
    if (policy.ownerOnly && current.rows[0].owner_user_id !== request.auth.userId) throw new ApiError(403, "RECORD_OWNER_REQUIRED", "Only the record owner can change this item.");
    await assertScope(request.auth.userId, current.rows[0].data as Record<string, unknown>, requiredRole(policy, "update"));
    const result = await query(`update app_records set data=data||$3::jsonb,updated_at=now() where id=$1 and entity_name=$2 returning *`, [id, entity, JSON.stringify(patch)]);
    if (!result.rows[0]) throw new ApiError(404, "RECORD_NOT_FOUND", "Record not found.");
    return { record: output(result.rows[0]) };
  });
  app.delete("/v1/compat/entities/:entity/:id", async (request) => {
    const entity = entityName((request.params as Record<string, string>).entity || "");
    const policy = compatPolicy(entity);
    const id = z.string().uuid().parse((request.params as Record<string, string>).id);
    const current = await query<Record<string, unknown>>(`select * from app_records where id=$1 and entity_name=$2 and deleted_at is null`, [id, entity]);
    if (!current.rows[0]) throw new ApiError(404, "RECORD_NOT_FOUND", "Record not found.");
    if (!policy.delete) throw new ApiError(410, "ENTITY_MUTATION_RETIRED", "This compatibility record is server-managed.");
    if (policy.ownerOnly && current.rows[0].owner_user_id !== request.auth.userId) throw new ApiError(403, "RECORD_OWNER_REQUIRED", "Only the record owner can delete this item.");
    await assertScope(request.auth.userId, current.rows[0].data as Record<string, unknown>, requiredRole(policy, "delete"));
    await query(`update app_records set deleted_at=now(),updated_at=now() where id=$1`, [id]);
    return { ok: true };
  });
}
