import { ApiError } from "../utilities/errors.js";

export type AdminCapability =
  | "overview.read" | "users.read" | "users.manage" | "billing.read" | "billing.manage"
  | "security.audit" | "storage.read" | "storage.manage" | "operations.read" | "operations.manage"
  | "analytics.read" | "content.moderate";

const ALL: ReadonlySet<AdminCapability> = new Set([
  "overview.read", "users.read", "users.manage", "billing.read", "billing.manage", "security.audit", "storage.read",
  "storage.manage", "operations.read", "operations.manage", "analytics.read", "content.moderate",
]);

export const ADMIN_CAPABILITIES: Readonly<Record<string, ReadonlySet<AdminCapability>>> = Object.freeze({
  owner: ALL,
  administrator: ALL,
  support: new Set<AdminCapability>(["overview.read", "users.read", "users.manage", "storage.read", "operations.read", "operations.manage"]),
  analyst: new Set<AdminCapability>(["overview.read", "analytics.read"]),
  billing: new Set<AdminCapability>(["overview.read", "users.read", "billing.read", "billing.manage"]),
  security: new Set<AdminCapability>(["overview.read", "users.read", "security.audit", "operations.read"]),
  operations: new Set<AdminCapability>(["overview.read", "storage.read", "storage.manage", "operations.read", "operations.manage"]),
  moderator: new Set<AdminCapability>(["overview.read", "users.read", "content.moderate"]),
});

export function adminAllows(role: string, capability: AdminCapability) {
  return Boolean(ADMIN_CAPABILITIES[role]?.has(capability));
}

export function assertAdminCapability(role: string, capability: AdminCapability) {
  if (!adminAllows(role, capability)) throw new ApiError(403, "ADMIN_SCOPE_REQUIRED", `This action requires the ${capability} administrative capability.`);
}
