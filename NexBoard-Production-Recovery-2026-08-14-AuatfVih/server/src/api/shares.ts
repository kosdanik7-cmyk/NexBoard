import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { env } from "../config.js";
import { query, transaction } from "../database/pool.js";
import { authenticate } from "../middleware/auth.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { hydratePublicAssetUrls, frontendObject } from "./projects.js";
import { workspaceEntitlements } from "../storage/entitlements.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";
import { broadcastProjectEvent } from "../sync/realtime.js";
import {
  accessCodeDigest,
  decryptShareSecret,
  encryptShareSecret,
  generateAccessCode,
  generateShareToken,
  normalizeAccessCode,
  tokenHash,
  verifyAccessCode,
} from "../sharing/secrets.js";

const GUEST_COOKIE = "nb_guest";
const permissionRank = { view: 1, comment: 2, review: 3, approval: 4 } as const;
type SharePermission = keyof typeof permissionRank;

type ShareRow = {
  id: string;
  project_id: string;
  workspace_id: string;
  project_name: string;
  project_revision: string | number;
  board_theme: Record<string, unknown>;
  token_hash: string;
  token_ciphertext: string;
  enabled: boolean;
  permission: SharePermission;
  access_version: string | number;
  code_hash: string | null;
  code_salt: string | null;
  code_ciphertext: string | null;
  code_regenerated_at: string | null;
  expires_at: string | null;
  visitor_limit: number | null;
  visit_count: number;
  allowed_email_domains: string[];
  request_guest_identity: boolean;
  disclose_title_before_auth: boolean;
  allow_download: boolean;
  allow_copy: boolean;
  allow_print: boolean;
  presentation_only: boolean;
  contact_owner_message: string;
  portal_branding: Record<string, unknown>;
  review_settings: Record<string, unknown>;
  updated_at: string;
  revoked_at: string | null;
};

type GuestGrant = ShareRow & {
  grant_id: string;
  grant_permission: SharePermission;
  guest_name: string | null;
  guest_email: string | null;
};

const shareJoin = `select s.*,p.workspace_id,p.name project_name,p.revision project_revision,p.board_theme
  from project_shares s join projects p on p.id=s.project_id and p.deleted_at is null`;

const optionalDate = z.union([z.string().datetime({ offset: true }), z.null()]).optional();
export const shareConfigurationSchema = z.object({
  permission: z.enum(["view", "comment", "review", "approval"]).default("view"),
  protectWithCode: z.boolean().default(false),
  expiresAt: optionalDate,
  visitorLimit: z.number().int().positive().max(1_000_000).nullable().default(null),
  allowedEmailDomains: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)).max(20).default([]),
  requestGuestIdentity: z.boolean().default(false),
  discloseTitleBeforeAuth: z.boolean().default(false),
  allowDownload: z.boolean().default(false),
  allowCopy: z.boolean().default(false),
  allowPrint: z.boolean().default(false),
  presentationOnly: z.boolean().default(false),
  contactOwnerMessage: z.string().trim().max(500).default(""),
  portalBranding: z.record(z.unknown()).default({}),
  reviewSettings: z.record(z.unknown()).default({}),
}).strict();

export type ShareConfigurationInput = z.infer<typeof shareConfigurationSchema>;
export type ShareConfigurationPatch = Partial<ShareConfigurationInput>;
export type AdminShareDto = {
  enabled: boolean;
  visibility?: "private";
  id?: string;
  url?: string | null;
  permission?: SharePermission;
  protected?: boolean;
  code?: string | null;
  codeRegeneratedAt?: string | null;
  accessVersion?: string;
  expiresAt?: string | null;
  visitorLimit?: number | null;
  visitCount?: number;
  allowedEmailDomains?: string[];
  requestGuestIdentity?: boolean;
  discloseTitleBeforeAuth?: boolean;
  allowDownload?: boolean;
  allowCopy?: boolean;
  allowPrint?: boolean;
  presentationOnly?: boolean;
  contactOwnerMessage?: string;
  portalBranding?: Record<string, string>;
  reviewSettings?: Record<string, unknown>;
  updatedAt?: string;
};

