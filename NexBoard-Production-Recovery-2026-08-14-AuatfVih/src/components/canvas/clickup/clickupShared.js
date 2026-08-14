// Shared ClickUp constants used across the ClickUp Power Menu components.

// Brand-removed-background logos.
export const CLICKUP_ICON = "/clickup-icon.svg";
export const CLICKUP_WORDMARK = "/clickup-wordmark.svg";

export const STATUS_META = {
  todo: { label: "To Do", color: "#94a3b8", bg: "#f1f5f9" },
  in_progress: { label: "In Progress", color: "#2563eb", bg: "#eff6ff" },
  review: { label: "Review", color: "#d97706", bg: "#fffbeb" },
  done: { label: "Done", color: "#16a34a", bg: "#f0fdf4" },
};

export const PRIORITY_META = {
  urgent: { label: "Urgent", color: "#dc2626" },
  high: { label: "High", color: "#ea580c" },
  normal: { label: "Normal", color: "#2563eb" },
  low: { label: "Low", color: "#6b7280" },
};

export function clickupPriorityColor(p) {
  const map = { urgent: "#dc2626", high: "#ea580c", normal: "#2563eb", low: "#6b7280" };
  return map[(p || "").toLowerCase()] || "#9ca3af";
}
