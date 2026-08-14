import type { IncomingMessage, ServerResponse } from "node:http";
import type { FastifyInstance } from "fastify";

let applicationPromise: Promise<FastifyInstance> | undefined;
let lastOpportunisticDrainAt = 0;

async function application() {
  if (!applicationPromise) {
    applicationPromise = import("../server/src/app.js").then(({ buildApp }) => buildApp()).then(async (app) => {
      await app.ready();
      return app;
    });
  }
  return applicationPromise;
}

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  const incoming = new URL(request.url || "/api", "https://nexboard.local");
  const routePath = incoming.searchParams.get("path") || "healthz";
  incoming.searchParams.delete("path");
  const query = incoming.searchParams.toString();
  request.url = `/${routePath.replace(/^\/+/, "")}${query ? `?${query}` : ""}`;

  const hasDatabase = Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL);
  const hasSupabaseUrl = Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  const hasSupabaseSecret = Boolean(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!hasDatabase || !hasSupabaseUrl || !hasSupabaseSecret) {
    response.statusCode = 503;
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.end(JSON.stringify({
      ok: false,
      service: "nexboard-api",
      code: "DATABASE_SETUP_REQUIRED",
      message: "The independent NexBoard database is not connected to this Vercel project yet.",
    }));
    return;
  }

  const app = await application();

  await new Promise<void>((resolve, reject) => {
    response.once("finish", resolve);
    response.once("close", resolve);
    response.once("error", reject);
    app.server.emit("request", request, response);
  });

  // Vercel Hobby permits only a daily cron. Warm API invocations therefore
  // opportunistically drain a small, leased batch after the response has
  // finished. PostgreSQL SKIP LOCKED/idempotency keeps concurrent functions
  // safe, while the daily authenticated cron guarantees quiet-site cleanup.
  const backgroundJobsMode = process.env.BACKGROUND_JOBS_MODE || "opportunistic";
  const shouldDrain = backgroundJobsMode !== "dedicated" && !routePath.startsWith("v1/internal/") && !routePath.endsWith("healthz") && !routePath.endsWith("readyz") && Date.now() - lastOpportunisticDrainAt >= 5_000;
  if (shouldDrain) {
    lastOpportunisticDrainAt = Date.now();
    try {
      const { drainJobs } = await import("../server/src/worker.js");
      await drainJobs({ maxJobs: 2, maxDurationMs: 8_000 });
    } catch (error) {
      console.error(JSON.stringify({ level: "error", event: "opportunistic_job_drain_failed", message: error instanceof Error ? error.message : String(error) }));
    }
  }
}
