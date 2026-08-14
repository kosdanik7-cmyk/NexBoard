import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { authenticateAccount } from "../middleware/auth.js";
import { query, transaction } from "../database/pool.js";
import { supabaseAdmin } from "../supabase.js";
import { writeAudit } from "../utilities/audit.js";
import { createAccessUrl } from "../storage/r2.js";
import { ApiError } from "../utilities/errors.js";
import { requireAdminRole } from "../middleware/permissions.js";
import { getPlan } from "@nexboard/contracts";
import { workspaceEntitlements } from "../storage/entitlements.js";
import { protectedCapabilityDiagnostics } from "../capabilities.js";
import { env } from "../config.js";

type ProfileRow = Record<string, unknown> & { avatar_object_key?: string | null };

async function frontendProfile(row: ProfileRow | undefined) {
  if (!row) return null;
  const { avatar_object_key: avatarObjectKey, ...profile } = row;
  const profilePicture = avatarObjectKey ? await createAccessUrl(avatarObjectKey) : "";
  return {
    ...profile,
    profile_color: profile.profile_colour,
    profile_picture: profilePicture,
  };
}

async function loadProfile(userId: string) {
  const result = await query<ProfileRow>(
    `select p.id,p.email,p.full_name,p.avatar_asset_id,p.profile_colour,p.status,p.created_at,p.updated_at,
            p.last_seen_at,p.onboarding_completed,p.default_workspace_id,p.migration_status,a.object_key avatar_object_key
     from profiles p left join assets a on a.id=p.avatar_asset_id and a.deleted_at is null and a.status='ready'
     where p.id=$1`,
    [userId],
  );
  return frontendProfile(result.rows[0]);
}

type OwnershipSummary = {
  workspaces: Array<{ id: string; name: string; member_count: number; project_count: number; active_subscription: boolean }>;
  projects: Array<{ id: string; name: string; workspace_id: string; workspace_name: string }>;
  assets: number;
  invitations: number;
  publicShares: number;
};

async function ownershipSummary(userId: string): Promise<OwnershipSummary> {
  const [workspaces, projects, assets, invitations, publicShares] = await Promise.all([
    query<{ id: string; name: string; member_count: number; project_count: number; active_subscription: boolean }>(
      `select w.id,w.name,(select count(*)::int from workspace_members wm where wm.workspace_id=w.id and wm.status='active') member_count,
        (select count(*)::int from projects p where p.workspace_id=w.id and p.deleted_at is null) project_count,
        exists(select 1 from subscriptions s where s.workspace_id=w.id and s.status in ('active','trialing','past_due')) active_subscription
       from workspaces w where w.owner_id=$1 and w.deleted_at is null order by w.created_at`, [userId],
    ),
    query<{ id: string; name: string; workspace_id: string; workspace_name: string }>(
      `select p.id,p.name,p.workspace_id,w.name workspace_name from projects p join workspaces w on w.id=p.workspace_id
       where p.owner_id=$1 and p.deleted_at is null and w.owner_id<>$1 order by p.created_at`, [userId],
    ),
    query<{ count: number }>(`select count(*)::int count from assets where owner_id=$1 and deleted_at is null`, [userId]),
    query<{ count: number }>(`select count(*)::int count from invitations where invited_by=$1 and status='pending'`, [userId]),
    query<{ count: number }>(`select count(*)::int count from project_shares s join projects p on p.id=s.project_id where p.owner_id=$1 and s.enabled=true and s.revoked_at is null`, [userId]),
  ]);
  return { workspaces: workspaces.rows, projects: projects.rows, assets: Number(assets.rows[0]?.count || 0), invitations: Number(invitations.rows[0]?.count || 0), publicShares: Number(publicShares.rows[0]?.count || 0) };
}

const deletionActionSchema = z.object({ id: z.string().uuid(), action: z.enum(["transfer", "delete"]), newOwnerId: z.string().uuid().optional() }).strict().superRefine((value, context) => {
  if (value.action === "transfer" && !value.newOwnerId) context.addIssue({ code: z.ZodIssueCode.custom, message: "A new owner is required for transfers.", path: ["newOwnerId"] });
});

