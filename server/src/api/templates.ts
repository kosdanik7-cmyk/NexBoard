import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireAdminRole, requireProjectRole } from "../middleware/permissions.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { workspacePlan } from "../storage/entitlements.js";

const templateParams = z.object({ templateId: z.string().uuid() });
const visibility = z.enum(["personal", "workspace", "team", "community"]);
const variableSchema = z.object({ key: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,79}$/), label: z.string().min(1).max(160), type: z.enum(["text", "number", "date", "select", "boolean"]), required: z.boolean().default(false), default: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(), options: z.array(z.string().max(500)).max(100).optional() }).strict();

function substitute(value: unknown, variables: Record<string, string | number | boolean | null>): any {
  if (typeof value === "string") return value.replace(/\{\{([A-Za-z][A-Za-z0-9_]*)\}\}/g, (match, key) => variables[key] == null ? match : String(variables[key]));
  if (Array.isArray(value)) return value.map((child) => substitute(child, variables));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, substitute(child, variables)]));
  return value;
}

function templateDto(row: any) {
  const objects = Array.isArray(row.manifest?.objects) ? row.manifest.objects : [];
  const previewObjects = objects.slice(0, 80).map((object: any) => ({
    type: String(object.type || "object"), x: Number(object.x || 0), y: Number(object.y || 0),
    w: Number(object.w || object.width || 100), h: Number(object.h || object.height || 80),
    color: typeof object.color === "string" ? object.color.slice(0, 40) : undefined,
  }));
  return { id: row.id, workspaceId: row.workspace_id, sourceProjectId: row.source_project_id, visibility: row.visibility, name: row.name, description: row.description, category: row.category, tags: row.tags || [], variables: row.variables || [], author: row.author_id ? { id: row.author_id, name: row.author_name || "NexBoard creator" } : null, version: Number(row.version), moderationStatus: row.moderation_status, installCount: Number(row.install_count), rating: Number(row.rating_count) ? Number(row.rating_sum) / Number(row.rating_count) : null, ratingCount: Number(row.rating_count), objectCount: objects.length, previewObjects, updatedAt: row.updated_at };
}

async function readableTemplate(templateId: string, userId: string) {
  const result = await query<any>(`select t.*,p.full_name author_name from templates_v2 t join profiles p on p.id=t.author_id where t.id=$1 and t.deleted_at is null and (t.author_id=$2 or (t.visibility='community' and t.moderation_status='approved') or (t.workspace_id is not null and exists(select 1 from workspace_members wm where wm.workspace_id=t.workspace_id and wm.user_id=$2 and wm.status='active')))`, [templateId, userId]);
  if (!result.rows[0]) throw new ApiError(404, "TEMPLATE_NOT_FOUND", "Template not found or unavailable.");
  return result.rows[0];
}

async function captureTemplateManifest(projectId: string, objectIds: string[] = [], reusableSections: unknown[] = []) {
  const project = await query<any>(`select workspace_id,name,description,board_theme,settings from projects where id=$1 and deleted_at is null`, [projectId]);
  if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "The template source project is unavailable.");
  const objects = await query<any>(`select jsonb_build_object('id',id,'type',type,'x',x,'y',y,'w',width,'h',height,'rotation',rotation,'zIndex',z_index,'parentId',parent_id,'locked',locked,'hidden',hidden)||data object from canvas_objects where project_id=$1 and deleted_at is null and (cardinality($2::text[])=0 or id=any($2::text[])) order by z_index,id`, [projectId, objectIds]);
  const selectedIds = objects.rows.map((row) => String(row.object.id));
  const records = await query(`select title,description,status,priority,start_at,due_at,tags,checklist,estimate_minutes,custom_fields,linked_object_id,sort_key from structured_records where project_id=$1 and deleted_at is null and (cardinality($2::text[])=0 or linked_object_id=any($2::text[]))`, [projectId, selectedIds]);
  return { project: project.rows[0], manifest: { schemaVersion: 2, source: { projectName: project.rows[0].name }, project: { description: project.rows[0].description, boardTheme: project.rows[0].board_theme, settings: project.rows[0].settings }, objects: objects.rows.map((row) => row.object), records: records.rows, reusableSections, components: [] } };
}

function assertTemplateCreationAllowance(allowance: string, requestedVisibility: string) {
  const allowed = allowance === "enterprise" || allowance === "workspace" ? ["personal","workspace","team","community"] : allowance === "private" ? ["personal","community"] : [];
  if (!allowed.includes(requestedVisibility)) throw new ApiError(403, "TEMPLATE_UPGRADE_REQUIRED", "Creating reusable templates requires Pro. Workspace and team templates require Ultra or Enterprise.", { templateAllowance: allowance });
}

