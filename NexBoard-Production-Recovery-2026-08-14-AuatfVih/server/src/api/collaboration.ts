import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { query } from "../database/pool.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { createAccessUrl } from "../storage/r2.js";

export async function collaborationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.post("/v1/collaboration/presence", async (request) => {
    const input = z.object({
      clientId: z.string().min(1).max(160), projectId: z.string().uuid().nullable().optional(), route: z.string().max(300),
      deviceCategory: z.enum(["desktop", "tablet", "mobile", "unknown"]).default("unknown"),
      status: z.enum(["active", "away"]).default("away"), pageVisible: z.boolean().default(false), lastActivityAt: z.number().int().positive().optional(),
    }).strict().parse(request.body);
    if (input.projectId) await requireProjectRole(input.projectId, request.auth.userId, "viewer");
    const result = await query(
      `insert into live_sessions(user_id,client_id,project_id,route,device_category,connected_at,last_activity_at,heartbeat_at,presence_status,page_visible,disconnected_at)
       values($1,$2,$3,$4,$5,now(),least(now(),greatest(now()-interval '7 days',to_timestamp($6/1000.0))),now(),$7,$8,null)
       on conflict(user_id,client_id) do update set project_id=excluded.project_id,route=excluded.route,device_category=excluded.device_category,
         last_activity_at=excluded.last_activity_at,heartbeat_at=now(),presence_status=excluded.presence_status,page_visible=excluded.page_visible,disconnected_at=null
       returning id,last_activity_at,heartbeat_at,presence_status`, [request.auth.userId, input.clientId, input.projectId || null, input.route, input.deviceCategory, input.lastActivityAt || Date.now(), input.status, input.pageVisible],
    );
    const profile = await query<{ id: string; email: string; full_name: string; profile_colour: string; object_key: string | null }>(
      `select p.id,p.email,p.full_name,p.profile_colour,a.object_key from profiles p left join assets a on a.id=p.avatar_asset_id and a.deleted_at is null and a.status='ready' where p.id=$1`, [request.auth.userId],
    );
    const canonical = profile.rows[0];
    return { session: result.rows[0], profile: canonical ? { id: canonical.id, email: canonical.email, name: canonical.full_name || canonical.email, color: canonical.profile_colour, avatar: canonical.object_key ? await createAccessUrl(canonical.object_key) : "" } : null };
  });
  app.get("/v1/collaboration/presence/:projectId", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const sessions = await query<{ user_id: string; email: string; full_name: string; profile_colour: string; object_key: string | null; presence_status: string; last_activity_at: string; heartbeat_at: string }>(
      `select distinct on(ls.user_id) ls.user_id,p.email,p.full_name,p.profile_colour,a.object_key,ls.presence_status,ls.last_activity_at,ls.heartbeat_at
       from live_sessions ls join profiles p on p.id=ls.user_id left join assets a on a.id=p.avatar_asset_id and a.deleted_at is null and a.status='ready'
       where ls.project_id=$1 and ls.disconnected_at is null and ls.heartbeat_at>now()-interval '75 seconds'
       order by ls.user_id,case when ls.presence_status='active' then 0 else 1 end,ls.last_activity_at desc`, [projectId],
    );
    return { users: await Promise.all(sessions.rows.map(async (session) => ({ userId: session.user_id, email: session.email, name: session.full_name || session.email, color: session.profile_colour, avatar: session.object_key ? await createAccessUrl(session.object_key) : "", status: session.presence_status, lastActive: new Date(session.last_activity_at).getTime() }))) };
  });
  app.delete("/v1/collaboration/presence/:clientId", async (request) => {
    const clientId = z.string().min(1).max(160).parse((request.params as Record<string, string>).clientId);
    await query(`update live_sessions set disconnected_at=now(),last_activity_at=now() where user_id=$1 and client_id=$2`, [request.auth.userId, clientId]);
    return { ok: true };
  });
}
