import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { query } from "../database/pool.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { ApiError } from "../utilities/errors.js";

const allowedEventProperties: Record<string, Set<string>> = Object.fromEntries(Object.entries({
  account_created: ["method"], login_completed: ["method"], project_created: ["source"], project_opened: ["source"], object_created: ["object_type"],
  upload_started: ["category", "bytes"], upload_completed: ["category", "bytes", "reused", "duration_ms"], upload_failed: ["category", "stage", "reason_code"],
  collaboration_joined: ["transport"], presentation_started: ["source"], export_completed: ["format", "scope"], upgrade_started: ["plan", "interval"],
  subscription_activated: ["plan", "interval"], save_completed: ["source", "duration_ms", "operation_count", "result"], save_failed: ["source", "reason_code", "online"],
  offline_recovery_completed: ["operation_count"], meeting_started: ["source"], meeting_joined: ["source"], share_created: ["permission", "protected"],
  share_revoked: ["source"], checkout_started: ["plan", "interval"], checkout_failed: ["plan", "reason_code"],
}).map(([event, keys]) => [event, new Set(keys)]));

export async function analyticsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.post("/v1/analytics/events", async (request, reply) => {
    const input = z.object({ event: z.string().max(80), workspaceId: z.string().uuid().optional(), projectId: z.string().uuid().optional(), properties: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}) }).parse(request.body);
    const propertyAllowlist = allowedEventProperties[input.event];
    if (!propertyAllowlist) return reply.status(204).send();
    const safeProperties = Object.fromEntries(Object.entries(input.properties).filter(([key]) => propertyAllowlist.has(key)));
    if (input.projectId) {
      await requireProjectRole(input.projectId, request.auth.userId, "viewer");
      if (input.workspaceId) {
        const project = await query(`select 1 from projects where id=$1 and workspace_id=$2`, [input.projectId, input.workspaceId]);
        if (!project.rowCount) throw new ApiError(409, "ANALYTICS_SCOPE_MISMATCH", "The analytics workspace does not match the project.");
      }
    } else if (input.workspaceId) {
      const membership = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, request.auth.userId]);
      if (!membership.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required.");
    }
    await query(`insert into usage_events(user_id,workspace_id,project_id,event_name,properties) values($1,$2,$3,$4,$5::jsonb)`, [request.auth.userId, input.workspaceId || null, input.projectId || null, input.event, JSON.stringify(safeProperties)]);
    return reply.status(202).send({ accepted: true });
  });
}