async function scheduleDeletion(request: FastifyRequest, decisions: { workspaces: z.infer<typeof deletionActionSchema>[]; projects: z.infer<typeof deletionActionSchema>[] }, legacyDeleteAll = false) {
  if (request.auth.status !== "active") throw new ApiError(409, "DELETION_ALREADY_PENDING", "Account deletion is already pending.");
  const recentlyAuthenticated = request.auth.issuedAt > 0 && Math.floor(Date.now() / 1000) - request.auth.issuedAt <= 10 * 60;
  if (request.auth.aal !== "aal2" && !recentlyAuthenticated) throw new ApiError(403, "RECENT_AUTH_REQUIRED", "Sign in again or complete multi-factor authentication before deleting your account.");
  const scheduledFor = await transaction(async (client) => {
    const existing = await client.query<{ status: string; scheduled_for: string }>(`select status,scheduled_for from account_deletion_requests where user_id=$1 for update`, [request.auth.userId]);
    if (existing.rows[0]?.status === "pending") return existing.rows[0].scheduled_for;
    const ownedWorkspaces = await client.query<{ id: string }>(`select id from workspaces where owner_id=$1 and deleted_at is null order by id for update`, [request.auth.userId]);
    const workspaceActions = new Map(decisions.workspaces.map((action) => [action.id, action]));
    const normalizedDecisions: typeof decisions = { workspaces: [], projects: [] };
    for (const workspace of ownedWorkspaces.rows) {
      const action = legacyDeleteAll ? { id: workspace.id, action: "delete" as const } : workspaceActions.get(workspace.id);
      if (!action) throw new ApiError(409, "OWNERSHIP_DECISION_REQUIRED", "Choose whether to transfer or delete every workspace you own.", { workspaceId: workspace.id });
      if (action.action === "transfer") {
        const eligible = await client.query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [workspace.id, action.newOwnerId]);
        if (!eligible.rowCount) throw new ApiError(409, "WORKSPACE_TRANSFER_TARGET_INVALID", "A workspace can only be transferred to an active member.", { workspaceId: workspace.id });
      }
      normalizedDecisions.workspaces.push(action);
    }
    const remainingProjects = await client.query<{ id: string }>(
      `select p.id from projects p join workspaces w on w.id=p.workspace_id
       where p.owner_id=$1 and p.deleted_at is null and w.owner_id<>$1 order by p.id for update of p`, [request.auth.userId],
    );
    const projectActions = new Map(decisions.projects.map((action) => [action.id, action]));
    for (const project of remainingProjects.rows) {
      const action = legacyDeleteAll ? { id: project.id, action: "delete" as const } : projectActions.get(project.id);
      if (!action) throw new ApiError(409, "OWNERSHIP_DECISION_REQUIRED", "Choose whether to transfer or delete every project you own.", { projectId: project.id });
      if (action.action === "transfer") {
        const eligible = await client.query(
          `select 1 from project_members where project_id=$1 and user_id=$2 and status='active'
           union all select 1 from projects p join workspace_members wm on wm.workspace_id=p.workspace_id where p.id=$1 and wm.user_id=$2 and wm.status='active' limit 1`, [project.id, action.newOwnerId],
        );
        if (!eligible.rowCount) throw new ApiError(409, "PROJECT_TRANSFER_TARGET_INVALID", "A project can only be transferred to an active project or workspace member.", { projectId: project.id });
      }
      normalizedDecisions.projects.push(action);
    }
    const scheduled = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await client.query(`update profiles set status='deletion_pending',updated_at=now() where id=$1`, [request.auth.userId]);
    await client.query(
      `insert into account_deletion_requests(user_id,status,decisions,current_step,scheduled_for,requested_at,updated_at)
       values($1,'pending',$2::jsonb,'scheduled',$3,now(),now())
       on conflict(user_id) do update set status='pending',decisions=excluded.decisions,current_step='scheduled',scheduled_for=excluded.scheduled_for,
        requested_at=now(),cancelled_at=null,processing_started_at=null,completed_at=null,last_error=null,updated_at=now()`,
      [request.auth.userId, JSON.stringify(normalizedDecisions), scheduled],
    );
    await client.query(
      `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('account.delete','account',$1::jsonb,'queued',$2,$3)
       on conflict(idempotency_key) where idempotency_key is not null do update set status='queued',run_after=excluded.run_after,payload=excluded.payload,
        attempts=0,last_error=null,dead_lettered_at=null,cancel_requested_at=null,updated_at=now()`,
      [JSON.stringify({ userId: request.auth.userId }), scheduled, `account.delete:${request.auth.userId}`],
    );
    await writeAudit({ actorId: request.auth.userId, action: "account.deletion_requested", targetType: "profile", targetId: request.auth.userId, requestId: request.id, ip: request.ip, after: { scheduledFor: scheduled } }, client);
    return scheduled;
  });
  await supabaseAdmin.auth.admin.signOut(request.auth.accessToken, "global").catch(() => {});
  return { ok: true, scheduled: true, scheduledFor, gracePeriodDays: 7 };
}

