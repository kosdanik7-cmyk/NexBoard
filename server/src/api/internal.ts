import type { FastifyInstance } from "fastify";
import { env } from "../config.js";
import { ApiError } from "../utilities/errors.js";

export async function internalRoutes(app: FastifyInstance) {
  app.get("/v1/internal/worker/drain", async (request) => {
    if (!env.CRON_SECRET) throw new ApiError(503, "CRON_NOT_CONFIGURED", "The production job runner is not configured.");
    if (request.headers.authorization !== `Bearer ${env.CRON_SECRET}`) throw new ApiError(401, "CRON_AUTH_REQUIRED", "Valid scheduler authentication is required.");
    const { drainJobs } = await import("../worker.js");
    return drainJobs({ maxJobs: 25, maxDurationMs: 50_000 });
  });
}
