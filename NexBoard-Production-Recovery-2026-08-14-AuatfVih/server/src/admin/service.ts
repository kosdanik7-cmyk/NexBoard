import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";

export async function adminOverview() {
  const [users, projects, live, liveRoutes, liveProjects, liveDevices, operations, saves, uploads, storage, subscriptions, planDistribution, jobs, errors, latency, webhooks] = await Promise.all([
    query(`select count(*)::int total,count(*) filter(where created_at>=current_date)::int new_today,count(*) filter(where created_at>=date_trunc('month',now()))::int new_month,
      count(*) filter(where last_seen_at>=now()-interval '1 day')::int dau,count(*) filter(where last_seen_at>=now()-interval '7 days')::int wau,count(*) filter(where last_seen_at>=now()-interval '30 days')::int mau from profiles`),
    query(`select count(*) filter(where deleted_at is null)::int total,count(*) filter(where created_at>=current_date and deleted_at is null)::int created_today,
      count(*) filter(where updated_at>=now()-interval '30 days' and deleted_at is null)::int active from projects`),
    query(`select count(distinct user_id)::int users,count(*)::int connections from live_sessions where disconnected_at is null and last_activity_at>=now()-interval '2 minutes'`),
    query(`select route,count(distinct user_id)::int users,count(*)::int connections from live_sessions where disconnected_at is null and last_activity_at>=now()-interval '2 minutes' group by route order by connections desc limit 25`),
    query(`select ls.project_id,p.name,count(distinct ls.user_id)::int users,count(*)::int connections from live_sessions ls left join projects p on p.id=ls.project_id where ls.project_id is not null and ls.disconnected_at is null and ls.last_activity_at>=now()-interval '2 minutes' group by ls.project_id,p.name order by connections desc limit 25`),
    query(`select device_category,count(distinct user_id)::int users,count(*)::int connections from live_sessions where disconnected_at is null and last_activity_at>=now()-interval '2 minutes' group by device_category order by connections desc`),
    query(`select count(*) filter(where created_at>=now()-interval '1 minute')::int per_minute,
      count(*) filter(where status='conflict' and created_at>=now()-interval '1 day')::int conflicts from project_operations`),
    query(`select (select count(*) from usage_events where event_name='save_failed' and created_at>=current_date)::int failed,
      (select count(*) from usage_events where event_name='offline_recovery_completed' and created_at>=current_date)::int offline_recoveries,
      (select count(*) from project_operations where status in ('applied','duplicate') and created_at>=current_date)::int succeeded`),
    query(`select count(*)::int total,count(*) filter(where status='failed')::int failed,coalesce(sum(size_bytes),0)::bigint bytes from assets where created_at>=current_date`),
    query(`select coalesce(sum(size_bytes),0)::bigint bytes,count(*)::int assets from assets where status='ready' and deleted_at is null`),
    query(`select count(*) filter(where status='active')::int active,count(*) filter(where status='trialing')::int trials,count(*) filter(where status='past_due')::int past_due,
      count(*) filter(where status in ('canceled','incomplete_expired'))::int canceled from subscriptions`),
    query(`select plan_id,count(*)::int subscriptions from subscriptions where status in ('active','trialing','past_due') group by plan_id order by plan_id`),
    query(`select count(*) filter(where status in ('queued','retry'))::int backlog,count(*) filter(where status='failed')::int failed from jobs`),
    query(`select count(*)::int api_errors from system_metrics where metric_name='api.error' and recorded_at>=now()-interval '1 hour'`),
    query(`select coalesce(avg(value),0)::double precision average_ms,coalesce(percentile_cont(0.95) within group(order by value),0)::double precision p95_ms from system_metrics where metric_name='api.response_ms' and recorded_at>=now()-interval '1 hour'`),
    query(`select count(*) filter(where status='failed')::int failed,count(*) filter(where status='processed')::int processed,max(processed_at) last_processed_at from stripe_events where created_at>=now()-interval '7 days'`),
  ]);
  const totalSaveSignals = Number(saves.rows[0]?.failed || 0) + Number(saves.rows[0]?.succeeded || 0);
  return {
    generatedAt: new Date().toISOString(), users: users.rows[0], projects: projects.rows[0],
    live: { ...live.rows[0], byRoute: liveRoutes.rows, byProject: liveProjects.rows, byDevice: liveDevices.rows }, operations: operations.rows[0],
    saves: { ...saves.rows[0], successRate: totalSaveSignals ? Math.max(0, 1 - Number(saves.rows[0]?.failed || 0) / totalSaveSignals) : 1 },
    uploads: uploads.rows[0], storage: storage.rows[0], subscriptions: { ...subscriptions.rows[0], distribution: planDistribution.rows },
    jobs: jobs.rows[0], errors: errors.rows[0], latency: latency.rows[0], webhooks: webhooks.rows[0],
  };
}

