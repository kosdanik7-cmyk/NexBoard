import { createHash, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env, requireConfigured } from "../config.js";
import { query, transaction } from "../database/pool.js";
import { authenticate } from "../middleware/auth.js";
import { projectRole } from "../middleware/permissions.js";
import { officeDocumentType, officeKindFor, extensionOf, type OfficeKind } from "../office/fileTypes.js";
import { signToken, verifyToken } from "../office/tokens.js";
import { createAccessUrl, putObject } from "../storage/r2.js";
import { ApiError } from "../utilities/errors.js";

type OfficeRecord = {
  asset_id: string; workspace_id: string; project_id: string | null; office_kind: OfficeKind;
  current_revision: number; object_key: string; original_name: string; mime_type: string; size_bytes: string;
  status: string; full_name: string; email: string;
};

const roleRank: Record<string, number> = { viewer: 1, commenter: 2, editor: 3, admin: 4, owner: 5 };
const rankOf = (role: string | null) => role ? (roleRank[role] ?? 0) : 0;

async function accessFor(assetId: string, userId: string) {
  const result = await query<OfficeRecord>(
    `select f.asset_id,f.workspace_id,f.project_id,f.office_kind,f.current_revision,f.status,
            a.object_key,a.original_name,a.mime_type,a.size_bytes,p.full_name,p.email
       from office_files f join assets a on a.id=f.asset_id and a.deleted_at is null
       join profiles p on p.id=$2 where f.asset_id=$1`,
    [assetId, userId],
  );
  const record = result.rows[0];
  if (!record) throw new ApiError(404, "OFFICE_FILE_NOT_FOUND", "Office file not found.");
  let role: string | null = null;
  if (record.project_id) role = await projectRole(record.project_id, userId);
  if (!role) {
    const membership = await query<{ role: string }>(`select role from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [record.workspace_id, userId]);
    role = membership.rows[0]?.role || null;
  }
  if (!role) throw new ApiError(403, "OFFICE_PERMISSION_DENIED", "You do not have access to this office file.");
  return { record, role };
}

function callbackTokenFrom(request: { query: unknown; headers: Record<string, unknown> }) {
  const queryToken = (request.query as Record<string, string> | undefined)?.token;
  if (queryToken) return queryToken;
  const authorization = String(request.headers.authorization || "");
  return authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
}

export async function officeRoutes(app: FastifyInstance) {
  app.post("/v1/office/:assetId/session", { preHandler: authenticate, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    const input = z.object({ mode: z.enum(["view", "comment", "edit"]).default("edit") }).parse(request.body || {});
    const officeUrl = requireConfigured("OFFICE_URL", env.OFFICE_URL) as string;
    const officeSecret = requireConfigured("OFFICE_JWT_SECRET", env.OFFICE_JWT_SECRET) as string;
    const { record, role } = await accessFor(assetId, request.auth.userId);
    if (record.status !== "ready") throw new ApiError(409, "OFFICE_FILE_NOT_READY", "The office file is still being inspected or converted.", { status: record.status });

    const permittedMode = rankOf(role) >= 3 ? input.mode : role === "commenter" ? "comment" : "view";
    const sessionId = randomUUID();
    const documentKey = createHash("sha256").update(`${assetId}:${record.current_revision}`).digest("hex").slice(0, 48);
    const callbackId = randomUUID();
    const callbackToken = signToken({ purpose: "office_callback", assetId, revision: record.current_revision, sessionId, callbackId }, officeSecret, 8 * 60 * 60);
    const callbackUrl = `${env.API_URL.replace(/\/$/, "")}/v1/office/${assetId}/callback?token=${encodeURIComponent(callbackToken)}`;
    const fileUrl = await createAccessUrl(record.object_key, "inline", 8 * 60 * 60);
    const extension = extensionOf(record.original_name) || (record.office_kind === "document" ? "docx" : record.office_kind === "spreadsheet" ? "xlsx" : "pptx");
    const permissions = {
      edit: permittedMode === "edit",
      comment: permittedMode === "edit" || permittedMode === "comment",
      download: true,
      print: true,
      review: permittedMode !== "view",
    };
    const config = {
      document: { fileType: extension, key: documentKey, title: record.original_name, url: fileUrl, permissions },
      documentType: officeDocumentType(record.office_kind),
      editorConfig: {
        callbackUrl,
        mode: permittedMode === "edit" ? "edit" : "view",
        user: { id: request.auth.userId, name: record.full_name || record.email },
        customization: { autosave: true, forcesave: true, comments: permissions.comment, compactToolbar: false },
      },
      type: "desktop",
      width: "100%",
      height: "100%",
    };
    const signedConfig = { ...config, token: signToken(config, officeSecret, 8 * 60 * 60) };
    await query(
      `insert into office_editor_sessions(id,asset_id,user_id,document_key,mode,permission_role,expires_at)
       values($1,$2,$3,$4,$5,$6,now()+interval '8 hours')
       on conflict(document_key,user_id) do update set id=excluded.id,mode=excluded.mode,permission_role=excluded.permission_role,expires_at=excluded.expires_at,closed_at=null`,
      [sessionId, assetId, request.auth.userId, documentKey, permittedMode, role],
    );
    await query(`insert into usage_events(user_id,workspace_id,project_id,event_name,properties) values($1,$2,$3,'office.session.started',$4::jsonb)`, [request.auth.userId, record.workspace_id, record.project_id, JSON.stringify({ officeKind: record.office_kind, mode: permittedMode })]).catch(() => {});
    return { documentServerUrl: officeUrl.replace(/\/$/, ""), config: signedConfig, expiresIn: 8 * 60 * 60 };
  });

  app.post("/v1/office/:assetId/callback", { config: { rawBody: true, rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (request, reply) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    const officeSecret = requireConfigured("OFFICE_JWT_SECRET", env.OFFICE_JWT_SECRET) as string;
    let claims: Record<string, unknown>;
    try {
      claims = verifyToken(callbackTokenFrom(request), officeSecret);
    } catch {
      throw new ApiError(401, "OFFICE_CALLBACK_INVALID", "The office callback signature is invalid or expired.");
    }
    if (claims.purpose !== "office_callback" || claims.assetId !== assetId) throw new ApiError(403, "OFFICE_CALLBACK_SCOPE", "The callback token does not match this file.");
    const input = z.object({ status: z.number().int(), url: z.string().url().optional(), key: z.string().optional(), users: z.array(z.string()).optional() }).passthrough().parse(request.body);
    if (![2, 3, 6, 7].includes(input.status)) return reply.send({ error: 0 });
    if ([3, 7].includes(input.status)) {
      await query(`insert into system_metrics(metric_name,value,dimensions) values('office.callback.failure',1,$1::jsonb)`, [JSON.stringify({ assetId, status: input.status })]).catch(() => {});
      return reply.send({ error: 0 });
    }
    if (!input.url) throw new ApiError(400, "OFFICE_CALLBACK_URL_MISSING", "The saved document URL is missing.");
    const sourceUrl = new URL(input.url);
    const allowedOrigin = new URL(requireConfigured("OFFICE_URL", env.OFFICE_URL) as string).origin;
    if (sourceUrl.origin !== allowedOrigin) throw new ApiError(400, "OFFICE_CALLBACK_URL_DENIED", "The office callback URL is not from the configured document server.");

    const existing = await query(`select 1 from office_file_revisions where callback_id=$1`, [String(claims.callbackId || "")]);
    if (existing.rowCount) return reply.send({ error: 0 });
    const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(env.OFFICE_CALLBACK_TIMEOUT_MS), redirect: "error" });
    if (!response.ok) throw new ApiError(502, "OFFICE_DOWNLOAD_FAILED", `The office server returned ${response.status}.`);
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > env.OFFICE_MAX_FILE_BYTES) throw new ApiError(413, "OFFICE_FILE_TOO_LARGE", "The saved office file exceeds the configured limit.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > env.OFFICE_MAX_FILE_BYTES) throw new ApiError(413, "OFFICE_FILE_TOO_LARGE", "The saved office file exceeds the configured limit.");

    const current = await query<OfficeRecord>(
      `select f.asset_id,f.workspace_id,f.project_id,f.office_kind,f.current_revision,f.status,a.object_key,a.original_name,a.mime_type,a.size_bytes,'' full_name,'' email
       from office_files f join assets a on a.id=f.asset_id where f.asset_id=$1`, [assetId],
    );
    const record = current.rows[0];
    if (!record) throw new ApiError(404, "OFFICE_FILE_NOT_FOUND", "Office file not found.");
    const objectKey = `workspaces/${record.workspace_id}/office/${assetId}/callback-${String(claims.callbackId || randomUUID())}.${extensionOf(record.original_name) || "bin"}`;
    await putObject(objectKey, bytes, record.mime_type);
    const digest = createHash("sha256").update(bytes).digest("hex");

    await transaction(async (client) => {
      const locked = await client.query<{ current_revision: number }>(`select current_revision from office_files where asset_id=$1 for update`, [assetId]);
      if (!locked.rows[0]) throw new ApiError(404, "OFFICE_FILE_NOT_FOUND", "Office file not found.");
      if (await client.query(`select 1 from office_file_revisions where callback_id=$1`, [String(claims.callbackId || "")]).then((result) => result.rowCount)) return;
      const revision = locked.rows[0].current_revision + 1;
      await client.query(
        `insert into office_file_revisions(asset_id,revision,object_key,mime_type,size_bytes,sha256,author_id,source,callback_id,change_summary)
         values($1,$2,$3,$4,$5,$6,(select user_id from office_editor_sessions where id=$7),'editor',$8,'Office autosave')`,
        [assetId, revision, objectKey, record.mime_type, bytes.byteLength, digest, String(claims.sessionId || ""), String(claims.callbackId || "")],
      );
      await client.query(`update assets set object_key=$2,size_bytes=$3,sha256=$4,status='ready',updated_at=now() where id=$1`, [assetId, objectKey, bytes.byteLength, digest]);
      await client.query(`update office_files set current_revision=$2,status='ready',metadata=metadata||'{"previewStatus":"pending"}'::jsonb,updated_at=now() where asset_id=$1`, [assetId, revision]);
      await client.query(`insert into jobs(type,payload,status,run_after) values('office.preview',$1::jsonb,'queued',now())`, [JSON.stringify({ assetId, revision })]);
    });
    await query(`insert into system_metrics(metric_name,value,dimensions) values('office.callback.success',1,$1::jsonb)`, [JSON.stringify({ officeKind: record.office_kind })]).catch(() => {});
    return reply.send({ error: 0 });
  });

  app.get("/v1/office/:assetId/revisions", { preHandler: authenticate }, async (request) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    await accessFor(assetId, request.auth.userId);
    const revisions = await query(
      `select r.id,r.revision,r.mime_type,r.size_bytes,r.source,r.source_revision,r.change_summary,r.created_at,
              p.full_name author_name from office_file_revisions r left join profiles p on p.id=r.author_id
       where r.asset_id=$1 order by r.revision desc limit 100`, [assetId],
    );
    return { revisions: revisions.rows };
  });

  app.post("/v1/office/:assetId/revisions/:revisionId/restore", { preHandler: authenticate }, async (request) => {
    const params = z.object({ assetId: z.string().uuid(), revisionId: z.string().uuid() }).parse(request.params);
    const { record, role } = await accessFor(params.assetId, request.auth.userId);
    if (rankOf(role) < 3) throw new ApiError(403, "OFFICE_EDIT_REQUIRED", "Editor access is required to restore a file version.");
    return transaction(async (client) => {
      const selected = await client.query<{ object_key: string; mime_type: string; size_bytes: string; sha256: string | null }>(`select object_key,mime_type,size_bytes,sha256 from office_file_revisions where id=$1 and asset_id=$2`, [params.revisionId, params.assetId]);
      if (!selected.rows[0]) throw new ApiError(404, "OFFICE_REVISION_NOT_FOUND", "Office revision not found.");
      const locked = await client.query<{ current_revision: number }>(`select current_revision from office_files where asset_id=$1 for update`, [params.assetId]);
      const revision = (locked.rows[0]?.current_revision || record.current_revision) + 1;
      await client.query(`insert into office_file_revisions(asset_id,revision,object_key,mime_type,size_bytes,sha256,author_id,source,change_summary) values($1,$2,$3,$4,$5,$6,$7,'restore',$8)`, [params.assetId, revision, selected.rows[0].object_key, selected.rows[0].mime_type, selected.rows[0].size_bytes, selected.rows[0].sha256, request.auth.userId, `Restored revision ${params.revisionId}`]);
      await client.query(`update assets set object_key=$2,mime_type=$3,size_bytes=$4,sha256=$5,updated_at=now() where id=$1`, [params.assetId, selected.rows[0].object_key, selected.rows[0].mime_type, selected.rows[0].size_bytes, selected.rows[0].sha256]);
      await client.query(`update office_files set current_revision=$2,status='ready',updated_at=now() where asset_id=$1`, [params.assetId, revision]);
      return { restored: true, revision };
    });
  });

  app.get("/v1/office/:assetId/import-status", { preHandler: authenticate }, async (request) => {
    const assetId = z.string().uuid().parse((request.params as Record<string, string>).assetId);
    const { record } = await accessFor(assetId, request.auth.userId);
    const status = await query(`select status,import_warnings,metadata,current_revision,source_link_state,source_modified_at,last_imported_at from office_files where asset_id=$1`, [assetId]);
    return { ...status.rows[0], officeKind: officeKindFor(record.original_name, record.mime_type) };
  });
}
