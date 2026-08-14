import type { PoolClient } from "pg";
import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { ROLE_RANK, roleAllows } from "./roleRules.js";

export { ROLE_RANK, roleAllows } from "./roleRules.js";

export type ProjectRole = keyof typeof ROLE_RANK;

export function projectCapabilities(role: string | null | undefined) {
  const normalized = String(role || "").toLowerCase() as ProjectRole;
  const canView = roleAllows(normalized, "viewer");
  const canComment = roleAllows(normalized, "commenter");
  const canEdit = roleAllows(normalized, "editor");
  const canAdminister = roleAllows(normalized, "admin");
  const isOwner = normalized === "owner";
  return {
    role: canView ? normalized : null,
    canView,
    canComment,
    canEdit,
    canStartMeeting: canEdit,
    canInvite: canAdminister,
    canManageMembers: canAdminister,
    canConfigureSharing: canAdminister,
    canManageProject: canAdminister,
    canDeleteProject: isOwner,
    canTransferOwnership: isOwner,
  } as const;
}

export async function projectRole(projectId: string, userId: string, client?: PoolClient) {
  const sql = `select effective_project_role($1::uuid, $2::uuid) as role`;
  const result = client ? await client.query<{ role: string }>(sql, [projectId, userId]) : await query<{ role: string }>(sql, [projectId, userId]);
  return result.rows[0]?.role || null;
}

export async function requireProjectRole(projectId: string, userId: string, required: keyof typeof ROLE_RANK, client?: PoolClient) {
  const role = await projectRole(projectId, userId, client);
  if (!roleAllows(role, required)) throw new ApiError(403, "PROJECT_PERMISSION_DENIED", `This action requires ${required} project access.`);
  return role;
}

export async function requireAdminRole(userId: string, allowed: string[] = ["owner", "administrator"]) {
  const result = await query<{ role: string; mfa_required: boolean }>(
    `select role, mfa_required from admin_roles where user_id = $1 and revoked_at is null`, [userId],
  );
  const record = result.rows[0];
  if (!record || !allowed.includes(record.role)) throw new ApiError(403, "ADMIN_REQUIRED", "Administrator access is required.");
  return record;
}
