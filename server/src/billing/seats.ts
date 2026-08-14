import type { PoolClient } from "pg";
import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";

export async function ensureEditingSeat(client: PoolClient, workspaceId: string, userId: string) {
  const plan = await client.query<{ plan_id: string; seat_count: number }>(
    `select coalesce(s.plan_id,w.plan_id) plan_id,greatest(2,coalesce(s.seat_count,2)) seat_count from workspaces w
     left join lateral (select plan_id,seat_count from subscriptions where workspace_id=w.id and status in ('active','trialing','past_due') order by updated_at desc limit 1) s on true
     where w.id=$1 and w.deleted_at is null for update of w`, [workspaceId],
  );
  if (plan.rows[0]?.plan_id !== "business") return { required: false };
  const existing = await client.query(`select 1 from workspace_seat_assignments where workspace_id=$1 and user_id=$2 and released_at is null`, [workspaceId, userId]);
  if (existing.rowCount) return { required: true, assigned: true };
  const used = await client.query<{ count: string }>(`select count(*)::text count from workspace_seat_assignments where workspace_id=$1 and released_at is null`, [workspaceId]);
  if (Number(used.rows[0]?.count || 0) >= Number(plan.rows[0].seat_count)) throw new ApiError(409, "BUSINESS_SEAT_REQUIRED", "No paid editing seat is available. Add a Business seat or invite this person as a commenter or viewer.", { purchased: Number(plan.rows[0].seat_count), assigned: Number(used.rows[0]?.count || 0) });
  await client.query(`insert into workspace_seat_assignments(workspace_id,user_id,assigned_by) values($1,$2,$2)
    on conflict(workspace_id,user_id) do update set released_at=null,release_reason=null,assigned_at=now()`, [workspaceId, userId]);
  return { required: true, assigned: true };
}

export async function ensureBusinessInviteCapacity(client: PoolClient, workspaceId: string, email: string) {
  const plan = await client.query<{ plan_id: string; seat_count: number }>(
    `select coalesce(s.plan_id,w.plan_id) plan_id,greatest(2,coalesce(s.seat_count,2)) seat_count from workspaces w
     left join lateral (select plan_id,seat_count from subscriptions where workspace_id=w.id and status in ('active','trialing','past_due') order by updated_at desc limit 1) s on true
     where w.id=$1 and w.deleted_at is null for update of w`, [workspaceId],
  );
  if (plan.rows[0]?.plan_id !== "business") return;
  const target = email.trim().toLowerCase();
  const demand = await client.query<{ assigned: string; reserved: string; already_reserved: boolean }>(
    `select
       (select count(*)::text from workspace_seat_assignments where workspace_id=$1 and released_at is null) assigned,
       (select count(distinct lower(i.email))::text from invitations i
          where i.workspace_id=$1 and i.status='pending' and i.expires_at>now() and i.role in ('admin','editor')
          and not exists(select 1 from profiles p join workspace_seat_assignments sa on sa.workspace_id=$1 and sa.user_id=p.id and sa.released_at is null where lower(p.email)=lower(i.email))) reserved,
       exists(select 1 from invitations where workspace_id=$1 and status='pending' and expires_at>now() and role in ('admin','editor') and lower(email)=$2) already_reserved`,
    [workspaceId, target],
  );
  const row = demand.rows[0];
  const required = Number(row?.assigned || 0) + Number(row?.reserved || 0) + (row?.already_reserved ? 0 : 1);
  if (required > Number(plan.rows[0].seat_count)) throw new ApiError(409, "BUSINESS_SEAT_REQUIRED", "No paid editing seat is available for this invitation. Add a Business seat or invite this person as a commenter or viewer.", { purchased: Number(plan.rows[0].seat_count), committed: required - 1 });
}

export async function releaseSeatWhenUnused(client: PoolClient, workspaceId: string, userId: string, reason: string) {
  const stillEditing = await client.query(`select 1 where exists(select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin','editor'))
    or exists(select 1 from project_members pm join projects p on p.id=pm.project_id where p.workspace_id=$1 and pm.user_id=$2 and pm.status='active' and pm.role in ('owner','admin','editor'))`, [workspaceId, userId]);
  if (!stillEditing.rowCount) await client.query(`update workspace_seat_assignments set released_at=now(),release_reason=$3 where workspace_id=$1 and user_id=$2 and released_at is null`, [workspaceId, userId, reason]);
}

export async function businessSeatOverview(workspaceId: string, userId: string) {
  const admin = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active' and role in ('owner','admin')`, [workspaceId, userId]);
  if (!admin.rowCount) throw new ApiError(403, "BUSINESS_SEAT_ADMIN_REQUIRED", "Workspace owner or admin access is required.");
  const [capacity, members] = await Promise.all([
    query<{ purchased: number; assigned: number; available: number }>(`select * from business_seat_capacity($1)`, [workspaceId]),
    query(`select p.id user_id,p.full_name,p.email,coalesce(wm.role,'external editor') role,sa.assigned_at
      from workspace_seat_assignments sa join profiles p on p.id=sa.user_id left join workspace_members wm on wm.workspace_id=sa.workspace_id and wm.user_id=sa.user_id and wm.status='active'
      where sa.workspace_id=$1 and sa.released_at is null order by sa.assigned_at`, [workspaceId]),
  ]);
  const row = capacity.rows[0] || { purchased: 0, assigned: 0, available: 0 };
  return { planId: row.purchased ? "business" : null, purchased: Number(row.purchased), assigned: Number(row.assigned), available: Number(row.available), members: members.rows };
}
