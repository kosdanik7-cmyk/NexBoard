import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { createAccessUrl, deleteObject, putObject, readObjectBytes, storageProvider } from "../storage/r2.js";
import { env } from "../config.js";
import { derivePackageKey, parseBoardPackage, type ParsedBoardPackage } from "../packages/boardPackage.js";
import { reconcileStorageUsage, workspaceEntitlements } from "../storage/entitlements.js";
import { storageWouldExceed, uploadLimitForMime } from "../storage/entitlementRules.js";
import { classifyStorageAsset } from "../storage/classification.js";
import { encryptToken } from "../integrations/tokenVault.js";
import { requireConfigured } from "../config.js";

const projectParams = z.object({ projectId: z.string().uuid() });
const packageParams = z.object({ projectId: z.string().uuid(), packageId: z.string().uuid() });
const sourceFields = { packageId: z.string().uuid().optional(), assetId: z.string().uuid().optional(), password: z.string().max(200).default("") };
const sourceSchema = z.object(sourceFields).strict().refine((value) => Boolean(value.packageId) !== Boolean(value.assetId), "Provide exactly one package source.");

async function packageBytes(userId: string, input: z.infer<typeof sourceSchema>) {
  if (input.packageId) {
    const record = await query<any>(`select bp.object_key,bp.status,bp.password_protected,p.id project_id from board_packages bp join projects p on p.id=bp.project_id where bp.id=$1 and bp.expires_at>now()`, [input.packageId]);
    if (!record.rows[0] || record.rows[0].status !== "ready" || !record.rows[0].object_key) throw new ApiError(404, "BOARD_PACKAGE_NOT_READY", "Board Package is unavailable or expired.");
    await requireProjectRole(record.rows[0].project_id, userId, "viewer");
    return readObjectBytes(record.rows[0].object_key, 220 * 1024 * 1024);
  }
  const asset = await query<any>(`select id,object_key,project_id,workspace_id,status,original_name from assets where id=$1 and deleted_at is null`, [input.assetId]);
  if (!asset.rows[0] || asset.rows[0].status !== "ready") throw new ApiError(404, "BOARD_PACKAGE_ASSET_MISSING", "Uploaded Board Package is unavailable.");
  if (asset.rows[0].project_id) await requireProjectRole(asset.rows[0].project_id, userId, "viewer");
  else {
    const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [asset.rows[0].workspace_id, userId]);
    if (!member.rowCount) throw new ApiError(403, "BOARD_PACKAGE_ACCESS_DENIED", "Board Package access is denied.");
  }
  return readObjectBytes(asset.rows[0].object_key, 220 * 1024 * 1024);
}

function packagePreview(parsed: ParsedBoardPackage) {
  const embeddedBytes = parsed.data.assets.reduce((sum, asset) => sum + (asset.contentBase64 ? Buffer.byteLength(asset.contentBase64, "base64") : 0), 0);
  return { schemaVersion: parsed.schemaVersion, sourceProjectId: parsed.manifest.sourceProjectId, exportedAt: parsed.manifest.exportedAt, mode: parsed.manifest.mode, assetMode: parsed.manifest.assetMode, project: parsed.data.project, counts: parsed.manifest.counts, embeddedBytes, warnings: [parsed.data.objects.some((object) => ["code", "codepreview"].includes(String(object.type))) ? "Embedded code will be imported with execution disabled until explicitly enabled by an editor." : null, parsed.manifest.assetMode === "referenced" ? "Referenced assets are not copied into the destination." : null].filter(Boolean) };
}

function remapDeep(value: unknown, objectIds: Map<string, string>, assetIds: Map<string, string>): any {
  if (typeof value === "string") return objectIds.get(value) || assetIds.get(value) || value;
  if (Array.isArray(value)) return value.map((child) => remapDeep(child, objectIds, assetIds));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, remapDeep(child, objectIds, assetIds)]));
  return value;
}

function importedObjectData(object: Record<string, unknown>, objectIds: Map<string, string>, assetIds: Map<string, string>) {
  const remapped = remapDeep(object, objectIds, assetIds) as Record<string, unknown>;
  const core = new Set(["id", "type", "x", "y", "w", "h", "width", "height", "rotation", "zIndex", "parentId", "locked", "hidden", "hiddenFromOthers"]);
  const data = Object.fromEntries(Object.entries(remapped).filter(([key]) => !core.has(key)));
  if (["code", "codepreview"].includes(String(remapped.type))) Object.assign(data, { interactive: false, executionDisabled: true, packageImported: true });
  return { remapped, data };
}

