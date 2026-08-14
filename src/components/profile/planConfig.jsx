import { PLAN_CATALOGUE } from "@nexboard/contracts";

const entries = Object.entries(PLAN_CATALOGUE);
const toMb = (bytes) => bytes == null ? Infinity : bytes / (1024 * 1024);
const storageLabel = (bytes) => {
  if (bytes == null) return "Unlimited";
  const gb = bytes / (1024 ** 3);
  return gb >= 1 ? `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB` : `${Math.round(bytes / (1024 ** 2))} MB`;
};

export const AI_REQUESTS = Object.fromEntries(entries.map(([id, plan]) => [id, plan.aiMonthlyRequests ?? Infinity]));
export const STORAGE_MB = Object.fromEntries(entries.map(([id, plan]) => [id, toMb(plan.storageBytes)]));
export const STORAGE_LABEL = Object.fromEntries(entries.map(([id, plan]) => [id, storageLabel(plan.storageBytes)]));
export const AI_MODEL = Object.fromEntries(entries.map(([id, plan]) => [id, plan.aiModelLabel]));
export const AI_VERSION = "Valentara AI 3.0";

const VISUALS = {
  free: { color: "slate", gradient: "from-slate-500 to-slate-700", border: "border-slate-200", bg: "bg-slate-50" },
  pro: { color: "purple", gradient: "from-violet-600 to-purple-700", border: "border-violet-200", bg: "bg-violet-50" },
  ultra: { color: "blue", gradient: "from-blue-600 to-cyan-500", border: "border-blue-200", bg: "bg-blue-50" },
  business: { color: "emerald", gradient: "from-emerald-600 to-teal-700", border: "border-emerald-200", bg: "bg-emerald-50" },
  enterprise: { color: "amber", gradient: "from-amber-600 to-orange-600", border: "border-amber-200", bg: "bg-amber-50" },
};

export const PLAN_META = Object.fromEntries(entries.map(([id, plan]) => [id, {
  key: id,
  label: plan.displayName,
  ...VISUALS[id],
  monthlyPrice: plan.monthlyPriceCad,
  annualPrice: plan.annualMonthlyPriceCad,
  tagline: plan.tagline,
}]));

export const PLAN_LIMITS = Object.fromEntries(entries.map(([id, plan]) => [id, {
  aiRequests: plan.aiMonthlyRequests ?? Infinity,
  aiModel: plan.aiModelLabel,
  aiContext: plan.aiContextLabel,
  collaborators: plan.collaboratorLimit ?? Infinity,
  storageMb: toMb(plan.storageBytes),
  storageLabel: storageLabel(plan.storageBytes),
  workspaces: plan.projectLimit ?? Infinity,
  workspacesLabel: plan.projectLimit == null ? "Unlimited" : `${plan.projectLimit} projects`,
  history: plan.versionRetentionDays == null ? "Unlimited history" : `${plan.versionRetentionDays}-day history`,
  export: plan.exportResolution === "4k" ? "4K" : plan.exportResolution,
  aiFileIngestion: plan.aiFileIngestion,
}]));

export const PLAN_FEATURES = Object.fromEntries(entries.map(([id, plan]) => [id, [
  `${plan.aiMonthlyRequestsPerSeat ? `${plan.aiMonthlyRequestsPerSeat} per seat` : plan.aiMonthlyRequests == null ? "Custom" : plan.aiMonthlyRequests} ${plan.aiModelLabel} requests / month`,
  `${plan.collaboratorLimit == null ? "Unlimited" : `Up to ${plan.collaboratorLimit}`} collaborators`,
  `${plan.storageBytesPerSeat ? `${storageLabel(plan.storageBytesPerSeat)} per paid seat` : storageLabel(plan.storageBytes)} storage`,
  plan.projectLimit == null ? "Unlimited projects" : `Up to ${plan.projectLimit} projects`,
  plan.versionRetentionDays == null ? "Unlimited version history" : `${plan.versionRetentionDays}-day version history`,
  `${plan.exportResolution === "4k" ? "4K" : plan.exportResolution} exports`,
  ...(plan.aiFileIngestion ? ["Valentara AI file analysis"] : ["Normal board file uploads included"]),
]]));

export const getMonthKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

export const PLAN_RANK = Object.fromEntries(entries.map(([id, plan]) => [id, plan.rank]));