export async function accountRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticateAccount);
  app.get("/v1/me", async (request) => {
    await query(`update profiles set last_seen_at=now() where id=$1 and (last_seen_at is null or last_seen_at<now()-interval '5 minutes')`, [request.auth.userId]);
    return { user: await loadProfile(request.auth.userId) };
  });
  app.get("/v1/me/analytics", async (request) => {
    const userId = request.auth.userId;
    const [profile, workspaces, projects, assetUsage, messages, voiceNotes, aiUsage] = await Promise.all([
      query<{ default_workspace_id: string | null }>(`select default_workspace_id from profiles where id=$1`, [userId]),
      query<{ count: number }>(
        `select count(distinct w.id)::int count from workspaces w
         join workspace_members wm on wm.workspace_id=w.id and wm.user_id=$1 and wm.status='active'
         where w.deleted_at is null`, [userId],
      ),
      query<{ id: string; name: string; owner_id: string; updated_at: string; settings: Record<string, unknown> }>(
        `select p.id,p.name,p.owner_id,p.updated_at,p.settings from projects p
         where p.deleted_at is null and has_project_role(p.id,'viewer',$1)
         order by p.updated_at desc`, [userId],
      ),
      query<{ storage_bytes: string; asset_count: number }>(
        `select coalesce(sum(size_bytes) filter(where counts_toward_quota),0)::text storage_bytes,
          count(*) filter(where counts_toward_quota)::int asset_count
         from assets where owner_id=$1 and deleted_at is null and status in ('ready','processing','quarantined','failed')`, [userId],
      ),
      query<{ count: number }>(`select count(*)::int count from chat_messages where author_id=$1 and deleted_at is null`, [userId]),
      query<{ count: number }>(`select count(*)::int count from voice_notes where owner_id=$1 and deleted_at is null`, [userId]),
      query<{ requests: string }>(
        `select coalesce(sum(requests),0)::text requests from ai_usage
         where user_id=$1 and period_start=date_trunc('month',current_date)::date`, [userId],
      ),
    ]);
    const defaultWorkspaceId = profile.rows[0]?.default_workspace_id || null;
    const workspace = defaultWorkspaceId
      ? await query<{ plan_id: string }>(`select plan_id from workspaces where id=$1 and deleted_at is null`, [defaultWorkspaceId])
      : { rows: [] as Array<{ plan_id: string }> };
    const plan = getPlan(workspace.rows[0]?.plan_id || "free");
    const entitlements = defaultWorkspaceId ? await workspaceEntitlements(defaultWorkspaceId) : null;
    const rows = projects.rows;
    return {
      analytics: {
        storageBytes: assetUsage.rows[0]?.storage_bytes || "0",
        storageLimitBytes: String(entitlements?.storage_bytes ?? plan.storageBytes ?? 0),
        aiRequestsUsed: aiUsage.rows[0]?.requests || "0",
        aiRequestsLimit: String(entitlements?.ai_monthly_requests ?? plan.aiMonthlyRequests ?? 0),
        workspaceCount: Number(workspaces.rows[0]?.count || 0),
        projectCount: rows.length,
        starredProjectCount: rows.filter((project) => project.settings?.isStarred === true).length,
        sharedProjectCount: rows.filter((project) => project.owner_id !== userId).length,
        assetCount: Number(assetUsage.rows[0]?.asset_count || 0),
        messageCount: Number(messages.rows[0]?.count || 0),
        voiceNoteCount: Number(voiceNotes.rows[0]?.count || 0),
        projects: rows.map((project) => ({ id: project.id, name: project.name, updatedAt: project.updated_at, shared: project.owner_id !== userId })),
        plan: {
          id: plan.id,
          displayName: plan.displayName,
          aiModelLabel: plan.aiModelLabel,
          aiContextLabel: plan.aiContextLabel,
          collaboratorLimit: plan.collaboratorLimit,
          projectLimit: plan.projectLimit,
          versionRetentionDays: plan.versionRetentionDays,
          exportResolution: plan.exportResolution,
        },
        measuredAt: new Date().toISOString(),
      },
    };
  });
  app.get("/v1/me/capabilities", async (request) => {
    const ownsWorkspace = await query(`select 1 from workspaces where owner_id=$1 and deleted_at is null limit 1`, [request.auth.userId]);
    const adminRole = await query(`select 1 from admin_roles where user_id=$1 and active=true limit 1`, [request.auth.userId]);
    if (!ownsWorkspace.rowCount && !adminRole.rowCount) throw new ApiError(403, "CAPABILITY_DIAGNOSTICS_DENIED", "Workspace owner or administrator access is required.");
    const diagnostics = protectedCapabilityDiagnostics();
    const [worker, queue] = await Promise.all([
      query<{ heartbeat_at: string | null }>(`select max(heartbeat_at) heartbeat_at from worker_heartbeats`),
      query<{ queue_depth: number; dead_letter_count: number }>(`select count(*) filter(where status in ('queued','retry'))::int queue_depth,count(*) filter(where status='dead_letter')::int dead_letter_count from jobs`),
    ]);
    const heartbeatAt = worker.rows[0]?.heartbeat_at || null;
    const heartbeatAgeMs = heartbeatAt ? Math.max(0, Date.now() - new Date(heartbeatAt).getTime()) : null;
    return { ...diagnostics, worker: { available: heartbeatAgeMs != null && heartbeatAgeMs < 90_000, mode: env.BACKGROUND_JOBS_MODE, heartbeatAt, heartbeatAgeMs, queueDepth: Number(queue.rows[0]?.queue_depth || 0), deadLetterCount: Number(queue.rows[0]?.dead_letter_count || 0) } };
  });
  app.patch("/v1/me", async (request) => {
    if (request.auth.status !== "active") throw new ApiError(409, "ACCOUNT_DELETION_PENDING", "Cancel account deletion before changing profile settings.");
    const input = z.object({
      fullName: z.string().trim().min(1).max(160).optional(),
      profileColour: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
      onboardingCompleted: z.boolean().optional(),
      avatarAssetId: z.string().uuid().nullable().optional(),
    }).strict().parse(request.body);
    await transaction(async (client) => {
      if (input.avatarAssetId) {
        const owned = await client.query(
          `select 1 from assets where id=$1 and owner_id=$2 and status='ready' and deleted_at is null`,
          [input.avatarAssetId, request.auth.userId],
        );
        if (!owned.rows[0]) throw new ApiError(400, "INVALID_AVATAR", "The selected avatar is not an available asset owned by this account.");
      }
      await client.query(
        `update profiles set full_name=coalesce($2,full_name),profile_colour=coalesce($3,profile_colour),
          onboarding_completed=coalesce($4,onboarding_completed),avatar_asset_id=case when $5::boolean then $6::uuid else avatar_asset_id end,updated_at=now()
         where id=$1`,
        [request.auth.userId, input.fullName || null, input.profileColour || null, input.onboardingCompleted ?? null, input.avatarAssetId !== undefined, input.avatarAssetId ?? null],
      );
    });
    return { user: await loadProfile(request.auth.userId) };
  });
  app.get("/v1/admin-session", async (request) => {
    if (request.auth.status !== "active") throw new ApiError(403, "ACCOUNT_DELETION_PENDING", "Administrator access is unavailable while account deletion is pending.");
    const admin = await requireAdminRole(request.auth.userId, ["owner", "administrator", "support", "analyst", "billing", "security", "operations", "moderator"]);
    return { role: admin.role, mfaRequired: admin.mfa_required, aal: request.auth.aal, mfaSatisfied: !admin.mfa_required || request.auth.aal === "aal2" };
  });
  app.post("/v1/account/delete", async (request) => {
    z.object({ confirmation: z.literal("DELETE MY ACCOUNT") }).strict().parse(request.body);
    return scheduleDeletion(request, { workspaces: [], projects: [] }, true);
  });

  app.get("/v1/account/deletion", async (request) => {
    const deletion = await query(`select status,current_step,scheduled_for,requested_at,cancelled_at,processing_started_at,completed_at,last_error from account_deletion_requests where user_id=$1`, [request.auth.userId]);
    return { deletion: deletion.rows[0] || null, ownership: await ownershipSummary(request.auth.userId) };
  });

  app.post("/v1/account/deletion", async (request) => {
    const input = z.object({ confirmation: z.literal("DELETE MY ACCOUNT"), workspaces: z.array(deletionActionSchema).max(100), projects: z.array(deletionActionSchema).max(500) }).strict().parse(request.body);
    return scheduleDeletion(request, { workspaces: input.workspaces, projects: input.projects });
  });

  app.delete("/v1/account/deletion", async (request) => {
    if (request.auth.status !== "deletion_pending") throw new ApiError(409, "DELETION_NOT_PENDING", "There is no pending deletion to cancel.");
    await transaction(async (client) => {
      const result = await client.query(`update account_deletion_requests set status='cancelled',cancelled_at=now(),current_step='cancelled',updated_at=now() where user_id=$1 and status='pending' and scheduled_for>now() returning id`, [request.auth.userId]);
      if (!result.rowCount) throw new ApiError(409, "DELETION_CANNOT_CANCEL", "Deletion has already started and can no longer be cancelled automatically.");
      await client.query(`update profiles set status='active',updated_at=now() where id=$1 and status='deletion_pending'`, [request.auth.userId]);
      await client.query(`update jobs set status='cancelled',cancel_requested_at=now(),updated_at=now() where idempotency_key=$1 and status in ('queued','retry')`, [`account.delete:${request.auth.userId}`]);
      await writeAudit({ actorId: request.auth.userId, action: "account.deletion_cancelled", targetType: "profile", targetId: request.auth.userId, requestId: request.id, ip: request.ip }, client);
    });
    return { cancelled: true };
  });
}
