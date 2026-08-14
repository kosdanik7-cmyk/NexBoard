import type { PoolClient } from "pg";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { storageWouldExceed, uploadLimitForMime, type Entitlements } from "./entitlementRules.js";
import { planEntitlements } from "@nexboard/contracts";

export type { Entitlements } from "./entitlementRules.js";

export async function workspaceEntitlements(workspaceId: string, client?: PoolClient): Promise<Entitlements> {
  const sql = `select coalesce(s.plan_id,w.plan_id,'free') plan_id,coalesce(s.seat_count,1) seat_count
     from workspaces w
     left join lateral (select plan_id,seat_count,updated_at from subscriptions where workspace_id=w.id and status in ('active','trialing','past_due') order by updated_at desc limit 1) s on true
     where w.id=$1 and w.deleted_at is null order by s.updated_at desc nulls last limit 1`;
  const result = client ? await client.query<{ plan_id: string; seat_count: number }>(sql, [workspaceId]) : await query<{ plan_id: string; seat_count: number }>(sql, [workspaceId]);
  const planId = result.rows[0]?.plan_id || "free";
  const entitlements = planEntitlements(planId) as Entitlements;
  if (planId !== "business") return entitlements;
  const seats = Math.max(2, Number(result.rows[0]?.seat_count || 2));
  return {
    ...entitlements,
    storage_bytes: Number(entitlements.storage_bytes_per_seat || 0) * seats,
    ai_monthly_requests: Number(entitlements.ai_monthly_requests_per_seat || 0) * seats,
    paid_seats: seats,
  } as Entitlements;
}

export async function workspacePlan(workspaceId: string, client?: PoolClient) {
  const sql = `select coalesce(s.plan_id,w.plan_id,'free') plan_id from workspaces w left join subscriptions s on s.workspace_id=w.id and s.status in ('active','trialing','past_due') where w.id=$1 and w.deleted_at is null order by s.updated_at desc nulls last limit 1`;
  const result = client ? await client.query<{ plan_id: string }>(sql, [workspaceId]) : await query<{ plan_id: string }>(sql, [workspaceId]);
  if (!result.rows[0]) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  return { planId: result.rows[0].plan_id, entitlements: await workspaceEntitlements(workspaceId, client) };
}

export async function reserveMonthlyUsage(workspaceId: string, counterKey: string, limit: number, unlimited = false) {
  if (!unlimited && limit <= 0) return false;
  return transaction(async (client) => {
    const periodStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10);
    await client.query(`insert into usage_counters(workspace_id,period_start,counter_key,value) values($1,$2,$3,0) on conflict do nothing`, [workspaceId, periodStart, counterKey]);
    const reserved = await client.query(`update usage_counters set value=value+1,updated_at=now() where workspace_id=$1 and period_start=$2 and counter_key=$3 and ($4::boolean or value<$5) returning value`, [workspaceId, periodStart, counterKey, unlimited, Math.max(0, limit)]);
    return Boolean(reserved.rowCount);
  });
}

export async function reconcileStorageUsage(workspaceId: string, client?: PoolClient) {
  const sql = `with categories as (
      select coalesce(storage_category,'other') category,count(*)::bigint asset_count,
        coalesce(sum(case when counts_toward_quota then size_bytes else 0 end),0)::bigint bytes,
        coalesce(sum(size_bytes),0)::bigint physical_bytes
      from assets where workspace_id=$1 and deleted_at is null group by 1
    ), summary as (
      select coalesce(jsonb_object_agg(category,jsonb_build_object('asset_count',asset_count,'bytes',bytes,'physical_bytes',physical_bytes)),'{}'::jsonb) breakdown
      from categories
    ), totals as (
      select coalesce(sum(case when counts_toward_quota then size_bytes else 0 end),0)::bigint total_bytes,count(*)::bigint asset_count
      from assets where workspace_id=$1 and deleted_at is null
    )
    insert into storage_usage(workspace_id,total_bytes,asset_count,breakdown,reconciliation_status,reconciliation_details,reconciled_at,updated_at)
    select $1,totals.total_bytes,totals.asset_count,summary.breakdown,'complete',jsonb_build_object('catalogue','storage-v1'),now(),now() from totals,summary
    on conflict(workspace_id) do update set total_bytes=excluded.total_bytes,asset_count=excluded.asset_count,
      breakdown=excluded.breakdown,reconciliation_status='complete',reconciliation_details=excluded.reconciliation_details,
      reconciled_at=excluded.reconciled_at,updated_at=now()
    returning *`;
  const result = client ? await client.query(sql, [workspaceId]) : await query(sql, [workspaceId]);
  return result.rows[0];
}

export async function assertUploadAllowed(input: { workspaceId: string; mimeType: string; sizeBytes: number }, client?: PoolClient) {
  // Serialise quota allocation per workspace. Upload initiation calls this in
  // the same transaction that creates the expiring reservation row.
  const planQuery = `select plan_id from workspaces where id=$1 and deleted_at is null${client ? " for update" : ""}`;
  const planResult = client ? await client.query<{ plan_id: string }>(planQuery, [input.workspaceId]) : await query<{ plan_id: string }>(planQuery, [input.workspaceId]);
  if (!planResult.rows[0]) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  const entitlements = await workspaceEntitlements(input.workspaceId, client);
  const typeLimit = uploadLimitForMime(entitlements, input.mimeType);
  if (typeLimit > 0 && input.sizeBytes > typeLimit) throw new ApiError(413, "FILE_LIMIT_EXCEEDED", "This file exceeds the plan limit.", { limit: typeLimit });
  const sql = `select
      coalesce((select sum(size_bytes) from assets where workspace_id=$1 and counts_toward_quota and status in ('ready','processing','quarantined','failed') and deleted_at is null),0)::text used,
      coalesce((select sum(expected_size) from upload_sessions where workspace_id=$1 and state='pending' and expires_at>now()),0)::text reserved`;
  const usage = client ? await client.query<{ used: string; reserved: string }>(sql, [input.workspaceId]) : await query<{ used: string; reserved: string }>(sql, [input.workspaceId]);
  const storageLimit = Number(entitlements.storage_bytes || 0);
  const used = Number(usage.rows[0]?.used || 0);
  const reserved = Number(usage.rows[0]?.reserved || 0);
  if (storageWouldExceed(storageLimit, used + reserved, input.sizeBytes)) throw new ApiError(403, "STORAGE_QUOTA_EXCEEDED", "This upload would exceed the workspace storage allowance.", { used, reserved, limit: storageLimit });
  return { entitlements, used, reserved, storageLimit };
}