export async function templateRoutes(app: FastifyInstance) {
  app.get("/v1/public/templates", async (request) => {
    const input = z.object({ category: z.string().max(80).optional(), q: z.string().max(200).optional(), limit: z.coerce.number().int().min(1).max(100).default(30), offset: z.coerce.number().int().min(0).max(10_000).default(0) }).parse(request.query || {});
    const [rows, count] = await Promise.all([
      query<any>(`select t.*,p.full_name author_name from templates_v2 t join profiles p on p.id=t.author_id where t.visibility='community' and t.moderation_status='approved' and t.deleted_at is null and ($1::text is null or t.category=$1) and ($2::text is null or t.name ilike '%'||$2||'%' or t.description ilike '%'||$2||'%') order by t.install_count desc,t.rating_count desc,t.updated_at desc limit $3 offset $4`, [input.category || null, input.q || null, input.limit, input.offset]),
      query<{ count: number }>(`select count(*)::int count from templates_v2 where visibility='community' and moderation_status='approved' and deleted_at is null`),
    ]);
    return { templates: rows.rows.map(templateDto), total: Number(count.rows[0]?.count || 0) };
  });

  app.get("/v1/templates", { preHandler: authenticate }, async (request) => {
    const input = z.object({ workspaceId: z.string().uuid().optional() }).parse(request.query || {});
    if (input.workspaceId) { const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, request.auth.userId]); if (!member.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required."); }
    const result = await query<any>(`select t.*,p.full_name author_name from templates_v2 t join profiles p on p.id=t.author_id where t.deleted_at is null and (t.author_id=$1 or (t.visibility='community' and t.moderation_status='approved') or ($2::uuid is not null and t.workspace_id=$2)) order by t.updated_at desc`, [request.auth.userId, input.workspaceId || null]);
    return { templates: result.rows.map(templateDto) };
  });

  app.post("/v1/projects/:projectId/templates", { preHandler: authenticate }, async (request, reply) => {
    const projectId = z.string().uuid().parse((request.params as any).projectId); await requireProjectRole(projectId, request.auth.userId, "editor");
    const input = z.object({ name: z.string().trim().min(1).max(160), description: z.string().max(10_000).default(""), visibility: visibility.default("personal"), category: z.string().trim().min(1).max(80).default("general"), tags: z.array(z.string().trim().min(1).max(80)).max(50).default([]), variables: z.array(variableSchema).max(100).default([]), objectIds: z.array(z.string().min(1).max(200)).max(5_000).default([]), reusableSections: z.array(z.object({ name: z.string().max(160), objectIds: z.array(z.string().max(200)).max(2_000) }).strict()).max(100).default([]) }).strict().parse(request.body);
    const { project: sourceProject, manifest } = await captureTemplateManifest(projectId, input.objectIds, input.reusableSections);
    const plan = await workspacePlan(sourceProject.workspace_id); const allowance = String(plan.entitlements.template_allowance || "community"); assertTemplateCreationAllowance(allowance, input.visibility);
    if (["workspace", "team", "community"].includes(input.visibility)) { const admin = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin')`, [sourceProject.workspace_id, request.auth.userId]); if (!admin.rowCount && input.visibility !== "community") throw new ApiError(403, "TEMPLATE_VISIBILITY_DENIED", "Workspace templates require workspace administrator access."); }
    const moderationStatus = input.visibility === "community" ? "pending" : "approved";
    const result = await query<any>(`insert into templates_v2(workspace_id,source_project_id,visibility,name,description,category,tags,variables,manifest,author_id,moderation_status) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11) returning *`, [input.visibility === "personal" ? null : sourceProject.workspace_id, projectId, input.visibility, input.name, input.description, input.category, input.tags, JSON.stringify(input.variables), JSON.stringify(manifest), request.auth.userId, moderationStatus]);
    return reply.status(201).send({ template: templateDto({ ...result.rows[0], author_name: request.auth.email }) });
  });

  app.post("/v1/templates/:templateId/install", { preHandler: authenticate }, async (request, reply) => {
    const { templateId } = templateParams.parse(request.params); const template = await readableTemplate(templateId, request.auth.userId);
    const input = z.object({ workspaceId: z.string().uuid(), name: z.string().trim().min(1).max(160).optional(), variables: z.record(z.union([z.string().max(10_000), z.number().finite(), z.boolean(), z.null()])).default({}) }).strict().parse(request.body);
    const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin','editor')`, [input.workspaceId, request.auth.userId]); if (!member.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Editor workspace access is required.");
    for (const variable of template.variables || []) if (variable.required && input.variables[variable.key] == null && variable.default == null) throw new ApiError(400, "TEMPLATE_VARIABLE_REQUIRED", `${variable.label} is required.`);
    const values = Object.fromEntries((template.variables || []).map((variable: any) => [variable.key, input.variables[variable.key] ?? variable.default ?? null])); const manifest = substitute(template.manifest, values);
    const projectId = randomUUID(); const objectIds = new Map<string, string>(); for (const object of manifest.objects || []) objectIds.set(String(object.id), `tpl_${randomUUID()}`);
    await transaction(async (client) => {
      await client.query(`insert into projects(id,workspace_id,owner_id,name,description,board_theme,settings) values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)`, [projectId, input.workspaceId, request.auth.userId, input.name || template.name, manifest.project?.description || template.description, JSON.stringify(manifest.project?.boardTheme || {}), JSON.stringify({ ...(manifest.project?.settings || {}), templateInstall: { templateId, version: Number(template.version), installedAt: new Date().toISOString() } })]);
      for (const object of manifest.objects || []) { const remapped = substitute(object, values); const core = new Set(["id","type","x","y","w","h","width","height","rotation","zIndex","parentId","locked","hidden"]); const data = Object.fromEntries(Object.entries(remapped).filter(([key]) => !core.has(key))); if (["code","codepreview"].includes(String(remapped.type))) Object.assign(data, { interactive: false, executionDisabled: true, templateInstalled: true }); await client.query(`insert into canvas_objects(id,project_id,type,x,y,width,height,rotation,z_index,parent_id,locked,hidden,data,created_by,updated_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$14)`, [objectIds.get(String(remapped.id)), projectId, remapped.type, Number(remapped.x || 0), Number(remapped.y || 0), Number(remapped.w || remapped.width || 100), Number(remapped.h || remapped.height || 100), Number(remapped.rotation || 0), Number(remapped.zIndex || 0), remapped.parentId ? objectIds.get(String(remapped.parentId)) || null : null, Boolean(remapped.locked), Boolean(remapped.hidden), JSON.stringify(data), request.auth.userId]); }
      for (const record of manifest.records || []) await client.query(`insert into structured_records(project_id,title,description,status,priority,start_at,due_at,tags,checklist,estimate_minutes,custom_fields,linked_object_id,sort_key,created_by,updated_by) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11::jsonb,$12,$13,$14,$14)`, [projectId, record.title, record.description || "", record.status || "backlog", record.priority || "none", record.start_at || null, record.due_at || null, JSON.stringify(record.tags || []), JSON.stringify(record.checklist || []), record.estimate_minutes || null, JSON.stringify(record.custom_fields || {}), record.linked_object_id ? objectIds.get(String(record.linked_object_id)) || null : null, Number(record.sort_key || 0), request.auth.userId]);
      await client.query(`update templates_v2 set install_count=install_count+1 where id=$1`, [templateId]);
    });
    return reply.status(201).send({ projectId });
  });

  app.get("/v1/templates/:templateId/versions", { preHandler: authenticate }, async (request) => {
    const { templateId } = templateParams.parse(request.params); const template = await readableTemplate(templateId, request.auth.userId); const versions = await query(`select version,change_summary,created_by,created_at from template_versions where template_id=$1 order by version desc limit 100`, [templateId]); return { currentVersion: Number(template.version), versions: [{ version: Number(template.version), change_summary: "Current version", created_by: template.author_id, created_at: template.updated_at }, ...versions.rows] };
  });

  app.post("/v1/templates/:templateId/version", { preHandler: authenticate }, async (request) => {
    const { templateId } = templateParams.parse(request.params); const current = await query<any>(`select * from templates_v2 where id=$1 and author_id=$2 and deleted_at is null`, [templateId, request.auth.userId]); if (!current.rows[0]) throw new ApiError(404, "TEMPLATE_NOT_FOUND", "Only the template author can publish a new version.");
    const input = z.object({ sourceProjectId: z.string().uuid().optional(), objectIds: z.array(z.string().max(200)).max(5_000).default([]), changeSummary: z.string().trim().min(1).max(2_000) }).strict().parse(request.body); const projectId = input.sourceProjectId || current.rows[0].source_project_id; if (!projectId) throw new ApiError(409, "TEMPLATE_SOURCE_REQUIRED", "Choose a source project for this template version."); await requireProjectRole(projectId, request.auth.userId, "editor");
    const captured = await captureTemplateManifest(projectId, input.objectIds, current.rows[0].manifest?.reusableSections || []);
    const updated = await transaction(async (client) => { await client.query(`insert into template_versions(template_id,version,manifest,variables,change_summary,created_by) values($1,$2,$3::jsonb,$4::jsonb,$5,$6) on conflict do nothing`, [templateId,current.rows[0].version,JSON.stringify(current.rows[0].manifest),JSON.stringify(current.rows[0].variables || []),input.changeSummary,request.auth.userId]); const result = await client.query(`update templates_v2 set source_project_id=$2,manifest=$3::jsonb,version=version+1,moderation_status=case when visibility='community' then 'pending' else moderation_status end,updated_at=now() where id=$1 and version=$4 returning *`, [templateId,projectId,JSON.stringify(captured.manifest),current.rows[0].version]); if (!result.rowCount) throw new ApiError(409,"TEMPLATE_VERSION_CONFLICT","The template changed before this version was published."); return result.rows[0]; });
    return { template: templateDto({ ...updated, author_name: request.auth.email }) };
  });

  app.post("/v1/templates/:templateId/duplicate", { preHandler: authenticate }, async (request, reply) => {
    const { templateId } = templateParams.parse(request.params); const source = await readableTemplate(templateId, request.auth.userId); const input = z.object({ workspaceId: z.string().uuid(), name: z.string().trim().min(1).max(160).optional(), visibility: z.enum(["personal","workspace","team"]).default("personal") }).strict().parse(request.body); const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin','editor')`, [input.workspaceId,request.auth.userId]); if (!member.rowCount) throw new ApiError(403,"WORKSPACE_PERMISSION_DENIED","Editor workspace access is required."); const plan = await workspacePlan(input.workspaceId); assertTemplateCreationAllowance(String(plan.entitlements.template_allowance || "community"),input.visibility);
    const result = await query<any>(`insert into templates_v2(workspace_id,source_project_id,visibility,name,description,category,tags,variables,manifest,author_id,moderation_status) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,'approved') returning *`, [input.visibility === "personal" ? null : input.workspaceId,source.source_project_id,input.visibility,input.name || `${source.name} copy`,source.description,source.category,source.tags,JSON.stringify(source.variables || []),JSON.stringify(source.manifest),request.auth.userId]); return reply.status(201).send({ template: templateDto({ ...result.rows[0], author_name: request.auth.email }) });
  });

  app.post("/v1/templates/:templateId/rating", { preHandler: authenticate }, async (request) => {
    const { templateId } = templateParams.parse(request.params); await readableTemplate(templateId, request.auth.userId); const input = z.object({ rating: z.number().int().min(1).max(5), review: z.string().max(5_000).default("") }).strict().parse(request.body);
    await transaction(async (client) => { await client.query(`insert into template_ratings(template_id,user_id,rating,review) values($1,$2,$3,$4) on conflict(template_id,user_id) do update set rating=excluded.rating,review=excluded.review,updated_at=now()`, [templateId, request.auth.userId, input.rating, input.review]); await client.query(`select refresh_template_rating($1)`, [templateId]); }); return { rated: true };
  });

  app.delete("/v1/templates/:templateId", { preHandler: authenticate }, async (request, reply) => {
    const { templateId } = templateParams.parse(request.params);
    const result = await query(`update templates_v2 set deleted_at=now(),updated_at=now() where id=$1 and author_id=$2 and deleted_at is null returning id`, [templateId, request.auth.userId]);
    if (!result.rowCount) throw new ApiError(404, "TEMPLATE_NOT_FOUND", "Only the template author can remove this template.");
    return reply.status(204).send();
  });

  app.post("/v1/admin/templates/:templateId/moderate", { preHandler: authenticate }, async (request) => {
    await requireAdminRole(request.auth.userId, ["owner", "administrator", "support"]); const { templateId } = templateParams.parse(request.params); const input = z.object({ status: z.enum(["approved", "rejected"]), reason: z.string().max(5_000).default("") }).strict().parse(request.body);
    const result = await query(`update templates_v2 set moderation_status=$2,manifest=jsonb_set(manifest,'{moderation}',jsonb_build_object('reason',$3,'moderatedBy',$4,'moderatedAt',now()),true),updated_at=now() where id=$1 and visibility='community' and deleted_at is null returning id`, [templateId, input.status, input.reason, request.auth.userId]); if (!result.rowCount) throw new ApiError(404, "TEMPLATE_NOT_FOUND", "Community template not found."); return { moderated: true };
  });
}
