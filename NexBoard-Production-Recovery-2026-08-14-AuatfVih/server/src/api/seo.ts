import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { requireAdminRole } from "../middleware/permissions.js";
import { env } from "../config.js";
import { externalFetch } from "../integrations/http.js";
import { ApiError } from "../utilities/errors.js";

const INDEXNOW_KEY = "a7c31f92e5b64d8f0a2c9e51b3d7f684";
const PRIVATE_PREFIXES = ["/dashboard", "/canvas", "/profile", "/share", "/auth", "/upgrade", "/seo-audit", "/admin"];

export async function seoRoutes(app: FastifyInstance) {
  app.post("/v1/admin/seo/indexnow", { preHandler: authenticate, config: { rateLimit: { max: 4, timeWindow: "1 hour" } } }, async (request) => {
    await requireAdminRole(request.auth.userId, ["owner", "administrator"]);
    const input = z.object({ urls: z.array(z.string().url()).min(1).max(100) }).strict().parse(request.body);
    const production = new URL(env.APP_URL); const valid: string[] = []; const skipped: string[] = [];
    for (const raw of [...new Set(input.urls)]) {
      const url = new URL(raw); const path = url.pathname.toLowerCase();
      if (url.protocol !== "https:" || url.host !== production.host || PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) skipped.push(raw);
      else valid.push(url.toString());
    }
    if (!valid.length) throw new ApiError(400, "INDEXNOW_URLS_INVALID", "No public production URLs were eligible for submission.", { skipped });
    const response = await externalFetch("indexnow", "https://api.indexnow.org/indexnow", {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: production.host, key: INDEXNOW_KEY, keyLocation: `${production.origin}/${INDEXNOW_KEY}.txt`, urlList: valid }),
    }, { timeoutMs: 10_000, maxRetries: 1, idempotent: true, idempotencyKey: `indexnow:${valid.join("|")}`, maxResponseBytes: 8 * 1024 });
    return { ok: true, status: response.status, submitted: valid.length, skipped };
  });
}
