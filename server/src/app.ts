import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import rawBody from "fastify-raw-body";
import cookie from "@fastify/cookie";
import { randomUUID } from "node:crypto";
import { env } from "./config.js";
import { errorHandler } from "./utilities/errors.js";
import { databaseFailureSummary, query } from "./database/pool.js";
import { projectRoutes } from "./api/projects.js";
import { publicShareRoutes, shareRoutes } from "./api/shares.js";
import { uploadRoutes } from "./api/uploads.js";
import { billingRoutes } from "./api/billing.js";
import { accountRoutes } from "./api/account.js";
import { analyticsRoutes } from "./api/analytics.js";
import { adminRoutes } from "./api/admin.js";
import { collaborationRoutes } from "./api/collaboration.js";
import { invitationRoutes } from "./api/invitations.js";
import { compatRoutes } from "./api/compat.js";
import { integrationRoutes } from "./api/integrations.js";
import { publicRoutes } from "./api/public.js";
import { officeRoutes } from "./api/office.js";
import { historyRoutes } from "./api/history.js";
import { recycleRoutes } from "./api/recycle.js";
import { internalRoutes } from "./api/internal.js";
import { assetIntelligenceRoutes } from "./api/assetIntelligence.js";
import { boardPackageRoutes } from "./api/boardPackages.js";
import { templateRoutes } from "./api/templates.js";
import { integrationPlatformRoutes } from "./api/integrationPlatform.js";
import { seoRoutes } from "./api/seo.js";
import { commentRoutes } from "./api/comments.js";
import { meetingRoutes } from "./api/meetings.js";
import { publicCapabilities } from "./capabilities.js";
import { googleCalendarRoutes } from "./api/googleCalendar.js";

