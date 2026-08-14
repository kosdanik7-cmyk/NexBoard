import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { env, requireConfigured } from "../config.js";
import { encryptToken } from "../integrations/tokenVault.js";
import { assertPublicWebhookUrl, authenticateApiToken, integrationScopes } from "../integrations/platform.js";
import { commitOperations } from "../sync/operations.js";
import { createAccessUrl } from "../storage/r2.js";
import { workspacePlan } from "../storage/entitlements.js";

const workspaceParams = z.object({ workspaceId: z.string().uuid() });
const tokenParams = z.object({ workspaceId: z.string().uuid(), tokenId: z.string().uuid() });
const webhookParams = z.object({ workspaceId: z.string().uuid(), endpointId: z.string().uuid() });
const deliveryParams = z.object({ workspaceId: z.string().uuid(), deliveryId: z.string().uuid() });

async function workspaceAdmin(workspaceId: string, userId: string) {
  const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin')`, [workspaceId, userId]);
  if (!member.rowCount) throw new ApiError(403, "WORKSPACE_ADMIN_REQUIRED", "Workspace administrator access is required.");
  const plan = await workspacePlan(workspaceId);
  if (!Boolean(plan.entitlements.api_platform)) throw new ApiError(403, "INTEGRATION_PLATFORM_UPGRADE_REQUIRED", "Scoped API tokens and signed webhooks require Business or Enterprise. Google Drive remains available separately.");
}

