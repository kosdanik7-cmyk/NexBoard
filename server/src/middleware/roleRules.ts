export const ROLE_RANK: Record<string, number> = { viewer: 1, commenter: 2, editor: 3, admin: 4, owner: 5 };

export function roleAllows(actual: string | null | undefined, required: keyof typeof ROLE_RANK) {
  return (ROLE_RANK[String(actual || "").toLowerCase()] || 0) >= (ROLE_RANK[required] ?? 99);
}