export async function buildApp() {
  const app = Fastify({
    logger: { level: env.LOG_LEVEL, redact: ["req.headers.authorization", "req.headers.cookie", "body.password", "body.code", "body.token", "body.accessToken", "body.refreshToken"] },
    genReqId: (request) => String(request.headers["x-request-id"] || randomUUID()),
    bodyLimit: 2 * 1024 * 1024,
    trustProxy: true,
  });
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, { origin: (origin, callback) => callback(null, !origin || env.corsOrigins.includes(origin)), credentials: true });
  await app.register(rateLimit, { max: 180, timeWindow: "1 minute", keyGenerator: (request) => request.auth?.userId || request.ip });
  await app.register(cookie);
  await app.register(rawBody, { field: "rawBody", global: false, encoding: false, runFirst: true });
  await app.register(swagger, { openapi: { info: { title: "NexBoard API", version: "1.0.0" }, servers: [{ url: env.API_URL }] } });
  await app.register(swaggerUi, { routePrefix: "/docs", uiConfig: { docExpansion: "list" } });
  app.setErrorHandler(errorHandler);
  app.addHook("onRequest", async (request, reply) => { reply.header("x-request-id", request.id); });
  app.addHook("onResponse", async (request, reply) => {
    if (Math.random() < 0.1 || reply.statusCode >= 500) {
      await query(`insert into system_metrics(metric_name,value,dimensions) values('api.response_ms',$1,$2::jsonb)`, [reply.elapsedTime, JSON.stringify({ route: request.routeOptions.url, statusCode: reply.statusCode, sampleRate: 0.1 })]).catch(() => {});
    }
    if (reply.statusCode >= 500) {
      await query(`insert into system_metrics(metric_name,value,dimensions) values('api.error',1,$1::jsonb)`, [JSON.stringify({ route: request.routeOptions.url, statusCode: reply.statusCode })]).catch(() => {});
    }
  });
  const healthHandler = async () => ({ ok: true, service: "nexboard-api", version: env.APP_VERSION, time: new Date().toISOString() });
  const readinessHandler = async (_request: unknown, reply: { status: (statusCode: number) => { send: (payload: unknown) => unknown } }) => {
    try {
      await query("select 1");
      const [worker, queue, dependencies] = await Promise.all([
        query<{ heartbeat_at: string | null }>(`select max(heartbeat_at) heartbeat_at from worker_heartbeats`),
        query<{ queue_depth: number; dead_letter_count: number; oldest_queued_at: string | null }>(`select count(*) filter(where status in ('queued','retry'))::int queue_depth,count(*) filter(where status='dead_letter')::int dead_letter_count,min(created_at) filter(where status in ('queued','retry')) oldest_queued_at from jobs`),
        query(`select service,state,last_success_at,last_failure_at from external_service_health where state<>'healthy' order by service`),
      ]);
      const heartbeatAt = worker.rows[0]?.heartbeat_at || null;
      const workerHeartbeatAgeMs = heartbeatAt ? Math.max(0, Date.now() - new Date(heartbeatAt).getTime()) : null;
      const workerFresh = workerHeartbeatAgeMs != null && workerHeartbeatAgeMs < 90_000;
      const ready = !env.WORKER_REQUIRED || workerFresh;
      const payload = {
        ready,
        database: { state: "connected", recentFailures: databaseFailureSummary() },
        worker: { state: workerFresh ? "healthy" : env.WORKER_REQUIRED ? "unavailable" : "not_required", mode: env.BACKGROUND_JOBS_MODE, heartbeatAt, heartbeatAgeMs: workerHeartbeatAgeMs },
        queue: { depth: Number(queue.rows[0]?.queue_depth || 0), deadLetterCount: Number(queue.rows[0]?.dead_letter_count || 0), oldestQueuedAt: queue.rows[0]?.oldest_queued_at || null },
        degradedDependencies: dependencies.rows,
      };
      return ready ? payload : reply.status(503).send(payload);
    } catch {
      return reply.status(503).send({ ready: false, database: "unavailable" });
    }
  };
  // Keep root probes available to standalone containers and expose versioned
  // probes through the same /api/v1 contract used by the Vercel frontend.
  app.get("/healthz", healthHandler);
  app.get("/v1/healthz", healthHandler);
  app.get("/readyz", readinessHandler);
  app.get("/v1/readyz", readinessHandler);
  app.get("/v1/capabilities", async (_request, reply) => {
    reply.header("cache-control", "public, max-age=60, stale-while-revalidate=300");
    const [worker, queue] = await Promise.all([
      query<{ heartbeat_at: string | null }>(`select max(heartbeat_at) heartbeat_at from worker_heartbeats`).catch(() => ({ rows: [{ heartbeat_at: null }] })),
      query<{ queue_depth: number; dead_letter_count: number }>(`select count(*) filter(where status in ('queued','retry'))::int queue_depth,count(*) filter(where status='dead_letter')::int dead_letter_count from jobs`).catch(() => ({ rows: [{ queue_depth: 0, dead_letter_count: 0 }] })),
    ]);
    const heartbeatAt = worker.rows[0]?.heartbeat_at || null;
    const heartbeatAgeMs = heartbeatAt ? Math.max(0, Date.now() - new Date(heartbeatAt).getTime()) : null;
    return { ...publicCapabilities(), operations: { backgroundJobsMode: env.BACKGROUND_JOBS_MODE, workerHealthy: heartbeatAgeMs != null && heartbeatAgeMs < 90_000, workerHeartbeatAt: heartbeatAt, workerHeartbeatAgeMs: heartbeatAgeMs, queueDepth: Number(queue.rows[0]?.queue_depth || 0), deadLetterCount: Number(queue.rows[0]?.dead_letter_count || 0) } };
  });
  await app.register(accountRoutes);
  await app.register(internalRoutes);
  await app.register(publicShareRoutes);
  await app.register(publicRoutes);
  await app.register(projectRoutes);
  await app.register(commentRoutes);
  await app.register(meetingRoutes);
  await app.register(historyRoutes);
  await app.register(recycleRoutes);
  await app.register(assetIntelligenceRoutes);
  await app.register(boardPackageRoutes);
  await app.register(templateRoutes);
  await app.register(integrationPlatformRoutes);
  await app.register(seoRoutes);
  await app.register(shareRoutes);
  await app.register(uploadRoutes);
  await app.register(billingRoutes);
  await app.register(analyticsRoutes);
  await app.register(collaborationRoutes);
  await app.register(invitationRoutes);
  await app.register(compatRoutes);
  await app.register(integrationRoutes);
  await app.register(googleCalendarRoutes);
  await app.register(officeRoutes);
  await app.register(adminRoutes);
  return app;
}
