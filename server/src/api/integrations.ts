import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { env, requireConfigured } from "../config.js";
import { query, transaction } from "../database/pool.js";
import { assertUploadAllowed, workspaceEntitlements } from "../storage/entitlements.js";
import { ApiError } from "../utilities/errors.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { decryptToken, encryptToken } from "../integrations/tokenVault.js";
import { createAccessUrl, deleteObject, putObjectStream, readObjectBytes, storageProvider } from "../storage/r2.js";
import { uploadLimitForMime } from "../storage/entitlementRules.js";
import { officeKindFor } from "../office/fileTypes.js";
import { invokeValentara } from "../ai/valentara.js";
import { externalFetch, externalJson } from "../integrations/http.js";
import { connectionTruthColumns, markConnectionVerificationFailed, markConnectionVerified } from "../integrations/connectionHealth.js";
import { assertAiAttachmentPolicy } from "../ai/attachments.js";

const aiSchema = z.object({
  prompt: z.string().min(1).max(40_000),
  workspaceId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  responseJsonSchema: z.record(z.unknown()).optional(),
  maxTokens: z.number().int().min(64).max(16_000).default(4096),
  assetIds: z.array(z.string().uuid()).max(5).optional(),
  mode: z.enum(["act", "discussion"]).default("act"),
  fileKinds: z.array(z.enum(["file", "screenshot"])).max(5).optional(),
}).superRefine((value, context) => {
  if (value.fileKinds && value.fileKinds.length !== (value.assetIds?.length || 0)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["fileKinds"], message: "Each AI asset must have one matching file kind." });
  }
});

