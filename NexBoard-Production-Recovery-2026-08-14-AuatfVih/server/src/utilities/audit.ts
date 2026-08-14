import type { PoolClient } from "pg";
import { query } from "../database/pool.js";

export type AuditInput = {
  actorId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string | null;
  workspaceId?: string | null;
  reason?: string | null;
  requestId?: string | null;
  ip?: string | null;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
};

export async function writeAudit(input: AuditInput, client?: PoolClient) {
  const sql = `insert into audit_logs(actor_id, action, target_type, target_id, workspace_id, reason, request_id, ip_address, before_value, after_value, metadata)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb)`;
  const values = [input.actorId || null, input.action, input.targetType || null, input.targetId || null, input.workspaceId || null,
    input.reason || null, input.requestId || null, input.ip || null, JSON.stringify(input.before ?? null),
    JSON.stringify(input.after ?? null), JSON.stringify(input.metadata || {})];
  if (client) await client.query(sql, values);
  else await query(sql, values);
}