export async function integrationPlatformRoutes(app: FastifyInstance) {
  app.get("/v1/workspaces/:workspaceId/api-tokens", { preHandler: authenticate }, async (request) => {
    const { workspaceId } = workspaceParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId);
    const result = await query(`select id,name,token_prefix,scopes,project_ids,rate_limit_per_minute,created_by,expires_at,last_used_at,revoked_at,created_at from api_tokens where workspace_id=$1 order by created_at desc`, [workspaceId]); return { tokens: result.rows };
  });
  app.post("/v1/workspaces/:workspaceId/api-tokens", { preHandler: authenticate }, async (request, reply) => {
    const { workspaceId } = workspaceParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId);
    const input = z.object({ name: z.string().trim().min(1).max(160), scopes: z.array(z.enum(integrationScopes)).min(1).max(integrationScopes.length), projectIds: z.array(z.string().uuid()).max(500).default([]), expiresAt: z.string().datetime().nullable().default(null), rateLimitPerMinute: z.number().int().min(1).max(10_000).default(60) }).strict().parse(request.body);
    if (input.projectIds.length) { const projects = await query(`select id from projects where workspace_id=$1 and id=any($2::uuid[]) and deleted_at is null`, [workspaceId, input.projectIds]); if (projects.rowCount !== new Set(input.projectIds).size) throw new ApiError(409, "API_TOKEN_PROJECT_SCOPE_INVALID", "One or more project scopes are outside this workspace."); }
    const prefix = `nxb_live_${randomBytes(6).toString("hex")}`; const plaintext = `${prefix}.${randomBytes(32).toString("base64url")}`; const digest = createHash("sha256").update(plaintext).digest("hex");
    const result = await query(`insert into api_tokens(workspace_id,name,token_prefix,token_hash,scopes,project_ids,rate_limit_per_minute,created_by,expires_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id,name,token_prefix,scopes,project_ids,rate_limit_per_minute,expires_at,created_at`, [workspaceId, input.name, prefix, digest, input.scopes, input.projectIds, input.rateLimitPerMinute, request.auth.userId, input.expiresAt]);
    return reply.status(201).send({ token: result.rows[0], plaintext, warning: "Copy this token now. NexBoard stores only its one-way hash and cannot reveal it again." });
  });
  app.delete("/v1/workspaces/:workspaceId/api-tokens/:tokenId", { preHandler: authenticate }, async (request) => {
    const { workspaceId, tokenId } = tokenParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); const result = await query(`update api_tokens set revoked_at=now() where id=$1 and workspace_id=$2 and revoked_at is null returning id`, [tokenId, workspaceId]); if (!result.rowCount) throw new ApiError(404, "API_TOKEN_NOT_FOUND", "API token not found or already revoked."); return { revoked: true };
  });

  app.get("/v1/workspaces/:workspaceId/webhooks", { preHandler: authenticate }, async (request) => {
    const { workspaceId } = workspaceParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); const endpoints = await query(`select id,name,url,event_types,key_version,enabled,created_by,created_at,updated_at,revoked_at from webhook_endpoints where workspace_id=$1 order by created_at desc`, [workspaceId]); const deliveries = await query(`select d.id,d.endpoint_id,d.event_id,d.event_type,d.attempt,d.status,d.response_status,d.response_excerpt,d.duration_ms,d.error_code,d.next_attempt_at,d.created_at,d.delivered_at from webhook_deliveries d join webhook_endpoints e on e.id=d.endpoint_id where e.workspace_id=$1 order by d.created_at desc limit 200`, [workspaceId]); return { endpoints: endpoints.rows, deliveries: deliveries.rows };
  });
  app.post("/v1/workspaces/:workspaceId/webhooks", { preHandler: authenticate }, async (request, reply) => {
    const { workspaceId } = workspaceParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); const input = z.object({ name: z.string().trim().min(1).max(160), url: z.string().url().max(2_000), eventTypes: z.array(z.string().regex(/^[a-z][a-z0-9_.-]{1,159}$/)).min(1).max(100) }).strict().parse(request.body); const url = await assertPublicWebhookUrl(input.url); const secret = `whsec_${randomBytes(32).toString("base64url")}`; const vault = requireConfigured("INTEGRATION_TOKEN_ENCRYPTION_KEY", env.INTEGRATION_TOKEN_ENCRYPTION_KEY) as string; const result = await query(`insert into webhook_endpoints(workspace_id,name,url,event_types,secret_ciphertext,created_by) values($1,$2,$3,$4,$5,$6) returning id,name,url,event_types,key_version,enabled,created_at`, [workspaceId, input.name, url, input.eventTypes, encryptToken(secret, vault), request.auth.userId]); return reply.status(201).send({ endpoint: result.rows[0], secret, warning: "Copy the signing secret now. It cannot be revealed again." });
  });
  app.post("/v1/workspaces/:workspaceId/webhooks/:endpointId/rotate", { preHandler: authenticate }, async (request) => {
    const { workspaceId, endpointId } = webhookParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); const secret = `whsec_${randomBytes(32).toString("base64url")}`; const vault = requireConfigured("INTEGRATION_TOKEN_ENCRYPTION_KEY", env.INTEGRATION_TOKEN_ENCRYPTION_KEY) as string; const result = await query(`update webhook_endpoints set secret_ciphertext=$3,key_version=key_version+1,updated_at=now() where id=$1 and workspace_id=$2 and revoked_at is null returning key_version`, [endpointId, workspaceId, encryptToken(secret, vault)]); if (!result.rowCount) throw new ApiError(404, "WEBHOOK_NOT_FOUND", "Webhook endpoint not found."); return { secret, keyVersion: result.rows[0]!.key_version };
  });
  app.delete("/v1/workspaces/:workspaceId/webhooks/:endpointId", { preHandler: authenticate }, async (request) => {
    const { workspaceId, endpointId } = webhookParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); await query(`update webhook_endpoints set enabled=false,revoked_at=now(),updated_at=now() where id=$1 and workspace_id=$2`, [endpointId, workspaceId]); return { revoked: true };
  });
  app.post("/v1/workspaces/:workspaceId/webhooks/:endpointId/test", { preHandler: authenticate }, async (request, reply) => {
    const { workspaceId, endpointId } = webhookParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); const endpoint = await query(`select 1 from webhook_endpoints where id=$1 and workspace_id=$2 and enabled=true and revoked_at is null`, [endpointId, workspaceId]); if (!endpoint.rowCount) throw new ApiError(404, "WEBHOOK_NOT_FOUND", "Webhook endpoint not found."); const eventId = `test:${randomUUID()}`; const payload = { id: eventId, type: "nexboard.webhook.test", createdAt: new Date().toISOString(), data: { workspaceId } }; const delivery = await query<{ id: string }>(`insert into webhook_deliveries(endpoint_id,event_id,event_type,status,payload) values($1,$2,'nexboard.webhook.test','queued',$3::jsonb) returning id`, [endpointId, eventId, JSON.stringify(payload)]); await query(`insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('webhook.deliver','webhook',$1::jsonb,'queued',now(),$2)`, [JSON.stringify({ deliveryId: delivery.rows[0]!.id }), `webhook:${delivery.rows[0]!.id}`]); return reply.status(202).send({ deliveryId: delivery.rows[0]!.id });
  });
  app.post("/v1/workspaces/:workspaceId/webhook-deliveries/:deliveryId/replay", { preHandler: authenticate }, async (request, reply) => {
    const { workspaceId, deliveryId } = deliveryParams.parse(request.params); await workspaceAdmin(workspaceId, request.auth.userId); const source = await query<any>(`select d.endpoint_id,d.event_type,d.payload from webhook_deliveries d join webhook_endpoints e on e.id=d.endpoint_id where d.id=$1 and e.workspace_id=$2 and e.enabled=true and e.revoked_at is null`, [deliveryId, workspaceId]); if (!source.rows[0]) throw new ApiError(404, "WEBHOOK_DELIVERY_NOT_FOUND", "Webhook delivery is unavailable."); const eventId = `replay:${deliveryId}:${randomUUID()}`; const created = await query<{ id: string }>(`insert into webhook_deliveries(endpoint_id,event_id,event_type,status,payload) values($1,$2,$3,'queued',$4::jsonb) returning id`, [source.rows[0].endpoint_id, eventId, source.rows[0].event_type, JSON.stringify({ ...source.rows[0].payload, replayOf: deliveryId })]); await query(`insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('webhook.deliver','webhook',$1::jsonb,'queued',now(),$2)`, [JSON.stringify({ deliveryId: created.rows[0]!.id }), `webhook:${created.rows[0]!.id}`]); return reply.status(202).send({ deliveryId: created.rows[0]!.id });
  });

  app.get("/v1/sdk/projects/:projectId/objects", async (request) => {
    const projectId = z.string().uuid().parse((request.params as any).projectId); await authenticateApiToken(request.headers.authorization, "objects:read", projectId); const result = await query(`select jsonb_build_object('id',id,'type',type,'x',x,'y',y,'w',width,'h',height,'rotation',rotation,'zIndex',z_index,'parentId',parent_id,'locked',locked,'hidden',hidden)||data object from canvas_objects where project_id=$1 and deleted_at is null order by z_index,id`, [projectId]); return { objects: result.rows.map((row: any) => row.object) };
  });
  app.post("/v1/sdk/projects/:projectId/operations", async (request) => {
    const projectId = z.string().uuid().parse((request.params as any).projectId); const token = await authenticateApiToken(request.headers.authorization, "objects:write", projectId); return commitOperations(projectId, token.created_by, request.body);
  });
  app.get("/v1/sdk/projects", async (request) => {
    const token = await authenticateApiToken(request.headers.authorization, "projects:read");
    const result = await query(`select id,name,description,visibility,revision,updated_at from projects where workspace_id=$1 and deleted_at is null and effective_project_role(id,$2) is not null and (cardinality($3::uuid[])=0 or id=any($3::uuid[])) order by updated_at desc limit 1000`, [token.workspace_id, token.created_by, token.project_ids || []]);
    return { projects: result.rows };
  });

  app.get("/v1/sdk/projects/:projectId/assets", async (request) => {
    const projectId = z.string().uuid().parse((request.params as any).projectId); await authenticateApiToken(request.headers.authorization, "assets:read", projectId);
    const result = await query<any>(`select distinct a.id,a.original_name,a.mime_type,a.verified_mime_type,a.storage_category,a.size_bytes,a.sha256,a.object_key,a.created_at,a.updated_at from assets a left join asset_references r on r.asset_id=a.id where a.deleted_at is null and a.status='ready' and (a.project_id=$1 or r.project_id=$1) order by a.updated_at desc limit 500`, [projectId]);
    return { assets: await Promise.all(result.rows.map(async ({ object_key, ...asset }: any) => ({ ...asset, accessUrl: await createAccessUrl(object_key, "inline", 15 * 60), accessExpiresIn: 900 }))) };
  });

  app.get("/v1/sdk/webhooks", async (request) => {
    const token = await authenticateApiToken(request.headers.authorization, "webhooks:read"); const result = await query(`select id,name,url,event_types,key_version,enabled,created_at,updated_at from webhook_endpoints where workspace_id=$1 and revoked_at is null order by created_at desc`, [token.workspace_id]); return { webhooks: result.rows };
  });
}