export async function boardPackageRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/projects/:projectId/packages", async (request) => {
    const { projectId } = projectParams.parse(request.params); await requireProjectRole(projectId, request.auth.userId, "viewer");
    const result = await query(`select id,package_mode,asset_mode,object_ids,status,schema_version,manifest_sha256,size_bytes,password_protected,expires_at,error,created_at,updated_at from board_packages where project_id=$1 order by created_at desc limit 100`, [projectId]);
    return { packages: result.rows };
  });

  app.post("/v1/projects/:projectId/packages", async (request, reply) => {
    const { projectId } = projectParams.parse(request.params); await requireProjectRole(projectId, request.auth.userId, "editor");
    const input = z.object({ mode: z.enum(["full", "board", "selection"]).default("board"), assetMode: z.enum(["embedded", "referenced", "none"]).default("referenced"), objectIds: z.array(z.string().min(1).max(200)).max(5_000).default([]), password: z.string().min(8).max(200).optional() }).strict().parse(request.body || {});
    if (input.mode === "selection" && !input.objectIds.length) throw new ApiError(400, "BOARD_PACKAGE_SELECTION_EMPTY", "Select at least one canvas object.");
    if (input.objectIds.length) {
      const found = await query<{ id: string }>(`select id from canvas_objects where project_id=$1 and id=any($2::text[]) and deleted_at is null`, [projectId, input.objectIds]);
      const foundIds = new Set(found.rows.map((row) => row.id));
      const missingObjectIds = [...new Set(input.objectIds)].filter((id) => !foundIds.has(id));
      if (missingObjectIds.length) throw new ApiError(409, "BOARD_PACKAGE_SELECTION_INVALID", "Selected objects must finish syncing before they can be packaged.", { missingObjectIds });
    }
    const created = await query<{ id: string }>(`insert into board_packages(project_id,requested_by,package_mode,asset_mode,object_ids,status,password_protected) values($1,$2,$3,$4,$5,'queued',$6) returning id`, [projectId, request.auth.userId, input.mode, input.assetMode, input.objectIds, Boolean(input.password)]);
    const payload: Record<string, unknown> = { packageId: created.rows[0]!.id };
    if (input.password) {
      const salt = randomBytes(16);
      const packageKey = derivePackageKey(input.password, salt);
      const wrappingKey = requireConfigured("INTEGRATION_TOKEN_ENCRYPTION_KEY", env.INTEGRATION_TOKEN_ENCRYPTION_KEY) as string;
      payload.encryptionSalt = salt.toString("base64");
      payload.wrappedPackageKey = encryptToken(packageKey.toString("base64"), wrappingKey)?.toString("base64");
      packageKey.fill(0);
    }
    await query(`insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('package.build','package',$1::jsonb,'queued',now(),$2)`, [JSON.stringify(payload), `package:${created.rows[0]!.id}`]);
    return reply.status(202).send({ packageId: created.rows[0]!.id, status: "queued" });
  });

  app.get("/v1/projects/:projectId/packages/:packageId/access", async (request) => {
    const { projectId, packageId } = packageParams.parse(request.params); await requireProjectRole(projectId, request.auth.userId, "viewer");
    const record = await query<any>(`select object_key,expires_at,status from board_packages where id=$1 and project_id=$2`, [packageId, projectId]);
    if (!record.rows[0] || record.rows[0].status !== "ready" || new Date(record.rows[0].expires_at).getTime() <= Date.now()) throw new ApiError(404, "BOARD_PACKAGE_NOT_READY", "Board Package is not ready or has expired.");
    return { url: await createAccessUrl(record.rows[0].object_key, "attachment", 15 * 60), expiresIn: 900 };
  });

  app.post("/v1/board-packages/preview", async (request) => {
    const input = sourceSchema.parse(request.body); const bytes = await packageBytes(request.auth.userId, input);
    try { return { preview: packagePreview(await parseBoardPackage(bytes, input.password)) }; } catch (error) { throw new ApiError(400, "BOARD_PACKAGE_INVALID", error instanceof Error ? error.message : "Board Package is invalid."); }
  });

  app.post("/v1/board-packages/import", async (request) => {
    const input = z.object({ ...sourceFields, mode: z.enum(["new", "merge"]), workspaceId: z.string().uuid().optional(), targetProjectId: z.string().uuid().optional(), name: z.string().trim().min(1).max(160).optional() }).strict()
      .refine((value) => Boolean(value.packageId) !== Boolean(value.assetId), "Provide exactly one package source.")
      .refine((value) => value.mode === "new" ? Boolean(value.workspaceId) : Boolean(value.targetProjectId), "Choose an import destination.").parse(request.body);
    const bytes = await packageBytes(request.auth.userId, input); let parsed: ParsedBoardPackage;
    try { parsed = await parseBoardPackage(bytes, input.password); } catch (error) { throw new ApiError(400, "BOARD_PACKAGE_INVALID", error instanceof Error ? error.message : "Board Package is invalid."); }
    let workspaceId = input.workspaceId || ""; let projectId = input.targetProjectId || randomUUID();
    if (input.mode === "new") {
      const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin','editor')`, [workspaceId, request.auth.userId]);
      if (!member.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Editor workspace access is required to import this package.");
    } else {
      await requireProjectRole(projectId, request.auth.userId, "editor"); const target = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null`, [projectId]); workspaceId = target.rows[0]!.workspace_id;
    }
    const embedded = parsed.data.assets.filter((asset) => asset.contentBase64);
    if (embedded.length) {
      const entitlements = await workspaceEntitlements(workspaceId); const usage = await query<{ used: string }>(`select coalesce(sum(size_bytes),0)::text used from assets where workspace_id=$1 and counts_toward_quota and deleted_at is null`, [workspaceId]); const total = embedded.reduce((sum, asset) => sum + asset.sizeBytes, 0);
      if (storageWouldExceed(Number(entitlements.storage_bytes || 0), Number(usage.rows[0]?.used || 0), total)) throw new ApiError(403, "STORAGE_QUOTA_EXCEEDED", "Embedded package assets exceed the destination storage allowance.");
      for (const asset of embedded) if (uploadLimitForMime(entitlements, asset.mimeType) > 0 && asset.sizeBytes > uploadLimitForMime(entitlements, asset.mimeType)) throw new ApiError(413, "FILE_LIMIT_EXCEEDED", `${asset.originalName} exceeds the plan file limit.`);
    }
    const assetIds = new Map<string, string>(); const staged: Array<{ id: string; key: string; asset: ParsedBoardPackage["data"]["assets"][number]; bytes: Buffer }> = [];
    for (const asset of embedded) { const id = randomUUID(); const key = `workspaces/${workspaceId}/imports/${id}`; const assetBytes = Buffer.from(asset.contentBase64!, "base64"); if (assetBytes.byteLength !== asset.sizeBytes) throw new ApiError(400, "BOARD_PACKAGE_ASSET_SIZE_MISMATCH", `${asset.originalName} did not match its manifest size.`); await putObject(key, assetBytes, asset.mimeType); staged.push({ id, key, asset, bytes: assetBytes }); assetIds.set(asset.id, id); }
    try {
      const result = await transaction(async (client) => {
        if (input.mode === "new") await client.query(`insert into projects(id,workspace_id,owner_id,name,description,board_theme,settings,migration_status) values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,'imported')`, [projectId, workspaceId, request.auth.userId, input.name || `${parsed.data.project.name} (imported)`, parsed.data.project.description, JSON.stringify(parsed.data.project.boardTheme), JSON.stringify(parsed.data.project.settings)]);
        for (const item of staged) {
          const classification = classifyStorageAsset({ originalName: item.asset.originalName, mimeType: item.asset.mimeType, signature: item.bytes.subarray(0, 32), metadata: item.asset.metadata });
          await client.query(`insert into assets(id,workspace_id,owner_id,project_id,storage_provider,bucket,object_key,original_name,mime_type,size_bytes,sha256,status,metadata,storage_category,verified_mime_type,classification_source,counts_toward_quota) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ready',$12::jsonb,$13,$14,$15,$16)`, [item.id, workspaceId, request.auth.userId, projectId, storageProvider(), env.R2_BUCKET, item.key, item.asset.originalName, item.asset.mimeType, item.asset.sizeBytes, item.asset.sha256, JSON.stringify({ ...item.asset.metadata, packageSourceProjectId: parsed.manifest.sourceProjectId }), classification.category, classification.verifiedMimeType, `package_import_${classification.reason}`, classification.countsTowardQuota]);
        }
        const existing = input.mode === "merge" ? await client.query<{ id: string }>(`select id from canvas_objects where project_id=$1`, [projectId]) : { rows: [] };
        const used = new Set(existing.rows.map((row) => row.id)); const objectIds = new Map<string, string>();
        for (const object of parsed.data.objects) { const oldId = String(object.id); let nextId = oldId; if (!nextId || used.has(nextId) || objectIds.has(oldId)) nextId = `import_${randomUUID()}_${oldId}`.slice(0, 200); used.add(nextId); objectIds.set(oldId, nextId); }
        for (const object of parsed.data.objects) { if (object.type === "pincomment") continue; const { remapped, data } = importedObjectData(object, objectIds, assetIds); const id = objectIds.get(String(object.id))!; await client.query(`insert into canvas_objects(id,project_id,type,x,y,width,height,rotation,z_index,parent_id,locked,hidden,data,created_by,updated_by,private_to_user_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$14,case when $15 then $14 else null end)`, [id, projectId, remapped.type, Number(remapped.x || 0), Number(remapped.y || 0), Number(remapped.w || remapped.width || 100), Number(remapped.h || remapped.height || 100), Number(remapped.rotation || 0), Number(remapped.zIndex || 0), remapped.parentId || null, Boolean(remapped.locked), Boolean(remapped.hidden), JSON.stringify(data), request.auth.userId, Boolean(remapped.hiddenFromOthers)]); for (const [oldAssetId, newAssetId] of assetIds) if (JSON.stringify(object).includes(oldAssetId)) await client.query(`insert into asset_references(asset_id,project_id,object_id,reference_type) values($1,$2,$3,'package_import') on conflict do nothing`, [newAssetId, projectId, id]); }
        const recordIds = new Map(parsed.data.records.map((record) => [String(record.id), randomUUID()]));
        for (const record of parsed.data.records) await client.query(`insert into structured_records(id,project_id,title,description,status,priority,start_at,due_at,tags,checklist,dependency_ids,estimate_minutes,custom_fields,attachment_ids,linked_object_id,sort_key,created_by,updated_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13::jsonb,$14,$15,$16,$17,$17)`, [recordIds.get(String(record.id)), projectId, String(record.title || "Imported task").slice(0, 500), String(record.description || "").slice(0, 20_000), String(record.status || "backlog").slice(0, 80), ["none","low","medium","high","urgent"].includes(String(record.priority)) ? record.priority : "none", record.start_at || null, record.due_at || null, JSON.stringify(Array.isArray(record.tags) ? record.tags : []), JSON.stringify(Array.isArray(record.checklist) ? record.checklist : []), (Array.isArray(record.dependency_ids) ? record.dependency_ids : []).map((id: unknown) => recordIds.get(String(id))).filter(Boolean), record.estimate_minutes || null, JSON.stringify(remapDeep(record.custom_fields || {}, objectIds, assetIds)), (Array.isArray(record.attachment_ids) ? record.attachment_ids : []).map((id: unknown) => assetIds.get(String(id))).filter(Boolean), record.linked_object_id ? objectIds.get(String(record.linked_object_id)) || null : null, Number(record.sort_key || 0), request.auth.userId]);
        for (const comment of parsed.data.comments) await client.query(`insert into project_comments(project_id,object_id,author_id,body,position,resolved,visibility_user_id) select $1,$2,$3,$4,$5::jsonb,$6,o.private_to_user_id from (select null::uuid private_to_user_id where $2::text is null union all select private_to_user_id from canvas_objects where project_id=$1 and id=$2) o`, [projectId, comment.object_id ? objectIds.get(String(comment.object_id)) || null : null, request.auth.userId, String(comment.body || "").slice(0, 10_000), JSON.stringify(comment.position || {}), Boolean(comment.resolved)]);
        for (const legacyPin of parsed.data.objects.filter((object) => object.type === "pincomment")) await client.query(`insert into project_comments(project_id,author_id,body,position,resolved) values($1,$2,$3,$4::jsonb,$5)`, [projectId, request.auth.userId, String(legacyPin.text || legacyPin.body || "Imported comment").slice(0,10_000), JSON.stringify({ anchorKind: "canvas", worldX: Number(legacyPin.canvasX ?? legacyPin.x ?? 0), worldY: Number(legacyPin.canvasY ?? legacyPin.y ?? 0) }), Boolean(legacyPin.resolved)]);
        await client.query(`insert into project_snapshots(project_id,revision,compressed_snapshot,created_by,reason,name) select p.id,p.revision,coalesce(jsonb_agg(jsonb_build_object('id',o.id,'type',o.type,'x',o.x,'y',o.y,'w',o.width,'h',o.height,'rotation',o.rotation,'zIndex',o.z_index,'parentId',o.parent_id,'locked',o.locked,'hidden',o.hidden)||o.data) filter(where o.id is not null),'[]'::jsonb),$2,'package_import','Imported package checkpoint' from projects p left join canvas_objects o on o.project_id=p.id and o.deleted_at is null and o.private_to_user_id is null where p.id=$1 group by p.id on conflict do nothing`, [projectId, request.auth.userId]);
        return { projectId, objectCount: parsed.data.objects.length, recordCount: parsed.data.records.length, assetCount: staged.length, warnings: packagePreview(parsed).warnings };
      });
      await reconcileStorageUsage(workspaceId); return { imported: true, ...result };
    } catch (error) { for (const item of staged) await deleteObject(item.key).catch(() => {}); throw error; }
  });
}