export async function listUsers(search = "", limit = 100, offset = 0) {
  const result = await query(
    `select p.id,p.email,p.full_name,p.status,p.default_workspace_id,p.created_at,p.last_seen_at,p.migration_status,
      coalesce(w.workspace_count,0)::int workspace_count,coalesce(pr.project_count,0)::int project_count,
      coalesce(a.storage_bytes,0)::bigint storage_bytes,s.plan_id,s.subscription_status,bc.stripe_customer_id
     from profiles p
     left join lateral (select count(*)::int workspace_count from workspace_members wm where wm.user_id=p.id) w on true
     left join lateral (select count(*)::int project_count from projects x where x.owner_id=p.id and x.deleted_at is null) pr on true
     left join lateral (select coalesce(sum(size_bytes),0)::bigint storage_bytes from assets x where x.owner_id=p.id and x.deleted_at is null) a on true
     left join lateral (select stripe_customer_id from billing_customers x where x.user_id=p.id order by x.created_at desc limit 1) bc on true
     left join lateral (select plan_id,status subscription_status from subscriptions x where x.user_id=p.id order by (x.status in ('active','trialing','past_due')) desc,x.updated_at desc limit 1) s on true
     where ($1='' or p.email ilike '%'||$1||'%' or p.full_name ilike '%'||$1||'%')
     order by p.created_at desc limit $2 offset $3`, [search, limit, offset],
  );
  return result.rows;
}

export async function updateUserStatus(adminId: string, userId: string, status: "active" | "suspended", reason: string, requestId: string, ip: string) {
  if (adminId === userId && status === "suspended") throw new ApiError(400, "SELF_SUSPEND_FORBIDDEN", "You cannot suspend your own account.");
  return transaction(async (client) => {
    const before = await client.query(`select id,email,status from profiles where id=$1 for update`, [userId]);
    if (!before.rows[0]) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    const after = await client.query(`update profiles set status=$2,updated_at=now() where id=$1 returning id,email,status`, [userId, status]);
    await writeAudit({ actorId: adminId, action: status === "suspended" ? "user.suspend" : "user.reactivate", targetType: "profile", targetId: userId, reason, requestId, ip, before: before.rows[0], after: after.rows[0] }, client);
    return after.rows[0];
  });
}

export async function adjustEntitlements(adminId: string, workspaceId: string, patch: Record<string, unknown>, reason: string, requestId: string, ip: string) {
  return transaction(async (client) => {
    const record = await client.query(`select * from subscriptions where workspace_id=$1 order by updated_at desc limit 1 for update`, [workspaceId]);
    if (!record.rows[0]) throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "A subscription record is required before adding an override.");
    const next = { ...(record.rows[0].entitlements || {}), ...patch };
    await client.query(`update subscriptions set entitlements=$2::jsonb,updated_at=now() where id=$1`, [record.rows[0].id, JSON.stringify(next)]);
    await writeAudit({ actorId: adminId, action: "entitlements.adjust", targetType: "workspace", targetId: workspaceId, reason, requestId, ip, before: record.rows[0].entitlements, after: next }, client);
    return next;
  });
}
