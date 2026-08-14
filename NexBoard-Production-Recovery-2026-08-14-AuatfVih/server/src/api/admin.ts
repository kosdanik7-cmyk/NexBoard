import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireAdminRole } from "../middleware/permissions.js";
import { adminOverview, adjustEntitlements, listUsers, updateUserStatus } from "../admin/service.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { refreshSubscriptionAsAdmin } from "../billing/stripe.js";
import { writeAudit } from "../utilities/audit.js";
import { env } from "../config.js";
import { assertAdminCapability, type AdminCapability } from "../admin/capabilities.js";

async function adminGuard(request: FastifyRequest) {
  const role = await requireAdminRole(request.auth.userId, ["owner", "administrator", "support", "analyst", "billing", "security", "operations", "moderator"]);
  if ((env.isProduction || role.mfa_required) && request.auth.aal !== "aal2") throw new ApiError(403, "MFA_REQUIRED", "Multi-factor authentication is required for administrative access.");
  request.admin = { role: role.role, mfaRequired: role.mfa_required };
}

const requireCapability = (request: FastifyRequest, capability: AdminCapability) => assertAdminCapability(request.admin?.role || "", capability);
const redactIdentifier = (value: unknown) => {
  const text = String(value || "");
  if (!text) return null;
  const prefix = text.includes("_") ? `${text.split("_")[0]}_` : "";
  return `${prefix}••••${text.slice(-4)}`;
};

