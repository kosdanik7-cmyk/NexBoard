import type { PoolClient } from "pg";
import { query } from "../database/pool.js";

export async function recycleRetentionDays(workspaceId: string, client?: PoolClient) {
  const statement = `select greatest(1,coalesce((coalesce(s.entitlements,pe.entitlements)->>'recycle_retention_days')::int,7)) days
     from workspaces w left join subscriptions s on s.workspace_id=w.id and s.status in ('active','trialing','past_due')
     left join plan_entitlements pe on pe.plan_id=w.plan_id where w.id=$1 order by s.updated_at desc nulls last limit 1`;
  const result = client
    ? await client.query<{ days: number }>(statement, [workspaceId])
    : await query<{ days: number }>(statement, [workspaceId]);
  return Number(result.rows[0]?.days || 7);
}