function safePortalBranding(value: Record<string, unknown>) {
  const result: Record<string, string> = {};
  if (typeof value.accentColor === "string" && /^#[0-9a-f]{6}$/i.test(value.accentColor)) result.accentColor = value.accentColor;
  if (typeof value.welcomeMessage === "string") result.welcomeMessage = value.welcomeMessage.slice(0, 500);
  if (typeof value.logoUrl === "string" && /^https:\/\//.test(value.logoUrl)) result.logoUrl = value.logoUrl.slice(0, 2_000);
  if (typeof value.coverUrl === "string" && /^https:\/\//.test(value.coverUrl)) result.coverUrl = value.coverUrl.slice(0, 2_000);
  return result;
}

function shareUrl(token: string) {
  return `${env.APP_URL.replace(/\/$/, "")}/share/${encodeURIComponent(token)}`;
}

function assertActiveShare(share: ShareRow) {
  if (!share.enabled || share.revoked_at) throw new ApiError(404, "SHARE_UNAVAILABLE", "This shared board is unavailable.");
  if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) throw new ApiError(410, "SHARE_EXPIRED", "This shared link has expired.");
  if (share.visitor_limit != null && Number(share.visit_count) >= Number(share.visitor_limit)) throw new ApiError(410, "SHARE_VISITOR_LIMIT", "This shared link is no longer accepting visitors.");
}

function clientFingerprint(request: FastifyRequest) {
  const seed = env.SHARE_SECRET_ENCRYPTION_KEY || env.INTEGRATION_TOKEN_ENCRYPTION_KEY || env.SUPABASE_SECRET_KEY;
  return {
    ipHash: createHash("sha256").update(`${seed}:ip:${request.ip}`).digest("hex"),
    userAgentHash: createHash("sha256").update(`${seed}:ua:${String(request.headers["user-agent"] || "")}`).digest("hex"),
  };
}

function setGuestCookie(reply: FastifyReply, grantToken: string, expiresAt: Date) {
  reply.setCookie(GUEST_COOKIE, grantToken, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

function clearGuestCookie(reply: FastifyReply) {
  reply.clearCookie(GUEST_COOKIE, { path: "/", httpOnly: true, secure: env.isProduction, sameSite: "lax" });
}

async function loadShareByToken(token: string, client?: PoolClient, lock = false) {
  const sql = `${shareJoin} where s.token_hash=$1 ${lock ? "for update of s" : ""}`;
  const result = client ? await client.query<ShareRow>(sql, [tokenHash(token)]) : await query<ShareRow>(sql, [tokenHash(token)]);
  return result.rows[0] || null;
}

async function loadGrant(request: FastifyRequest, token: string, minimum: SharePermission = "view") {
  const rawGrant = request.cookies[GUEST_COOKIE];
  if (!rawGrant || rawGrant.length < 24) throw new ApiError(401, "GUEST_ACCESS_REQUIRED", "Enter the access code to continue.");
  const result = await query<GuestGrant>(
    `select s.*,p.workspace_id,p.name project_name,p.revision project_revision,p.board_theme,
       g.id grant_id,g.permission grant_permission,g.guest_name,g.guest_email
     from project_shares s join projects p on p.id=s.project_id and p.deleted_at is null
     join guest_access_grants g on g.share_id=s.id and g.grant_token_hash=$2 and g.revoked_at is null
       and g.expires_at>now() and g.access_version=s.access_version
     where s.token_hash=$1 and s.enabled=true and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())`,
    [tokenHash(token), tokenHash(rawGrant)],
  );
  const grant = result.rows[0] || null;
  if (!grant || permissionRank[grant.grant_permission] < permissionRank[minimum]) throw new ApiError(401, "GUEST_ACCESS_REVOKED", "Guest access has expired or was revoked.");
  await query(`update guest_access_grants set last_seen_at=now() where id=$1`, [grant.grant_id]);
  return grant;
}

export function publicShareStatusDto(share: ShareRow) {
  return {
    state: "available",
    requiresCode: Boolean(share.code_hash),
    requestGuestIdentity: share.request_guest_identity,
    title: share.disclose_title_before_auth ? share.project_name : null,
    collaborationMessage: "A secure NexBoard guest workspace",
    permission: share.permission,
    expiresAt: share.expires_at,
    portalBranding: safePortalBranding(share.portal_branding || {}),
    contactOwnerMessage: share.contact_owner_message || "",
  };
}

async function publicBoardDto(grant: GuestGrant) {
  const entitlements = await workspaceEntitlements(grant.workspace_id);
  const boardTheme = structuredClone(grant.board_theme || {});
  if (entitlements.watermark_branding !== true) delete boardTheme.watermark;
  const objects = await query(
    `select * from canvas_objects where project_id=$1 and deleted_at is null and hidden=false
       and private_to_user_id is null order by z_index,id`,
    [grant.project_id],
  );
  const comments = permissionRank[grant.grant_permission] >= permissionRank.comment
    ? await query(
      `select gc.id,gc.object_id,gc.parent_id,gc.body,gc.position,gc.resolved,gc.created_at,
        coalesce(g.guest_name,'Guest reviewer') author_name
       from guest_comments gc join guest_access_grants g on g.id=gc.grant_id
       where gc.project_id=$1 and gc.share_id=$2 and gc.deleted_at is null order by gc.created_at`,
      [grant.project_id, grant.id],
    ) : { rows: [] };
  const reviews = permissionRank[grant.grant_permission] >= permissionRank.review
    ? await query(`select status,message,checklist,review_version,created_at,updated_at from guest_reviews where project_id=$1 and share_id=$2 and grant_id=$3 order by review_version desc limit 1`, [grant.project_id, grant.id, grant.grant_id])
    : { rows: [] };
  return {
    project: {
      id: grant.project_id,
      name: grant.project_name,
      boardTheme,
      revision: String(grant.project_revision),
    },
    objects: await hydratePublicAssetUrls(grant.project_id, objects.rows.map(frontendObject)),
    guest: {
      permission: grant.grant_permission,
      presentationOnly: grant.presentation_only,
      controls: { download: grant.allow_download, copy: grant.allow_copy, print: grant.allow_print },
      portalBranding: safePortalBranding(grant.portal_branding || {}),
      reviewSettings: grant.review_settings || {},
    },
    comments: comments.rows,
    review: reviews.rows[0] || null,
  };
}

function adminShareDto(share: ShareRow | null, revealCode = false): AdminShareDto {
  if (!share) return { enabled: false, visibility: "private" };
  let token: string | null = null;
  if (share.token_ciphertext) {
    try { token = decryptShareSecret(share.token_ciphertext); } catch { token = null; }
  }
  let code: string | null = null;
  if (revealCode && share.code_ciphertext) code = decryptShareSecret(share.code_ciphertext);
  return {
    enabled: share.enabled && !share.revoked_at,
    id: share.id,
    url: token ? shareUrl(token) : null,
    permission: share.permission,
    protected: Boolean(share.code_hash),
    code,
    codeRegeneratedAt: share.code_regenerated_at,
    accessVersion: String(share.access_version),
    expiresAt: share.expires_at,
    visitorLimit: share.visitor_limit,
    visitCount: Number(share.visit_count),
    allowedEmailDomains: share.allowed_email_domains || [],
    requestGuestIdentity: share.request_guest_identity,
    discloseTitleBeforeAuth: share.disclose_title_before_auth,
    allowDownload: share.allow_download,
    allowCopy: share.allow_copy,
    allowPrint: share.allow_print,
    presentationOnly: share.presentation_only,
    contactOwnerMessage: share.contact_owner_message,
    portalBranding: safePortalBranding(share.portal_branding || {}),
    reviewSettings: share.review_settings || {},
    updatedAt: share.updated_at,
  };
}

async function assertShareEntitlements(projectId: string, permission: SharePermission, portalBranding: Record<string, unknown>) {
  const project = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 and deleted_at is null`, [projectId]);
  if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
  const entitlements = await workspaceEntitlements(project.rows[0].workspace_id);
  if (permission !== "view" && !entitlements.guest_review) throw new ApiError(403, "GUEST_REVIEW_UPGRADE_REQUIRED", "Comment and review links require NexBoard Pro or Ultra.");
  if (Object.keys(safePortalBranding(portalBranding)).length && !entitlements.public_portal) throw new ApiError(403, "CLIENT_PORTAL_UPGRADE_REQUIRED", "Custom client portal branding is not included in this plan.");
}

export async function shareRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/projects/:projectId/share", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    const result = await query<ShareRow>(`${shareJoin} where s.project_id=$1`, [projectId]);
    return { share: adminShareDto(result.rows[0] || null) };
  });

  app.put("/v1/projects/:projectId/share", async (request, reply) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    const input = shareConfigurationSchema.parse(request.body);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    await assertShareEntitlements(projectId, input.permission, input.portalBranding);
    const created = await transaction(async (client) => {
      const project = await client.query<{ visibility: string }>(`select visibility from projects where id=$1 and deleted_at is null for update`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      const existing = await client.query<ShareRow>(`${shareJoin} where s.project_id=$1 for update of s`, [projectId]);
      const current = existing.rows[0];
      const rawToken = current?.token_ciphertext ? decryptShareSecret(current.token_ciphertext) : generateShareToken();
      let code: string | null = null;
      let codeHash = current?.code_hash || null;
      let codeSalt = current?.code_salt || null;
      let codeCiphertext = current?.code_ciphertext || null;
      let codeRegeneratedAt = current?.code_regenerated_at || null;
      if (input.protectWithCode && !codeHash) {
        code = generateAccessCode();
        const digest = accessCodeDigest(code);
        codeHash = digest.digest;
        codeSalt = digest.salt;
        codeCiphertext = encryptShareSecret(code);
        codeRegeneratedAt = new Date().toISOString();
      } else if (!input.protectWithCode) {
        codeHash = null; codeSalt = null; codeCiphertext = null; codeRegeneratedAt = null;
      }
      const sameDomains = (current?.allowed_email_domains || []).slice().sort().join("|") === input.allowedEmailDomains.slice().sort().join("|");
      const sameExpiry = (current?.expires_at ? new Date(current.expires_at).toISOString() : null) === (input.expiresAt ? new Date(input.expiresAt).toISOString() : null);
      const revokeSessions = Boolean(current && (
        current.permission !== input.permission || Boolean(current.code_hash) !== input.protectWithCode ||
        !sameExpiry || Number(current.visitor_limit || 0) !== Number(input.visitorLimit || 0) ||
        !sameDomains || current.request_guest_identity !== input.requestGuestIdentity
      ));
      const values = [projectId, tokenHash(rawToken), encryptShareSecret(rawToken), input.permission, codeHash, codeSalt, codeCiphertext,
        codeRegeneratedAt, input.expiresAt ?? null, input.visitorLimit, input.allowedEmailDomains, input.requestGuestIdentity,
        input.discloseTitleBeforeAuth, input.allowDownload, input.allowCopy, input.allowPrint, input.presentationOnly,
        input.contactOwnerMessage, JSON.stringify(safePortalBranding(input.portalBranding)), JSON.stringify(input.reviewSettings), request.auth.userId, revokeSessions];
      const saved = await client.query<ShareRow>(
        `insert into project_shares(project_id,token_hash,token_ciphertext,permission,code_hash,code_salt,code_ciphertext,code_regenerated_at,
          expires_at,visitor_limit,allowed_email_domains,request_guest_identity,disclose_title_before_auth,allow_download,allow_copy,allow_print,
          presentation_only,contact_owner_message,portal_branding,review_settings,created_by,updated_by)
         values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20::jsonb,$21,$21)
         on conflict(project_id) do update set token_hash=excluded.token_hash,token_ciphertext=excluded.token_ciphertext,enabled=true,revoked_at=null,
          permission=excluded.permission,code_hash=excluded.code_hash,code_salt=excluded.code_salt,code_ciphertext=excluded.code_ciphertext,
          code_regenerated_at=excluded.code_regenerated_at,expires_at=excluded.expires_at,visitor_limit=excluded.visitor_limit,
          allowed_email_domains=excluded.allowed_email_domains,request_guest_identity=excluded.request_guest_identity,
          disclose_title_before_auth=excluded.disclose_title_before_auth,allow_download=excluded.allow_download,allow_copy=excluded.allow_copy,
          allow_print=excluded.allow_print,presentation_only=excluded.presentation_only,contact_owner_message=excluded.contact_owner_message,
          portal_branding=excluded.portal_branding,review_settings=excluded.review_settings,updated_by=excluded.updated_by,
          access_version=case when $22 then project_shares.access_version+1 else project_shares.access_version end,updated_at=now()
         returning *`, values,
      );
      const savedShare = saved.rows[0];
      if (!savedShare) throw new ApiError(500, "SHARE_SAVE_FAILED", "The share configuration could not be saved.");
      if (revokeSessions) await client.query(`update guest_access_grants set revoked_at=now() where share_id=$1 and revoked_at is null`, [savedShare.id]);
      await client.query(`update projects set public_share_enabled=true,updated_at=now() where id=$1`, [projectId]);
      return { share: savedShare, code };
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.share.configure", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip, after: { permission: input.permission, protected: input.protectWithCode } });
    void broadcastProjectEvent(projectId, "share.access.changed", { accessVersion: String(created.share.access_version), enabled: true });
    return reply.status(200).send({ share: { ...adminShareDto(created.share), code: created.code } });
  });

  app.delete("/v1/projects/:projectId/share", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    await transaction(async (client) => {
      const share = await client.query<{ id: string }>(`update project_shares set enabled=false,revoked_at=now(),access_version=access_version+1,updated_by=$2,updated_at=now() where project_id=$1 returning id`, [projectId, request.auth.userId]);
      if (share.rows[0]) await client.query(`update guest_access_grants set revoked_at=now() where share_id=$1 and revoked_at is null`, [share.rows[0].id]);
      await client.query(`update projects set public_share_enabled=false,updated_at=now() where id=$1`, [projectId]);
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.share.revoke", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    void broadcastProjectEvent(projectId, "share.access.changed", { enabled: false });
    return { revoked: true };
  });

  app.post("/v1/projects/:projectId/share/token/rotate", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    const rawToken = generateShareToken();
    const result = await transaction(async (client) => {
      const share = await client.query<ShareRow>(
        `update project_shares set token_hash=$2,token_ciphertext=$3,access_version=access_version+1,updated_by=$4,updated_at=now()
         where project_id=$1 and enabled=true and revoked_at is null returning *`,
        [projectId, tokenHash(rawToken), encryptShareSecret(rawToken), request.auth.userId],
      );
      if (!share.rows[0]) throw new ApiError(404, "SHARE_NOT_FOUND", "Enable link sharing before rotating the link.");
      await client.query(`update guest_access_grants set revoked_at=now() where share_id=$1 and revoked_at is null`, [share.rows[0].id]);
      return share.rows[0];
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.share.token_rotate", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    void broadcastProjectEvent(projectId, "share.access.changed", { accessVersion: String(result.access_version), tokenRotated: true });
    return { share: adminShareDto(result) };
  });

  app.post("/v1/projects/:projectId/share/code/regenerate", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    const code = generateAccessCode();
    const digest = accessCodeDigest(code);
    const result = await transaction(async (client) => {
      const share = await client.query<ShareRow>(
        `update project_shares set code_hash=$2,code_salt=$3,code_ciphertext=$4,code_regenerated_at=now(),
          access_version=access_version+1,updated_by=$5,updated_at=now()
         where project_id=$1 and enabled=true and revoked_at is null returning *`,
        [projectId, digest.digest, digest.salt, encryptShareSecret(code), request.auth.userId],
      );
      if (!share.rows[0]) throw new ApiError(404, "SHARE_NOT_FOUND", "Enable link sharing before creating an access code.");
      await client.query(`update guest_access_grants set revoked_at=now() where share_id=$1 and revoked_at is null`, [share.rows[0].id]);
      return share.rows[0];
    });
    await writeAudit({ actorId: request.auth.userId, action: "project.share.code_regenerate", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    void broadcastProjectEvent(projectId, "share.access.changed", { accessVersion: String(result.access_version), codeRegenerated: true });
    return { share: { ...adminShareDto(result), code } };
  });

  app.post("/v1/projects/:projectId/share/code/reveal", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    z.object({ confirmation: z.literal("REVEAL") }).strict().parse(request.body);
    await requireProjectRole(projectId, request.auth.userId, "admin");
    if (request.auth.aal !== "aal2") throw new ApiError(403, "AAL2_REQUIRED", "Confirm your identity with multi-factor authentication before revealing the access code.");
    const result = await query<ShareRow>(`${shareJoin} where s.project_id=$1 and s.enabled=true and s.revoked_at is null`, [projectId]);
    if (!result.rows[0]?.code_ciphertext) throw new ApiError(404, "SHARE_CODE_NOT_FOUND", "This share link does not have an access code.");
    await writeAudit({ actorId: request.auth.userId, action: "project.share.code_reveal", targetType: "project", targetId: projectId, requestId: request.id, ip: request.ip });
    return { share: adminShareDto(result.rows[0], true) };
  });
}

export async function publicShareRoutes(app: FastifyInstance) {
  app.get("/v1/public/shares/:token", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (request) => {
    const token = z.string().min(24).max(200).parse((request.params as Record<string, string>).token);
    const share = await loadShareByToken(token);
    if (!share) throw new ApiError(404, "SHARE_UNAVAILABLE", "This shared board is unavailable.");
    assertActiveShare(share);
    return { share: publicShareStatusDto(share) };
  });

  app.post("/v1/public/shares/:token/session", { config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (request, reply) => {
    const token = z.string().min(24).max(200).parse((request.params as Record<string, string>).token);
    const input = z.object({ code: z.string().max(32).optional(), guestName: z.string().trim().max(120).optional(), guestEmail: z.string().email().optional() }).strict().parse(request.body || {});
    const fingerprint = clientFingerprint(request);
    const initialShare = await loadShareByToken(token);
    if (!initialShare) throw new ApiError(404, "SHARE_UNAVAILABLE", "This shared board is unavailable.");
    assertActiveShare(initialShare);
    if (initialShare.request_guest_identity && !input.guestName) throw new ApiError(400, "GUEST_NAME_REQUIRED", "Enter your name to continue.");
    if (initialShare.allowed_email_domains?.length) {
      const domain = input.guestEmail?.toLowerCase().split("@")[1] || "";
      if (!domain || !initialShare.allowed_email_domains.includes(domain)) throw new ApiError(403, "GUEST_ACCESS_DENIED", "The access details were not accepted.");
    }
    if (initialShare.code_hash && initialShare.code_salt) {
      const attempts = await query<{ failures: string; last_failure: string | null }>(
        `select count(*) filter(where succeeded=false and created_at>greatest(now()-interval '15 minutes',
           coalesce((select max(created_at) from share_access_attempts where share_id=$1 and ip_hash=$2 and succeeded=true),'-infinity')))::text failures,
         max(created_at) filter(where succeeded=false) last_failure
         from share_access_attempts where share_id=$1 and ip_hash=$2 and created_at>now()-interval '15 minutes'`, [initialShare.id, fingerprint.ipHash],
      );
      const failures = Number(attempts.rows[0]?.failures || 0);
      const cooldownSeconds = failures < 4 ? 0 : Math.min(300, 2 ** Math.min(8, failures - 3));
      const lastFailure = attempts.rows[0]?.last_failure ? new Date(attempts.rows[0].last_failure).getTime() : 0;
      const remaining = Math.ceil((lastFailure + cooldownSeconds * 1000 - Date.now()) / 1000);
      if (failures >= 12 || remaining > 0) throw new ApiError(429, "SHARE_ACCESS_COOLDOWN", "Too many attempts. Wait before trying again.", { retryAfterSeconds: Math.max(remaining, failures >= 12 ? 900 : 1) });
      const accepted = verifyAccessCode(normalizeAccessCode(input.code || ""), initialShare.code_salt, initialShare.code_hash);
      await query(`insert into share_access_attempts(share_id,ip_hash,succeeded) values($1,$2,$3)`, [initialShare.id, fingerprint.ipHash, accepted]);
      if (!accepted) throw new ApiError(401, "SHARE_CODE_INVALID", "The access details were not accepted.");
    }
    const result = await transaction(async (client) => {
      const share = await loadShareByToken(token, client, true);
      if (!share) throw new ApiError(404, "SHARE_UNAVAILABLE", "This shared board is unavailable.");
      assertActiveShare(share);
      if (share.code_hash && share.code_salt) {
        const accepted = verifyAccessCode(normalizeAccessCode(input.code || ""), share.code_salt, share.code_hash);
        if (!accepted) throw new ApiError(401, "SHARE_CODE_ROTATED", "The access details changed while this request was being verified. Try again.");
      }
      const grantToken = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Math.min(Date.now() + 30 * 60 * 1000, share.expires_at ? new Date(share.expires_at).getTime() : Number.POSITIVE_INFINITY));
      const grant = await client.query<{ id: string }>(
        `insert into guest_access_grants(share_id,grant_token_hash,access_version,permission,guest_name,guest_email,ip_hash,user_agent_hash,expires_at)
         values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [share.id, tokenHash(grantToken), share.access_version, share.permission, input.guestName || null, input.guestEmail?.toLowerCase() || null, fingerprint.ipHash, fingerprint.userAgentHash, expiresAt],
      );
      const grantId = grant.rows[0]?.id;
      if (!grantId) throw new ApiError(500, "GUEST_SESSION_FAILED", "Guest access could not be created.");
      await client.query(`update project_shares set visit_count=visit_count+1 where id=$1`, [share.id]);
      return { share, grantToken, grantId, expiresAt };
    });
    setGuestCookie(reply, result.grantToken, result.expiresAt);
    const grant: GuestGrant = {
      ...result.share,
      grant_id: result.grantId,
      grant_permission: result.share.permission,
      guest_name: input.guestName || null,
      guest_email: input.guestEmail?.toLowerCase() || null,
    };
    return reply.status(201).send({ board: await publicBoardDto(grant), expiresAt: result.expiresAt.toISOString() });
  });

  app.get("/v1/public/shares/:token/board", { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (request, reply) => {
    const token = z.string().min(24).max(200).parse((request.params as Record<string, string>).token);
    try {
      return { board: await publicBoardDto(await loadGrant(request, token)) };
    } catch (error) {
      clearGuestCookie(reply);
      throw error;
    }
  });

  app.post("/v1/public/shares/:token/comments", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request, reply) => {
    const token = z.string().min(24).max(200).parse((request.params as Record<string, string>).token);
    const grant = await loadGrant(request, token, "comment");
    const input = z.object({ objectId: z.string().max(200).nullable().optional(), parentId: z.string().uuid().nullable().optional(), body: z.string().trim().min(1).max(10_000), position: z.record(z.unknown()).default({}) }).strict().parse(request.body);
    if (input.objectId) {
      const object = await query(`select 1 from canvas_objects where project_id=$1 and id=$2 and deleted_at is null and hidden=false and private_to_user_id is null`, [grant.project_id, input.objectId]);
      if (!object.rowCount) throw new ApiError(404, "GUEST_OBJECT_NOT_FOUND", "The review target is unavailable.");
    }
    const comment = await query(
      `insert into guest_comments(project_id,share_id,grant_id,object_id,parent_id,body,position) values($1,$2,$3,$4,$5,$6,$7::jsonb)
       returning id,object_id,parent_id,body,position,resolved,created_at`,
      [grant.project_id, grant.id, grant.grant_id, input.objectId || null, input.parentId || null, input.body, JSON.stringify(input.position)],
    );
    return reply.status(201).send({ comment: { ...comment.rows[0], author_name: grant.guest_name || "Guest reviewer" } });
  });

  app.put("/v1/public/shares/:token/review", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (request) => {
    const token = z.string().min(24).max(200).parse((request.params as Record<string, string>).token);
    const grant = await loadGrant(request, token, "review");
    const allowed = grant.grant_permission === "approval" ? ["pending", "changes_requested", "approved", "rejected"] : ["pending", "changes_requested"];
    const input = z.object({ status: z.enum(["pending", "changes_requested", "approved", "rejected"]), message: z.string().trim().max(10_000).default(""), checklist: z.array(z.object({ id: z.string().max(100), checked: z.boolean() })).max(100).default([]) }).strict().parse(request.body);
    if (!allowed.includes(input.status)) throw new ApiError(403, "GUEST_REVIEW_PERMISSION_DENIED", "This link cannot submit that review decision.");
    const review = await query(
      `insert into guest_reviews(project_id,share_id,grant_id,status,message,checklist) values($1,$2,$3,$4,$5,$6::jsonb)
       on conflict(project_id,grant_id,review_version) do update set status=excluded.status,message=excluded.message,checklist=excluded.checklist,updated_at=now()
       returning status,message,checklist,review_version,created_at,updated_at`,
      [grant.project_id, grant.id, grant.grant_id, input.status, input.message, JSON.stringify(input.checklist)],
    );
    return { review: review.rows[0] };
  });

  app.delete("/v1/public/shares/:token/session", async (request, reply) => {
    const token = z.string().min(24).max(200).parse((request.params as Record<string, string>).token);
    const rawGrant = request.cookies[GUEST_COOKIE];
    if (rawGrant) {
      const share = await loadShareByToken(token);
      if (share) await query(`update guest_access_grants set revoked_at=now() where share_id=$1 and grant_token_hash=$2`, [share.id, tokenHash(rawGrant)]);
    }
    clearGuestCookie(reply);
    return { signedOut: true };
  });
}
