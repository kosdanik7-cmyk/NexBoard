import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { workspacePlan } from "../storage/entitlements.js";

export const integrationScopes = ["projects:read", "objects:read", "objects:write", "assets:read", "webhooks:read"] as const;

function privateAddress(address: string) {
  if (address === "::1" || address === "0.0.0.0" || address === "::") return true;
  if (address.includes(":")) return /^(fc|fd|fe8|fe9|fea|feb)/i.test(address.replace(/:/g, "")) || address.startsWith("::ffff:127.") || address.startsWith("::ffff:10.") || address.startsWith("::ffff:192.168.");
  const parts = address.split(".").map(Number); const first = parts[0] ?? -1; const second = parts[1] ?? -1; return first === 10 || first === 127 || first === 0 || (first === 169 && second === 254) || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168) || (first === 100 && second >= 64 && second <= 127);
}

export async function assertPublicWebhookUrl(rawUrl: string) {
  let url: URL; try { url = new URL(rawUrl); } catch { throw new ApiError(400, "WEBHOOK_URL_INVALID", "Webhook URL is invalid."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") throw new ApiError(400, "WEBHOOK_URL_UNSAFE", "Webhook endpoints must use public HTTPS on the standard port.");
  if (url.hostname === "localhost" || url.hostname.endsWith(".local") || url.hostname.endsWith(".internal")) throw new ApiError(400, "WEBHOOK_URL_UNSAFE", "Private network webhook endpoints are not allowed.");
  const addresses = isIP(url.hostname) ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true }).catch(() => []);
  if (!addresses.length || addresses.some((entry) => privateAddress(entry.address))) throw new ApiError(400, "WEBHOOK_URL_UNSAFE", "Webhook hostname must resolve only to public addresses.");
  return url.toString();
}

export async function authenticateApiToken(authorization: string | undefined, requiredScope: (typeof integrationScopes)[number], projectId?: string) {
  const raw = authorization?.match(/^Bearer\s+(nxb_[A-Za-z0-9_.-]+)$/i)?.[1];
  if (!raw) throw new ApiError(401, "API_TOKEN_REQUIRED", "A NexBoard API token is required.");
  const hash = createHash("sha256").update(raw).digest("hex");
  const result = await query<any>(`select t.*,wm.role creator_workspace_role,wm.status creator_workspace_status from api_tokens t left join workspace_members wm on wm.workspace_id=t.workspace_id and wm.user_id=t.created_by where t.token_hash=$1 and t.revoked_at is null and (t.expires_at is null or t.expires_at>now())`, [hash]);
  const token = result.rows[0];
  if (!token || token.creator_workspace_status !== "active" || !["owner", "admin"].includes(token.creator_workspace_role)) throw new ApiError(401, "API_TOKEN_INVALID", "API token is invalid, expired, revoked, or its creator lost administrator access.");
  const plan = await workspacePlan(token.workspace_id);
  if (!Boolean(plan.entitlements.api_platform)) throw new ApiError(403, "API_TOKEN_PLAN_INACTIVE", "This workspace plan no longer includes the integration platform.");
  if (!token.scopes.includes(requiredScope)) throw new ApiError(403, "API_TOKEN_SCOPE_DENIED", `This token does not include ${requiredScope}.`);
  if (projectId) {
    if (token.project_ids.length && !token.project_ids.includes(projectId)) throw new ApiError(403, "API_TOKEN_PROJECT_DENIED", "This token is not scoped to the requested project.");
    const project = await query(`select 1 from projects where id=$1 and workspace_id=$2 and deleted_at is null and effective_project_role(id,$3) is not null`, [projectId, token.workspace_id, token.created_by]);
    if (!project.rowCount) throw new ApiError(403, "API_TOKEN_PROJECT_DENIED", "The token creator no longer has access to this project.");
  }
  await transaction(async (client) => {
    const bucket = new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
    const usage = await client.query<{ request_count: number }>(`insert into api_token_usage(token_id,minute_bucket,request_count) values($1,$2,1) on conflict(token_id,minute_bucket) do update set request_count=api_token_usage.request_count+1 returning request_count`, [token.id, bucket]);
    if (Number(usage.rows[0]?.request_count || 0) > Number(token.rate_limit_per_minute)) throw new ApiError(429, "API_TOKEN_RATE_LIMIT", "This integration token exceeded its per-minute rate limit.");
    await client.query(`update api_tokens set last_used_at=now() where id=$1`, [token.id]);
  });
  return token;
}