const GOOGLE_NATIVE_EXPORTS: Record<string, { mimeType: string; extension: string }> = {
  "application/vnd.google-apps.document": { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx" },
  "application/vnd.google-apps.spreadsheet": { mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extension: "xlsx" },
  "application/vnd.google-apps.presentation": { mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", extension: "pptx" },
};

const googleTokenResponse = z.object({ access_token: z.string(), refresh_token: z.string().optional(), expires_in: z.number().optional(), scope: z.string().optional(), token_type: z.string().optional() });

function googleConfiguration() {
  return {
    clientId: requireConfigured("GOOGLE_CLIENT_ID", env.GOOGLE_CLIENT_ID) as string,
    clientSecret: requireConfigured("GOOGLE_CLIENT_SECRET", env.GOOGLE_CLIENT_SECRET) as string,
    redirectUri: requireConfigured("GOOGLE_OAUTH_REDIRECT_URL", env.GOOGLE_OAUTH_REDIRECT_URL) as string,
    vaultSecret: requireConfigured("INTEGRATION_TOKEN_ENCRYPTION_KEY", env.INTEGRATION_TOKEN_ENCRYPTION_KEY) as string,
  };
}

function clickupConfiguration() {
  return {
    clientId: requireConfigured("CLICKUP_CLIENT_ID", env.CLICKUP_CLIENT_ID) as string,
    clientSecret: requireConfigured("CLICKUP_CLIENT_SECRET", env.CLICKUP_CLIENT_SECRET) as string,
    redirectUri: requireConfigured("CLICKUP_OAUTH_REDIRECT_URL", env.CLICKUP_OAUTH_REDIRECT_URL) as string,
    vaultSecret: requireConfigured("INTEGRATION_TOKEN_ENCRYPTION_KEY", env.INTEGRATION_TOKEN_ENCRYPTION_KEY) as string,
  };
}

async function clickupAccessToken(connectionId: string, userId: string) {
  const config = clickupConfiguration();
  const result = await query<{ encrypted_access_token: Buffer | null }>(
    `select t.encrypted_access_token from integration_tokens t join integration_connections c on c.id=t.connection_id
     where c.id=$1 and c.user_id=$2 and c.provider='clickup' and c.status='active'`, [connectionId, userId],
  );
  const token = decryptToken(result.rows[0]?.encrypted_access_token, config.vaultSecret);
  if (!token) throw new ApiError(404, "CLICKUP_CONNECTION_NOT_FOUND", "ClickUp connection not found or needs to be reconnected.");
  return token;
}

async function clickupJson<T>(token: string, path: string, init: RequestInit = {}) {
  return externalJson<T>("clickup", `https://api.clickup.com/api/v2${path}`, {
    ...init, headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(init.headers || {}) },
  }, { timeoutMs: 20_000, maxRetries: init.method && init.method !== "GET" ? 0 : 2, idempotent: !init.method || init.method === "GET", maxResponseBytes: 5 * 1024 * 1024 });
}

async function googleAccessToken(connectionId: string, userId: string) {
  const config = googleConfiguration();
  const result = await query<{ encrypted_access_token: Buffer | null; encrypted_refresh_token: Buffer | null; expires_at: Date | null }>(
    `select t.encrypted_access_token,t.encrypted_refresh_token,t.expires_at from integration_tokens t
     join integration_connections c on c.id=t.connection_id where c.id=$1 and c.user_id=$2 and c.provider='google_drive' and c.status='active'`,
    [connectionId, userId],
  );
  const stored = result.rows[0];
  if (!stored) throw new ApiError(404, "GOOGLE_CONNECTION_NOT_FOUND", "Google Drive connection not found.");
  let accessToken = decryptToken(stored.encrypted_access_token, config.vaultSecret);
  if (accessToken && stored.expires_at && stored.expires_at.getTime() > Date.now() + 60_000) return accessToken;
  const refreshToken = decryptToken(stored.encrypted_refresh_token, config.vaultSecret);
  if (!refreshToken) throw new ApiError(401, "GOOGLE_RECONNECT_REQUIRED", "Reconnect Google Drive to continue.");
  const rawPayload = await externalJson<unknown>("google_oauth", "https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  }, { timeoutMs: 15_000, maxRetries: 1, idempotent: true, maxResponseBytes: 256 * 1024 });
  const payload = googleTokenResponse.parse(rawPayload);
  accessToken = payload.access_token;
  await query(`update integration_tokens set encrypted_access_token=$2,expires_at=now()+($3::text||' seconds')::interval,updated_at=now() where connection_id=$1`, [connectionId, encryptToken(accessToken, config.vaultSecret), payload.expires_in || 3600]);
  return accessToken;
}

async function defaultWorkspace(userId: string) {
  const profile = await query<{ default_workspace_id: string }>(`select default_workspace_id from profiles where id=$1`, [userId]);
  if (!profile.rows[0]?.default_workspace_id) throw new ApiError(409, "WORKSPACE_REQUIRED", "A workspace is required.");
  return profile.rows[0].default_workspace_id;
}

export async function integrationRoutes(app: FastifyInstance) {
  app.get("/v1/ai/usage", { preHandler: authenticate }, async (request) => {
    const input = z.object({ workspaceId: z.string().uuid().optional() }).parse(request.query || {});
    const workspaceId = input.workspaceId || await defaultWorkspace(request.auth.userId);
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [workspaceId, request.auth.userId]);
    if (!membership.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required.");
    const period = new Date(); period.setUTCDate(1); period.setUTCHours(0, 0, 0, 0);
    const [usage, entitlements] = await Promise.all([
      query<{ requests: number; input_tokens: number; output_tokens: number; reserved_tokens: number }>(
        `select requests,input_tokens,output_tokens,reserved_tokens from ai_usage where workspace_id=$1 and user_id=$2 and period_start=$3::date`,
        [workspaceId, request.auth.userId, period.toISOString()],
      ),
      workspaceEntitlements(workspaceId),
    ]);
    const record = usage.rows[0] || { requests: 0, input_tokens: 0, output_tokens: 0, reserved_tokens: 0 };
    const requestLimit = Number(entitlements.ai_monthly_requests || 0);
    const tokenLimit = Number(entitlements.ai_monthly_tokens || 0);
    return { usage: { workspaceId, periodStart: period.toISOString().slice(0, 10), requests: Number(record.requests), inputTokens: Number(record.input_tokens), outputTokens: Number(record.output_tokens), reservedTokens: Number(record.reserved_tokens), requestLimit, tokenLimit, requestsRemaining: requestLimit > 0 ? Math.max(0, requestLimit - Number(record.requests)) : null, tokensRemaining: tokenLimit > 0 ? Math.max(0, tokenLimit - Number(record.input_tokens) - Number(record.output_tokens) - Number(record.reserved_tokens)) : null } };
  });

  app.post("/v1/ai/complete", { preHandler: authenticate, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request) => {
    const input = aiSchema.parse(request.body);
    let workspaceId = input.workspaceId || await defaultWorkspace(request.auth.userId);
    if (input.projectId) {
      await requireProjectRole(input.projectId, request.auth.userId, "viewer");
      const project = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null`, [input.projectId]);
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      if (input.workspaceId && input.workspaceId !== project.rows[0].workspace_id) throw new ApiError(409, "AI_SCOPE_MISMATCH", "The AI workspace does not match the project.");
      workspaceId = project.rows[0].workspace_id;
    } else {
      const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [workspaceId, request.auth.userId]);
      if (!membership.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required.");
    }
    const entitlements = await workspaceEntitlements(workspaceId);
    const authorizedFiles = input.assetIds?.length ? await query<{ id: string; object_key: string; mime_type: string; verified_mime_type: string | null; metadata: Record<string, unknown> }>(
      `select a.id,a.object_key,a.mime_type,a.verified_mime_type,a.metadata from assets a where a.id=any($1::uuid[]) and a.workspace_id=$2 and a.deleted_at is null and a.status='ready'
       and (a.project_id is null or has_project_role(a.project_id,'viewer',$3)) order by array_position($1::uuid[],a.id)`,
      [input.assetIds, workspaceId, request.auth.userId],
    ) : { rows: [] as { id: string; object_key: string; mime_type: string; verified_mime_type: string | null; metadata: Record<string, unknown> }[] };
    assertAiAttachmentPolicy({
      assetIds: input.assetIds || [], fileKinds: input.fileKinds, assets: authorizedFiles.rows,
      aiFileIngestion: Boolean(entitlements.ai_file_ingestion),
    });
    const fileUrls = await Promise.all(authorizedFiles.rows.map((asset) => createAccessUrl(asset.object_key, "inline")));
    const period = new Date(); period.setUTCDate(1); period.setUTCHours(0, 0, 0, 0);
    const requestLimit = Number(entitlements.ai_monthly_requests || 0);
    const tokenLimit = Number(entitlements.ai_monthly_tokens || 0);
    const tokenReservation = Math.ceil(input.prompt.length / 4) + (input.maxTokens ?? 4096);
    await transaction(async (client) => {
      await client.query(`insert into ai_usage(workspace_id,user_id,period_start) values($1,$2,$3::date) on conflict do nothing`, [workspaceId, request.auth.userId, period.toISOString()]);
      const usage = await client.query<{ requests: string; input_tokens: string; output_tokens: string; reserved_tokens: string }>(
        `select requests::text,input_tokens::text,output_tokens::text,reserved_tokens::text from ai_usage where workspace_id=$1 and user_id=$2 and period_start=$3::date for update`,
        [workspaceId, request.auth.userId, period.toISOString()],
      );
      const row = usage.rows[0];
      if (!row) throw new ApiError(500, "AI_RESERVATION_FAILED", "Valentara usage could not be reserved.");
      if (requestLimit > 0 && Number(row.requests) >= requestLimit) throw new ApiError(403, "AI_LIMIT_REACHED", "The monthly AI request allowance has been reached.");
      if (tokenLimit > 0 && Number(row.input_tokens) + Number(row.output_tokens) + Number(row.reserved_tokens) + tokenReservation > tokenLimit) throw new ApiError(403, "AI_TOKEN_LIMIT_REACHED", "The monthly AI processing allowance has been reached.");
      await client.query(`update ai_usage set requests=requests+1,reserved_tokens=reserved_tokens+$4,updated_at=now() where workspace_id=$1 and user_id=$2 and period_start=$3::date`, [workspaceId, request.auth.userId, period.toISOString(), tokenReservation]);
    });
    const workspace = await query<{ plan_id: string }>(`select coalesce(s.plan_id,w.plan_id,'free') plan_id from workspaces w left join subscriptions s on s.workspace_id=w.id and s.status in ('active','trialing','past_due') where w.id=$1 order by s.updated_at desc nulls last limit 1`, [workspaceId]);
    const workspacePlan = workspace.rows[0]?.plan_id || "free";
    try {
      const result = await invokeValentara({ prompt: input.prompt!, maxTokens: input.maxTokens ?? 4096, responseJsonSchema: input.responseJsonSchema, fileUrls, mode: input.mode }, workspacePlan);
      await query(`update ai_usage set reserved_tokens=greatest(0,reserved_tokens-$4),input_tokens=input_tokens+$5,output_tokens=output_tokens+$6,updated_at=now() where workspace_id=$1 and user_id=$2 and period_start=$3::date`, [workspaceId, request.auth.userId, period.toISOString(), tokenReservation, result.usage.inputTokens, result.usage.outputTokens]);
      return result;
    } catch (error) {
      await query(`update ai_usage set requests=greatest(0,requests-1),reserved_tokens=greatest(0,reserved_tokens-$4),updated_at=now() where workspace_id=$1 and user_id=$2 and period_start=$3::date`, [workspaceId, request.auth.userId, period.toISOString(), tokenReservation]).catch(() => {});
      throw error;
    }
  });
  app.post("/v1/email/send", { preHandler: authenticate }, async (request, reply) => {
    const input = z.object({ to: z.string().email(), template: z.enum(["invitation", "comment_mention", "subscription_notice", "payment_failure", "account_deletion", "admin_alert"]), variables: z.record(z.string()).default({}), idempotencyKey: z.string().min(8).max(200).optional() }).parse(request.body);
    const idempotencyKey = input.idempotencyKey || randomUUID();
    if (input.to.toLowerCase() !== request.auth.email.toLowerCase() || input.template === "invitation") throw new ApiError(403, "EMAIL_RECIPIENT_DENIED", "This endpoint can send only account notifications to the signed-in user.");
    await query(
      `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('email.send','email',$1::jsonb,'queued',now(),$2)
       on conflict(idempotency_key) where idempotency_key is not null do nothing`,
      [JSON.stringify({ ...input, idempotencyKey, requestedBy: request.auth.userId }), `email:${request.auth.userId}:${idempotencyKey}`],
    );
    return reply.status(202).send({ queued: true, idempotencyKey });
  });

  app.post("/v1/integrations/google_drive/connect", { preHandler: authenticate }, async (request) => {
    const input = z.object({ workspaceId: z.string().uuid(), returnTo: z.string().max(1000).optional() }).parse(request.body);
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, request.auth.userId]);
    if (!membership.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required.");
    const config = googleConfiguration();
    const returnTo = input.returnTo?.startsWith("/") && !input.returnTo.startsWith("//") ? input.returnTo : "/Profile?tab=integrations";
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    await query(
      `insert into integration_oauth_states(provider,user_id,workspace_id,state_hash,pkce_verifier_ciphertext,return_to,expires_at)
       values('google_drive',$1,$2,$3,$4,$5,now()+interval '10 minutes')`,
      [request.auth.userId, input.workspaceId, createHash("sha256").update(state).digest("hex"), encryptToken(verifier, config.vaultSecret)?.toString("base64"), returnTo],
    );
    const authorization = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorization.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: "code",
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      scope: "openid email profile https://www.googleapis.com/auth/drive.file",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();
    return { url: authorization.toString() };
  });

  app.get("/v1/integrations/google_drive/callback", async (request, reply) => {
    const input = z.object({ code: z.string().optional(), state: z.string(), error: z.string().optional() }).parse(request.query);
    const config = googleConfiguration();
    const state = await transaction(async (client) => {
      const result = await client.query<{ user_id: string; workspace_id: string; return_to: string; pkce_verifier_ciphertext: string }>(
        `select user_id,workspace_id,return_to,pkce_verifier_ciphertext from integration_oauth_states
         where provider='google_drive' and state_hash=$1 and consumed_at is null and expires_at>now() for update`,
        [createHash("sha256").update(input.state).digest("hex")],
      );
      if (!result.rows[0]) throw new ApiError(401, "GOOGLE_OAUTH_STATE_INVALID", "The Google connection request expired, was already used, or is invalid.");
      await client.query(`update integration_oauth_states set consumed_at=now() where provider='google_drive' and state_hash=$1`, [createHash("sha256").update(input.state).digest("hex")]);
      return result.rows[0];
    });
    const destination = new URL(state.return_to?.startsWith("/") && !state.return_to.startsWith("//") ? state.return_to : "/Profile?tab=integrations", env.APP_URL);
    if (input.error || !input.code) {
      destination.searchParams.set("google", "cancelled");
      return reply.redirect(destination.toString());
    }
    const rawTokenPayload = await externalJson<unknown>("google_oauth", "https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, code: input.code, code_verifier: decryptToken(Buffer.from(state.pkce_verifier_ciphertext, "base64"), config.vaultSecret) || "", redirect_uri: config.redirectUri, grant_type: "authorization_code" }),
    }, { timeoutMs: 15_000, maxRetries: 0, maxResponseBytes: 256 * 1024 });
    const tokenPayload = googleTokenResponse.parse(rawTokenPayload);
    const account = z.object({ id: z.string(), email: z.string().email(), name: z.string().optional() }).parse(
      await externalJson<unknown>("google_api", "https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: `Bearer ${tokenPayload.access_token}` } }, { timeoutMs: 15_000, maxRetries: 1, maxResponseBytes: 256 * 1024 }),
    );
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [state.workspace_id, state.user_id]);
    if (!membership.rowCount) throw new ApiError(403, "GOOGLE_WORKSPACE_ACCESS_REVOKED", "Workspace access changed while Google Drive was connecting.");
    const connectionId = await transaction(async (client) => {
      const connection = await client.query<{ id: string }>(
        `insert into integration_connections(workspace_id,user_id,provider,external_account_id,display_name,status,scopes,revoked_at,verification_status,last_verification_attempt_at,last_verified_at,last_verification_error_code,permissions_summary)
         values($1,$2,'google_drive',$3,$4,'active',$5,null,'verified',now(),now(),null,$6::jsonb)
         on conflict(workspace_id,user_id,provider,external_account_id) do update set display_name=excluded.display_name,status='active',scopes=excluded.scopes,revoked_at=null,
           verification_status='verified',last_verification_attempt_at=now(),last_verified_at=now(),last_verification_error_code=null,permissions_summary=excluded.permissions_summary,updated_at=now()
         returning id`,
        [state.workspace_id, state.user_id, account.id, account.email, (tokenPayload.scope || "").split(" ").filter(Boolean), JSON.stringify({ accountEmail: account.email, access: "Files selected or created with NexBoard" })],
      );
      const id = connection.rows[0]!.id;
      await client.query(
        `insert into integration_tokens(connection_id,encrypted_access_token,encrypted_refresh_token,expires_at,key_version)
         values($1,$2,$3,now()+($4::text||' seconds')::interval,1)
         on conflict(connection_id) do update set encrypted_access_token=excluded.encrypted_access_token,
           encrypted_refresh_token=coalesce(excluded.encrypted_refresh_token,integration_tokens.encrypted_refresh_token),expires_at=excluded.expires_at,updated_at=now()`,
        [id, encryptToken(tokenPayload.access_token, config.vaultSecret), encryptToken(tokenPayload.refresh_token, config.vaultSecret), tokenPayload.expires_in || 3600],
      );
      return id;
    });
    destination.searchParams.set("google", "connected");
    destination.searchParams.set("connection", connectionId);
    return reply.redirect(destination.toString());
  });

  app.get("/v1/integrations/google_drive/connections", { preHandler: authenticate }, async (request) => {
    const connections = await query(
      `select id,workspace_id,display_name,status,scopes,created_at,updated_at,${connectionTruthColumns} from integration_connections
       where user_id=$1 and provider='google_drive' and status='active' and revoked_at is null order by updated_at desc`, [request.auth.userId],
    );
    return { connections: connections.rows };
  });

  app.post("/v1/integrations/google_drive/:connectionId/verify", { preHandler: authenticate }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string, string>).connectionId);
    try {
      const accessToken = await googleAccessToken(connectionId, request.auth.userId);
      const about = z.object({
        user: z.object({ displayName: z.string().optional(), emailAddress: z.string().email().optional() }).optional(),
        storageQuota: z.object({ limit: z.string().optional(), usage: z.string().optional() }).optional(),
      }).parse(await externalJson<unknown>("google_drive", "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress),storageQuota(limit,usage)", { headers: { Authorization: `Bearer ${accessToken}` } }, { timeoutMs: 15_000, maxRetries: 1, maxResponseBytes: 256 * 1024 }));
      const summary = { accountEmail: about.user?.emailAddress || null, accountName: about.user?.displayName || null, access: "Files selected or created with NexBoard", storageQuota: about.storageQuota || null };
      await markConnectionVerified(connectionId, summary);
      return { verified: true, permissionsSummary: summary, verifiedAt: new Date().toISOString() };
    } catch (error) {
      const state = await markConnectionVerificationFailed(connectionId, error);
      if (state.reconnect) throw new ApiError(401, "GOOGLE_RECONNECT_REQUIRED", "Reconnect Google Drive to continue.");
      throw error;
    }
  });

  app.get("/v1/integrations/google_drive/:connectionId/picker", { preHandler: authenticate }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string, string>).connectionId);
    const accessToken = await googleAccessToken(connectionId, request.auth.userId);
    return { accessToken, apiKey: requireConfigured("GOOGLE_PICKER_API_KEY", env.GOOGLE_PICKER_API_KEY), appId: env.GOOGLE_CLIENT_ID?.split("-")[0], scope: "drive.file", expiresIn: 3600 };
  });

  app.post("/v1/integrations/google_drive/:connectionId/import", { preHandler: authenticate, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (request, reply) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string, string>).connectionId);
    const input = z.object({ fileId: z.string().min(1).max(300), projectId: z.string().uuid(), mode: z.enum(["copy", "linked"]).default("copy") }).parse(request.body);
    await requireProjectRole(input.projectId, request.auth.userId, "editor");
    const connection = await query<{ workspace_id: string; external_account_id: string }>(`select workspace_id,external_account_id from integration_connections where id=$1 and user_id=$2 and provider='google_drive' and status='active'`, [connectionId, request.auth.userId]);
    if (!connection.rows[0]) throw new ApiError(404, "GOOGLE_CONNECTION_NOT_FOUND", "Google Drive connection not found.");
    const project = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null`, [input.projectId]);
    if (project.rows[0]?.workspace_id !== connection.rows[0].workspace_id) throw new ApiError(409, "GOOGLE_WORKSPACE_MISMATCH", "The Google connection belongs to a different workspace.");
    const accessToken = await googleAccessToken(connectionId, request.auth.userId);
    const encodedId = encodeURIComponent(input.fileId);
    const metadata = z.object({ id: z.string(), name: z.string(), mimeType: z.string(), modifiedTime: z.string().optional(), webViewLink: z.string().url().optional(), size: z.string().optional(), md5Checksum: z.string().optional(), version: z.string().optional() }).parse(
      await externalJson<unknown>("google_drive", `https://www.googleapis.com/drive/v3/files/${encodedId}?fields=id,name,mimeType,modifiedTime,webViewLink,size,md5Checksum,version`, { headers: { Authorization: `Bearer ${accessToken}` } }, { timeoutMs: 20_000, maxRetries: 2, maxResponseBytes: 512 * 1024 }),
    );
    const nativeExport = GOOGLE_NATIVE_EXPORTS[metadata.mimeType];
    const targetMime = nativeExport?.mimeType || metadata.mimeType;
    const filename = nativeExport && !metadata.name.toLowerCase().endsWith(`.${nativeExport.extension}`) ? `${metadata.name}.${nativeExport.extension}` : metadata.name;
    const contentUrl = nativeExport
      ? `https://www.googleapis.com/drive/v3/files/${encodedId}/export?mimeType=${encodeURIComponent(targetMime)}`
      : `https://www.googleapis.com/drive/v3/files/${encodedId}?alt=media`;
    const contentResponse = await externalFetch("google_drive", contentUrl, { headers: { Authorization: `Bearer ${accessToken}` } }, { timeoutMs: 60_000, maxRetries: 2, maxResponseBytes: env.OFFICE_MAX_FILE_BYTES });
    if (!contentResponse.ok) throw new ApiError(502, "GOOGLE_FILE_DOWNLOAD_FAILED", "Google Drive could not export that file.");
    const declaredSize = Number(contentResponse.headers.get("content-length") || metadata.size || 0);
    if (declaredSize > env.OFFICE_MAX_FILE_BYTES) throw new ApiError(413, "GOOGLE_FILE_TOO_LARGE", "The selected Drive file exceeds the configured import limit.");
    if (!contentResponse.body) throw new ApiError(502, "GOOGLE_FILE_DOWNLOAD_FAILED", "Google Drive returned an empty file stream.");
    const assetId = randomUUID();
    const uploadId = randomUUID();
    const extension = filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "bin";
    const objectKey = `workspaces/${connection.rows[0].workspace_id}/imports/google/${assetId}.${extension}`;
    const reservationBytes = await transaction(async (client) => {
      const allowance = await assertUploadAllowed({ workspaceId: connection.rows[0]!.workspace_id, mimeType: targetMime, sizeBytes: Math.max(1, declaredSize) }, client);
      const typeLimit = uploadLimitForMime(allowance.entitlements, targetMime) || env.OFFICE_MAX_FILE_BYTES;
      const remaining = allowance.storageLimit > 0 ? Math.max(0, allowance.storageLimit - allowance.used - allowance.reserved) : typeLimit;
      const reserved = declaredSize || Math.min(typeLimit, remaining, env.OFFICE_MAX_FILE_BYTES);
      if (reserved < 1) throw new ApiError(403, "STORAGE_QUOTA_EXCEEDED", "This Drive import would exceed the workspace storage allowance.");
      await client.query(
        `insert into upload_sessions(id,user_id,workspace_id,project_id,expected_size,mime_type,original_name,object_key,state,expires_at)
         values($1,$2,$3,$4,$5,$6,$7,$8,'pending',now()+interval '20 minutes')`,
        [uploadId, request.auth.userId, connection.rows[0]!.workspace_id, input.projectId, reserved, targetMime, filename, objectKey],
      );
      return reserved;
    });
    const digest = createHash("sha256");
    let streamedSize = 0;
    const measuredBody = async function* () {
      for await (const rawChunk of contentResponse.body as unknown as AsyncIterable<Uint8Array>) {
        const chunk = rawChunk instanceof Uint8Array ? rawChunk : new Uint8Array(rawChunk);
        streamedSize += chunk.byteLength;
        if (streamedSize > env.OFFICE_MAX_FILE_BYTES || streamedSize > reservationBytes) throw new ApiError(413, "GOOGLE_FILE_TOO_LARGE", "The selected Drive file exceeds the available import or storage limit.");
        digest.update(chunk);
        yield chunk;
      }
    };
    try {
      await putObjectStream(objectKey, measuredBody(), targetMime, declaredSize || undefined);
      if (streamedSize < 1) throw new ApiError(422, "GOOGLE_FILE_EMPTY", "Google Drive returned an empty file.");
      const officeKind = officeKindFor(filename, targetMime);
      const sha256 = digest.digest("hex");
      await transaction(async (client) => {
        const reservation = await client.query(`select 1 from upload_sessions where id=$1 and user_id=$2 and state='pending' and expires_at>now() for update`, [uploadId, request.auth.userId]);
        if (!reservation.rowCount) throw new ApiError(409, "UPLOAD_RESERVATION_EXPIRED", "The Drive import reservation expired. Try the import again.");
      await client.query(
        `insert into assets(id,workspace_id,owner_id,project_id,storage_provider,bucket,object_key,original_name,mime_type,size_bytes,sha256,status,metadata,upload_session_id)
         values($1,$2,$3,$4,$12,$5,$6,$7,$8,$9,$10,'processing',$11::jsonb,$13)`,
        [assetId, connection.rows[0]!.workspace_id, request.auth.userId, input.projectId, env.R2_BUCKET, objectKey, filename, targetMime, streamedSize, sha256, JSON.stringify({ sourceProvider: "google_drive", sourceFileId: metadata.id, sourceVersion: metadata.version || null, sourceModifiedTime: metadata.modifiedTime || null }), storageProvider(), uploadId],
      );
      if (officeKind) {
        await client.query(
          `insert into office_files(asset_id,workspace_id,project_id,office_kind,current_revision,source_provider,source_file_id,source_account_id,source_modified_at,source_url,last_imported_at,source_link_state,status)
           values($1,$2,$3,$4,1,'google_drive',$5,$6,$7,$8,now(),$9,'processing')`,
          [assetId, connection.rows[0]!.workspace_id, input.projectId, officeKind, metadata.id, connection.rows[0]!.external_account_id, metadata.modifiedTime || null, metadata.webViewLink || null, input.mode],
        );
        await client.query(
          `insert into office_file_revisions(asset_id,revision,object_key,mime_type,size_bytes,sha256,author_id,source,source_revision,change_summary)
           values($1,1,$2,$3,$4,$5,$6,'google_drive',$7,'Imported from Google Drive')`,
          [assetId, objectKey, targetMime, streamedSize, sha256, request.auth.userId, metadata.version || metadata.modifiedTime || null],
        );
      }
      await client.query(
        `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('asset.process','asset',$1::jsonb,'queued',now(),$2)
         on conflict(idempotency_key) where idempotency_key is not null do nothing`,
        [JSON.stringify({ assetId }), `asset-process:${assetId}`],
      );
        await client.query(`update upload_sessions set expected_size=$2,state='completed',completed_at=now(),updated_at=now() where id=$1`, [uploadId, streamedSize]);
      });
      const fileUrl = await createAccessUrl(objectKey);
      return reply.status(201).send({
        asset: { id: assetId, asset_id: assetId, original_name: filename, mime_type: targetMime, size_bytes: streamedSize, status: "processing", file_url: fileUrl },
        office: officeKind ? { kind: officeKind, sourceProvider: "google_drive", sourceFileId: metadata.id, sourceModifiedTime: metadata.modifiedTime, sourceUrl: metadata.webViewLink, sourceLinkState: input.mode } : null,
      });
    } catch (error) {
      await query(`update upload_sessions set state='failed',reservation_released_at=now(),updated_at=now() where id=$1 and state='pending'`, [uploadId]).catch(() => {});
      await deleteObject(objectKey).catch(() => {});
      throw error;
    }
  });

  app.delete("/v1/integrations/google_drive/:connectionId", { preHandler: authenticate }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string, string>).connectionId);
    const accessToken = await googleAccessToken(connectionId, request.auth.userId).catch(() => null);
    if (accessToken) await externalFetch("google_oauth", `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } }, { timeoutMs: 10_000, maxRetries: 0 }).catch(() => {});
    const result = await query(`update integration_connections set status='revoked',revoked_at=now(),updated_at=now() where id=$1 and user_id=$2 returning id`, [connectionId, request.auth.userId]);
    if (!result.rowCount) throw new ApiError(404, "GOOGLE_CONNECTION_NOT_FOUND", "Google Drive connection not found.");
    await query(`delete from integration_tokens where connection_id=$1`, [connectionId]);
    return { disconnected: true, importedFilesRetained: true };
  });

  app.post("/v1/integrations/clickup/connect", { preHandler: authenticate }, async (request) => {
    const input = z.object({ workspaceId: z.string().uuid(), returnTo: z.string().max(1000).optional() }).strict().parse(request.body);
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, request.auth.userId]);
    if (!membership.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required.");
    const config = clickupConfiguration();
    const state = randomBytes(32).toString("base64url");
    const returnTo = input.returnTo?.startsWith("/") && !input.returnTo.startsWith("//") ? input.returnTo : "/Profile?tab=integrations";
    await query(
      `insert into integration_oauth_states(provider,user_id,workspace_id,state_hash,pkce_verifier_ciphertext,return_to,expires_at)
       values('clickup',$1,$2,$3,$4,$5,now()+interval '10 minutes')`,
      [request.auth.userId, input.workspaceId, createHash("sha256").update(state).digest("hex"), encryptToken(state, config.vaultSecret)?.toString("base64"), returnTo],
    );
    const authorization = new URL("https://app.clickup.com/api");
    authorization.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, state }).toString();
    return { url: authorization.toString() };
  });

  app.get("/v1/integrations/clickup/callback", async (request, reply) => {
    const input = z.object({ code: z.string().optional(), state: z.string(), error: z.string().optional() }).parse(request.query);
    const config = clickupConfiguration();
    const oauthState = await transaction(async (client) => {
      const result = await client.query<{ user_id: string; workspace_id: string; return_to: string }>(
        `select user_id,workspace_id,return_to from integration_oauth_states where provider='clickup' and state_hash=$1
         and consumed_at is null and expires_at>now() for update`, [createHash("sha256").update(input.state).digest("hex")],
      );
      if (!result.rows[0]) throw new ApiError(401, "CLICKUP_OAUTH_STATE_INVALID", "The ClickUp connection request expired, was already used, or is invalid.");
      await client.query(`update integration_oauth_states set consumed_at=now() where provider='clickup' and state_hash=$1`, [createHash("sha256").update(input.state).digest("hex")]);
      return result.rows[0];
    });
    const destination = new URL(oauthState.return_to?.startsWith("/") && !oauthState.return_to.startsWith("//") ? oauthState.return_to : "/Profile?tab=integrations", env.APP_URL);
    if (input.error || !input.code) { destination.searchParams.set("clickup", "cancelled"); return reply.redirect(destination.toString()); }
    const tokenPayload = z.object({ access_token: z.string() }).parse(await externalJson<unknown>("clickup_oauth", "https://api.clickup.com/api/v2/oauth/token", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, code: input.code }),
    }, { timeoutMs: 15_000, maxRetries: 0, maxResponseBytes: 256 * 1024 }));
    const account = z.object({ user: z.object({ id: z.union([z.string(),z.number()]), username: z.string().optional(), email: z.string().email().optional() }) }).parse(await clickupJson<unknown>(tokenPayload.access_token, "/user"));
    const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [oauthState.workspace_id, oauthState.user_id]);
    if (!membership.rowCount) throw new ApiError(403, "CLICKUP_WORKSPACE_ACCESS_REVOKED", "Workspace access changed while ClickUp was connecting.");
    const connectionId = await transaction(async (client) => {
      const connection = await client.query<{ id: string }>(
        `insert into integration_connections(workspace_id,user_id,provider,external_account_id,display_name,status,scopes,revoked_at,verification_status,last_verification_attempt_at,last_verified_at,last_verification_error_code,permissions_summary)
         values($1,$2,'clickup',$3,$4,'active',array['tasks:read','tasks:write'],null,'verified',now(),now(),null,$5::jsonb)
         on conflict(workspace_id,user_id,provider,external_account_id) do update set display_name=excluded.display_name,status='active',scopes=excluded.scopes,revoked_at=null,
           verification_status='verified',last_verification_attempt_at=now(),last_verified_at=now(),last_verification_error_code=null,permissions_summary=excluded.permissions_summary,updated_at=now() returning id`,
        [oauthState.workspace_id, oauthState.user_id, String(account.user.id), account.user.email || account.user.username || "ClickUp account", JSON.stringify({ accountEmail: account.user.email || null, access: "Tasks, comments, time entries, and attachments" })],
      );
      const id = connection.rows[0]!.id;
      await client.query(`insert into integration_tokens(connection_id,encrypted_access_token,key_version) values($1,$2,1)
        on conflict(connection_id) do update set encrypted_access_token=excluded.encrypted_access_token,expires_at=null,updated_at=now()`, [id, encryptToken(tokenPayload.access_token, config.vaultSecret)]);
      return id;
    });
    destination.searchParams.set("clickup", "connected"); destination.searchParams.set("connection", connectionId);
    return reply.redirect(destination.toString());
  });

  app.get("/v1/integrations/clickup/connections", { preHandler: authenticate }, async (request) => {
    const input = z.object({ workspaceId: z.string().uuid().optional() }).parse(request.query || {});
    const result = await query(`select id,workspace_id,external_account_id,display_name,scopes,status,created_at,updated_at,${connectionTruthColumns} from integration_connections
      where user_id=$1 and provider='clickup' and status='active' and ($2::uuid is null or workspace_id=$2) order by updated_at desc`, [request.auth.userId, input.workspaceId || null]);
    return { connections: result.rows };
  });

  app.post("/v1/integrations/clickup/:connectionId/verify", { preHandler: authenticate }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string,string>).connectionId);
    try {
      const token = await clickupAccessToken(connectionId, request.auth.userId);
      const [account, teams] = await Promise.all([
        clickupJson<any>(token, "/user"),
        clickupJson<any>(token, "/team"),
      ]);
      const summary = {
        accountEmail: account?.user?.email || null,
        accountName: account?.user?.username || null,
        access: "Tasks, comments, time entries, and attachments",
        authorizedWorkspaces: (Array.isArray(teams?.teams) ? teams.teams : []).slice(0, 50).map((team: any) => ({ id: String(team.id), name: String(team.name || "Workspace") })),
      };
      await markConnectionVerified(connectionId, summary);
      return { verified: true, permissionsSummary: summary, verifiedAt: new Date().toISOString() };
    } catch (error) {
      const state = await markConnectionVerificationFailed(connectionId, error);
      if (state.reconnect) throw new ApiError(401, "CLICKUP_RECONNECT_REQUIRED", "Reconnect ClickUp to continue.");
      throw error;
    }
  });

  app.get("/v1/integrations/clickup/:connectionId/targets", { preHandler: authenticate }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string,string>).connectionId);
    const token = await clickupAccessToken(connectionId, request.auth.userId);
    const teams = z.object({ teams: z.array(z.record(z.unknown())).max(50) }).parse(await clickupJson<unknown>(token, "/team")).teams;
    const workspaces = [];
    for (const team of teams.slice(0,20)) {
      const teamId = String(team.id || ""); if (!teamId) continue;
      const spacesPayload = z.object({ spaces: z.array(z.record(z.unknown())).max(200) }).parse(await clickupJson<unknown>(token, `/team/${encodeURIComponent(teamId)}/space?archived=false`));
      const spaces = [];
      for (const space of spacesPayload.spaces.slice(0,50)) {
        const spaceId = String(space.id || ""); if (!spaceId) continue;
        const [foldersPayload, folderlessPayload] = await Promise.all([
          clickupJson<any>(token, `/space/${encodeURIComponent(spaceId)}/folder?archived=false`).catch(() => ({ folders: [] })),
          clickupJson<any>(token, `/space/${encodeURIComponent(spaceId)}/list?archived=false`).catch(() => ({ lists: [] })),
        ]);
        const lists = [...(Array.isArray(folderlessPayload.lists) ? folderlessPayload.lists : [])];
        for (const folder of (Array.isArray(foldersPayload.folders) ? foldersPayload.folders : []).slice(0,100)) lists.push(...(Array.isArray(folder.lists) ? folder.lists : []));
        spaces.push({ id: spaceId, name: String(space.name || "Space"), lists: lists.slice(0,500).map((list: any) => ({ id: String(list.id), name: String(list.name || "List") })) });
      }
      workspaces.push({ id: teamId, name: String(team.name || "ClickUp Workspace"), spaces });
    }
    return { workspaces };
  });

  app.post("/v1/integrations/clickup/:connectionId/actions", { preHandler: authenticate, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string,string>).connectionId);
    const input = z.object({ action: z.enum(["listTasks","setStatus","startTimer","stopTimer","comment","attachAsset"]), input: z.record(z.unknown()).default({}) }).strict().parse(request.body);
    const token = await clickupAccessToken(connectionId, request.auth.userId);
    if (input.action === "listTasks") {
      const { listId } = z.object({ listId: z.string().min(1).max(100) }).parse(input.input);
      const result = z.object({ tasks: z.array(z.record(z.unknown())).max(500) }).parse(await clickupJson<unknown>(token, `/list/${encodeURIComponent(listId)}/task?include_closed=true&page=0`));
      return { tasks: result.tasks.map((task: any) => ({ id: String(task.id), name: String(task.name || "Task"), url: String(task.url || ""), status: String(task.status?.status || "Open"), statusColor: String(task.status?.color || "#64748b"), statusType: String(task.status?.type || "open"), priority: task.priority?.priority || null, dueDate: task.due_date || null, assignees: (Array.isArray(task.assignees) ? task.assignees : []).map((person: any) => ({ id: String(person.id), name: String(person.username || person.email || "Member"), initials: String(person.initials || "?"), color: person.color || "#8b5cf6" })) })) };
    }
    if (input.action === "setStatus") {
      const { taskId, status } = z.object({ taskId: z.string().min(1).max(100), status: z.string().min(1).max(100) }).parse(input.input);
      return { task: await clickupJson<unknown>(token, `/task/${encodeURIComponent(taskId)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }) };
    }
    if (input.action === "startTimer") {
      const { teamId, taskId } = z.object({ teamId: z.string().min(1).max(100), taskId: z.string().min(1).max(100) }).parse(input.input);
      return { timer: await clickupJson<unknown>(token, `/team/${encodeURIComponent(teamId)}/time_entries/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tid: taskId }) }) };
    }
    if (input.action === "stopTimer") {
      const { teamId } = z.object({ teamId: z.string().min(1).max(100) }).parse(input.input);
      return { timer: await clickupJson<unknown>(token, `/team/${encodeURIComponent(teamId)}/time_entries/stop`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }) };
    }
    if (input.action === "comment") {
      const { taskId, text } = z.object({ taskId: z.string().min(1).max(100), text: z.string().trim().min(1).max(10_000) }).parse(input.input);
      return { comment: await clickupJson<unknown>(token, `/task/${encodeURIComponent(taskId)}/comment`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ comment_text: text, notify_all: false }) }) };
    }
    const { taskId, assetId } = z.object({ taskId: z.string().min(1).max(100), assetId: z.string().uuid() }).parse(input.input);
    const asset = await query<{ object_key: string; original_name: string; mime_type: string; workspace_id: string }>(`select a.object_key,a.original_name,a.mime_type,a.workspace_id from assets a join integration_connections c on c.id=$2 and c.workspace_id=a.workspace_id where a.id=$1 and a.owner_id=$3 and a.status='ready' and a.deleted_at is null`, [assetId, connectionId, request.auth.userId]);
    if (!asset.rows[0]) throw new ApiError(404, "CLICKUP_ATTACHMENT_NOT_FOUND", "The attachment is unavailable in this workspace.");
    const bytes = await readObjectBytes(asset.rows[0].object_key, 25 * 1024 * 1024);
    const form = new FormData(); form.append("attachment", new Blob([bytes], { type: asset.rows[0].mime_type }), asset.rows[0].original_name);
    const response = await externalFetch("clickup", `https://api.clickup.com/api/v2/task/${encodeURIComponent(taskId)}/attachment`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form }, { timeoutMs: 60_000, maxRetries: 0, maxResponseBytes: 2 * 1024 * 1024 });
    if (!response.ok) throw new ApiError(502, "CLICKUP_ATTACHMENT_FAILED", "ClickUp did not accept the attachment.");
    return { attachment: await response.json() };
  });

  app.delete("/v1/integrations/clickup/:connectionId", { preHandler: authenticate }, async (request) => {
    const connectionId = z.string().uuid().parse((request.params as Record<string,string>).connectionId);
    const result = await query(`update integration_connections set status='revoked',revoked_at=now(),updated_at=now() where id=$1 and user_id=$2 and provider='clickup' returning id`, [connectionId, request.auth.userId]);
    if (!result.rowCount) throw new ApiError(404, "CLICKUP_CONNECTION_NOT_FOUND", "ClickUp connection not found.");
    await query(`delete from integration_tokens where connection_id=$1`, [connectionId]);
    return { disconnected: true };
  });
}