export async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", adminGuard);

  app.get("/v1/admin/overview", async (request) => { requireCapability(request, "overview.read"); return adminOverview(); });
  app.get("/v1/admin/users", async (request) => {
    requireCapability(request, "users.read");
    const input = z.object({ search: z.string().max(160).default(""), limit: z.coerce.number().int().min(1).max(250).default(100), offset: z.coerce.number().int().nonnegative().default(0) }).parse(request.query);
    return { users: await listUsers(input.search, input.limit, input.offset) };
  });
  app.patch("/v1/admin/users/:userId/status", async (request) => {
    requireCapability(request, "users.manage");
    const userId = z.string().uuid().parse((request.params as Record<string, string>).userId);
    const input = z.object({ status: z.enum(["active", "suspended"]), reason: z.string().trim().min(4).max(1000) }).parse(request.body);
    return { user: await updateUserStatus(request.auth.userId, userId, input.status, input.reason, request.id, request.ip) };
  });
  app.post("/v1/admin/workspaces/:workspaceId/entitlements", async (request) => {
    requireCapability(request, "billing.manage");
    const workspaceId = z.string().uuid().parse((request.params as Record<string, string>).workspaceId);
    const input = z.object({ patch: z.record(z.union([z.number(), z.boolean(), z.string()])), reason: z.string().trim().min(4).max(1000) }).parse(request.body);
    return { entitlements: await adjustEntitlements(request.auth.userId, workspaceId, input.patch, input.reason, request.id, request.ip) };
  });
  app.post("/v1/admin/workspaces/:workspaceId/subscription/refresh", async (request) => {
    requireCapability(request, "billing.manage");
    return refreshSubscriptionAsAdmin(request.auth.userId, z.string().uuid().parse((request.params as Record<string, string>).workspaceId), request.id);
  });
  app.get("/v1/admin/subscriptions", async (request) => {
    requireCapability(request, "billing.read");
    const input = z.object({ search: z.string().max(160).default(""), limit: z.coerce.number().int().min(1).max(250).default(100), offset: z.coerce.number().int().nonnegative().default(0), reveal: z.enum(["true", "false"]).default("false") }).parse(request.query);
    if (input.reveal === "true") requireCapability(request, "billing.manage");
    const result = await query(
      `select s.id,s.workspace_id,w.name workspace_name,s.user_id,p.email,s.plan_id,s.status,s.stripe_subscription_id,s.stripe_price_id,
       s.cancel_at_period_end,s.period_start,s.period_end,s.trial_end,s.entitlements,s.updated_at,bc.stripe_customer_id
       from subscriptions s join workspaces w on w.id=s.workspace_id left join profiles p on p.id=s.user_id
       left join billing_customers bc on bc.workspace_id=s.workspace_id
       where ($1='' or w.name ilike '%'||$1||'%' or p.email ilike '%'||$1||'%' or s.stripe_subscription_id ilike '%'||$1||'%')
       order by s.updated_at desc limit $2 offset $3`, [input.search, input.limit, input.offset],
    );
    if (input.reveal === "true") await writeAudit({ actorId: request.auth.userId, action: "billing.identifiers_reveal", targetType: "subscriptions", requestId: request.id, ip: request.ip, after: { resultCount: result.rows.length } });
    return { subscriptions: result.rows.map((row) => input.reveal === "true" ? row : { ...row, stripe_subscription_id: redactIdentifier(row.stripe_subscription_id), stripe_price_id: redactIdentifier(row.stripe_price_id), stripe_customer_id: redactIdentifier(row.stripe_customer_id) }), limit: input.limit, offset: input.offset };
  });
  app.get("/v1/admin/audit", async (request) => {
    requireCapability(request, "security.audit");
    const limit = z.coerce.number().int().min(1).max(500).default(100).parse((request.query as Record<string, string>).limit);
    const result = await query(`select a.*,p.email actor_email from audit_logs a left join profiles p on p.id=a.actor_id order by a.created_at desc limit $1`, [limit]);
    return { audit: result.rows };
  });
  app.get("/v1/admin/storage", async (request) => {
    requireCapability(request, "storage.read");
    const [summary, types, largest, orphans] = await Promise.all([
      query(`select coalesce(sum(size_bytes),0)::bigint total_bytes,count(*)::int assets,count(*) filter(where status='failed')::int failed from assets where deleted_at is null`),
      query(`select storage_category category,count(*)::int assets,sum(case when counts_toward_quota then size_bytes else 0 end)::bigint bytes from assets where deleted_at is null group by storage_category order by bytes desc`),
      query(`select w.id,w.name,sum(a.size_bytes)::bigint bytes,count(a.id)::int assets from workspaces w join assets a on a.workspace_id=w.id and a.deleted_at is null group by w.id order by bytes desc limit 25`),
      query(`select count(*)::int count,coalesce(sum(a.size_bytes),0)::bigint bytes from assets a where a.deleted_at is null and not exists(select 1 from asset_references ar where ar.asset_id=a.id)`),
    ]);
    return { summary: summary.rows[0], byType: types.rows, largestWorkspaces: largest.rows, orphans: orphans.rows[0] };
  });
  app.post("/v1/admin/storage/reconcile", async (request, reply) => {
    requireCapability(request, "storage.manage");
    const input = z.object({ workspaceId: z.string().uuid().optional(), reason: z.string().trim().min(4).max(1000) }).parse(request.body);
    const job = await query(
      `insert into jobs(type,payload,status,run_after) values('storage.reconcile',$1::jsonb,'queued',now()) returning id,status,created_at`,
      [JSON.stringify(input.workspaceId ? { workspaceId: input.workspaceId } : {})],
    );
    const queuedJob = job.rows[0];
    if (!queuedJob) throw new ApiError(500, "JOB_QUEUE_FAILED", "The storage reconciliation job was not queued.");
    await writeAudit({ actorId: request.auth.userId, action: "storage.reconcile", targetType: input.workspaceId ? "workspace" : "storage", targetId: input.workspaceId, reason: input.reason, requestId: request.id, ip: request.ip, after: { jobId: queuedJob.id } });
    return reply.status(202).send({ job: queuedJob });
  });
  app.get("/v1/admin/system", async (request) => {
    requireCapability(request, "operations.read");
    const [database, jobs, migrations, webhooks, workers, dependencies] = await Promise.all([
      query(`select now() server_time`),
      query(`select status,count(*)::int count from jobs group by status`),
      query(`select version,name,executed_at from schema_migrations order by version desc limit 10`).catch(() => ({ rows: [] })),
      query(`select status,count(*)::int count,max(updated_at) last_event from stripe_events group by status`),
      query(`select worker_id,queues,started_at,heartbeat_at,current_job_id,metadata from worker_heartbeats order by heartbeat_at desc`),
      query(`select service,state,consecutive_failures,last_success_at,last_failure_at,average_latency_ms from external_service_health order by service`),
    ]);
    return { api: "healthy", database: { connected: true, serverTime: database.rows[0]?.server_time }, jobs: jobs.rows, workers: workers.rows, dependencies: dependencies.rows, migrations: migrations.rows, stripeWebhooks: webhooks.rows, version: env.APP_VERSION };
  });
  app.get("/v1/admin/jobs", async (request) => {
    requireCapability(request, "operations.read");
    const input = z.object({ status: z.enum(["queued", "running", "retry", "completed", "failed", "dead_letter", "cancelled"]).optional(), limit: z.coerce.number().int().min(1).max(250).default(100), offset: z.coerce.number().int().nonnegative().default(0) }).parse(request.query);
    const result = await query(
      `select id,type,queue_name,status,priority,attempts,max_attempts,run_after,locked_at,locked_by,lock_expires_at,last_error,error_code,
        failure_reason,processing_duration_ms,created_at,updated_at,completed_at from jobs
       where ($1::text is null or status=$1) order by created_at desc limit $2 offset $3`, [input.status || null, input.limit, input.offset],
    );
    return { jobs: result.rows, limit: input.limit, offset: input.offset };
  });
  app.post("/v1/admin/jobs/:jobId/retry", async (request) => {
    requireCapability(request, "operations.manage");
    const jobId = z.string().uuid().parse((request.params as Record<string, string>).jobId);
    const input = z.object({ reason: z.string().trim().min(4).max(1000) }).strict().parse(request.body);
    const job = await transaction(async (client) => {
      const result = await client.query(
        `update jobs set status='queued',run_after=now(),attempts=0,last_error=null,error_code=null,failure_reason=null,
          dead_lettered_at=null,cancel_requested_at=null,locked_at=null,locked_by=null,lock_expires_at=null,updated_at=now()
         where id=$1 and status in ('failed','dead_letter','cancelled') returning id,type,status,run_after`, [jobId],
      );
      if (!result.rows[0]) throw new ApiError(409, "JOB_NOT_RETRYABLE", "Only failed, dead-lettered, or cancelled jobs can be retried.");
      await writeAudit({ actorId: request.auth.userId, action: "job.retry", targetType: "job", targetId: jobId, reason: input.reason, requestId: request.id, ip: request.ip, after: result.rows[0] }, client);
      return result.rows[0];
    });
    return { job };
  });
  app.post("/v1/admin/jobs/:jobId/cancel", async (request) => {
    requireCapability(request, "operations.manage");
    const jobId = z.string().uuid().parse((request.params as Record<string, string>).jobId);
    const input = z.object({ reason: z.string().trim().min(4).max(1000) }).strict().parse(request.body);
    const job = await transaction(async (client) => {
      const result = await client.query(
        `update jobs set status=case when status in ('queued','retry') then 'cancelled' else status end,cancel_requested_at=now(),updated_at=now()
         where id=$1 and status in ('queued','retry','running') returning id,type,status,cancel_requested_at`, [jobId],
      );
      if (!result.rows[0]) throw new ApiError(409, "JOB_NOT_CANCELLABLE", "This job has already finished.");
      await writeAudit({ actorId: request.auth.userId, action: "job.cancel", targetType: "job", targetId: jobId, reason: input.reason, requestId: request.id, ip: request.ip, after: result.rows[0] }, client);
      return result.rows[0];
    });
    return { job };
  });
  app.get("/v1/admin/feature-flags", async (request) => { requireCapability(request, "operations.read"); return { flags: (await query(`select * from feature_flags order by key`)).rows }; });
  app.put("/v1/admin/feature-flags/:key", async (request) => {
    requireCapability(request, "operations.manage");
    const key = z.string().regex(/^[a-z0-9._-]{2,100}$/).parse((request.params as Record<string, string>).key);
    const input = z.object({ enabled: z.boolean(), rules: z.record(z.unknown()).default({}), reason: z.string().trim().min(4).max(1000) }).parse(request.body);
    const result = await query(`insert into feature_flags(key,enabled,rules,updated_by) values($1,$2,$3::jsonb,$4) on conflict(key) do update set enabled=excluded.enabled,rules=excluded.rules,updated_by=excluded.updated_by,updated_at=now() returning *`, [key, input.enabled, JSON.stringify(input.rules), request.auth.userId]);
    const flag = result.rows[0];
    if (!flag) throw new ApiError(500, "FEATURE_FLAG_UPDATE_FAILED", "Feature flag update failed.");
    await writeAudit({ actorId: request.auth.userId, action: "feature_flag.update", targetType: "feature_flag", targetId: flag.id, reason: input.reason, requestId: request.id, ip: request.ip, after: flag });
    return { flag };
  });
}
