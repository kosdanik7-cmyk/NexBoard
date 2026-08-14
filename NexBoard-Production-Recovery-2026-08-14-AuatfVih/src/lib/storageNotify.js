import { base44 } from "@/api/base44Client";
import { getMonthKey } from "@/components/profile/planConfig";

// ─────────────────────────────────────────────────────────────────────────────
// Storage quota notifications.
// Checks a user's current storage usage and, when they cross 80% or 90% of their
// plan limit, creates an in-app Notification (deduped per threshold per month so
// the user isn't spammed with the same alert).
// ─────────────────────────────────────────────────────────────────────────────

export async function checkStorageQuota({ email, usedBytes, limitBytes, projectId = "" }) {
  if (!email || !limitBytes) return;
  const pct = (usedBytes / limitBytes) * 100;

  let threshold = null;
  if (pct >= 90) threshold = 90;
  else if (pct >= 80) threshold = 80;
  if (!threshold) return;

  const month = getMonthKey();
  const dedupeKey = `storage-${threshold}-${month}`;

  // Skip if we've already sent this exact alert this month.
  const existing = await base44.entities.Notification
    .filter({ user_email: email, dedupe_key: dedupeKey })
    .catch(() => []);
  if (existing.length > 0) return;

  const critical = threshold === 90;
  await base44.entities.Notification.create({
    user_email: email,
    type: critical ? "storage_critical" : "storage_warning",
    title: critical ? "Storage almost full" : "Storage running low",
    message: critical
      ? `You've used ${Math.round(pct)}% of your storage. Delete some assets or upgrade your plan to keep importing.`
      : `You've used ${Math.round(pct)}% of your storage. Consider clearing unused assets soon.`,
    project_id: projectId || "",
    read: false,
    dedupe_key: dedupeKey,
  }).catch(() => {});
}
