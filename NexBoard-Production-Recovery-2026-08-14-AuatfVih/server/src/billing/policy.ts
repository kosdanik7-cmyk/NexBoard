const ENTITLED_STATUSES = new Set(["active", "trialing"]);

export function checkoutIdempotencyKey(workspaceId: string, operationId: string) {
  return `checkout:${workspaceId}:${operationId}`;
}

export function subscriptionHasAccess(input: {
  status: string;
  periodEnd?: Date | null;
  gracePeriodDays?: number;
  now?: Date;
}) {
  if (ENTITLED_STATUSES.has(input.status)) return true;
  if (input.status !== "past_due") return false;
  const periodEnd = input.periodEnd?.getTime();
  if (!periodEnd) return false;
  const graceDays = Math.max(0, Math.floor(input.gracePeriodDays || 0));
  return periodEnd + graceDays * 86_400_000 > (input.now || new Date()).getTime();
}
