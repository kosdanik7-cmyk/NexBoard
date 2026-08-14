import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { PROCESSOR_VERSION } from "../storage/assetIntelligence.js";

const projectParams = z.object({ projectId: z.string().uuid() });
const assetParams = z.object({ assetId: z.string().uuid() });

async function accessibleAsset(assetId: string, userId: string, role: "viewer" | "editor" = "viewer") {
  const result = await query<any>(`select id,project_id,workspace_id,owner_id,original_name,mime_type,verified_mime_type,size_bytes,sha256,width,height,duration_seconds,storage_category,metadata,legacy_source_url,created_at,updated_at from assets where id=$1 and deleted_at is null`, [assetId]);
  const asset = result.rows[0];
  if (!asset) throw new ApiError(404, "ASSET_NOT_FOUND", "Asset not found.");
  if (asset.project_id) await requireProjectRole(asset.project_id, userId, role);
  else {
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and ($3='viewer' or role in ('owner','admin','editor'))`, [asset.workspace_id, userId, role]);
    if (!membership.rowCount) throw new ApiError(403, "ASSET_PERMISSION_DENIED", "This asset is outside your permitted workspace scope.");
  }
  return asset;
}

export async function assetIntelligenceRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/assets/:assetId/intelligence", async (request) => {
    const { assetId } = assetParams.parse(request.params); const asset = await accessibleAsset(assetId, request.auth.userId);
    const [extractions, versions] = await Promise.all([
      query(`select id,extraction_type,status,content,citations,processor_version,attempts,checkpoint,created_at,updated_at from asset_extractions where asset_id=$1 order by extraction_type,updated_at desc`, [assetId]),
      query(`select id,version,size_bytes,sha256,source_provider,source_revision,created_by,created_at from asset_versions where asset_id=$1 order by version desc`, [assetId]),
    ]);
    return { asset, extractions: extractions.rows, versions: versions.rows };
  });

  app.post("/v1/assets/:assetId/intelligence/:extractionType/retry", async (request, reply) => {
    const input = z.object({ assetId: z.string().uuid(), extractionType: z.enum(["ocr", "pdf_text", "office_text", "sheet_index", "transcript", "metadata", "waveform", "thumbnail", "smart_tags"]) }).parse(request.params);
    await accessibleAsset(input.assetId, request.auth.userId, "editor");
    const key = `asset-intelligence:${input.assetId}:${input.extractionType}:${PROCESSOR_VERSION}`;
    await query(`insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('asset.intelligence','asset',$1::jsonb,'queued',now(),$2) on conflict(idempotency_key) where idempotency_key is not null do update set status='queued',attempts=0,last_error=null,error_code=null,failure_reason=null,dead_lettered_at=null,cancel_requested_at=null,run_after=now(),updated_at=now()`, [JSON.stringify(input), key]);
    return reply.status(202).send({ queued: true });
  });

  app.get("/v1/projects/:projectId/assets/search", async (request) => {
    const { projectId } = projectParams.parse(request.params); await requireProjectRole(projectId, request.auth.userId, "viewer");
    const input = z.object({ q: z.string().trim().min(1).max(500), type: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }).parse(request.query);
    const result = await query(
      `select a.id,a.original_name,a.mime_type,a.storage_category,a.size_bytes,a.sha256,a.metadata,
        ts_rank(to_tsvector('simple',coalesce(string_agg(e.search_text,' '),'')),plainto_tsquery('simple',$2)) rank,
        jsonb_agg(jsonb_build_object('type',e.extraction_type,'citations',e.citations)) filter(where e.id is not null) matches
       from assets a left join asset_extractions e on e.asset_id=a.id and e.status='ready'
       where a.project_id=$1 and a.deleted_at is null and ($3::text is null or e.extraction_type=$3)
       group by a.id having a.original_name ilike '%'||$2||'%' or to_tsvector('simple',coalesce(string_agg(e.search_text,' '),''))@@plainto_tsquery('simple',$2)
       order by rank desc,a.created_at desc limit $4`,
      [projectId, input.q, input.type || null, input.limit],
    );
    return { results: result.rows };
  });

  app.get("/v1/assets/:assetId/related", async (request) => {
    const { assetId } = assetParams.parse(request.params); const asset = await accessibleAsset(assetId, request.auth.userId);
    if (!asset.project_id) return { assets: [] };
    const result = await query(
      `with source_tags as (select coalesce(content->'tags','[]'::jsonb) tags from asset_extractions where asset_id=$1 and extraction_type='smart_tags' and status='ready' limit 1)
       select a.id,a.original_name,a.mime_type,a.storage_category,a.size_bytes,a.sha256,
         case when a.sha256 is not null and a.sha256=$3 then 100 else 0 end +
         (select count(*) from jsonb_array_elements_text(coalesce(e.content->'tags','[]'::jsonb)) tag where tag=any(select jsonb_array_elements_text(source_tags.tags))) score
       from assets a left join asset_extractions e on e.asset_id=a.id and e.extraction_type='smart_tags' and e.status='ready',source_tags
       where a.project_id=$2 and a.id<>$1 and a.deleted_at is null order by score desc,a.created_at desc limit 20`,
      [assetId, asset.project_id, asset.sha256],
    );
    return { assets: result.rows };
  });
}
