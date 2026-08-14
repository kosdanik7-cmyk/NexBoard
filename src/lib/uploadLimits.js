// ─────────────────────────────────────────────────────────────────────────────
// SINGLE SOURCE OF TRUTH for upload restrictions.
// Every upload surface (canvas toolbar, asset library, mobile, drag & drop)
// validates through here so limits can never drift between components.
// ─────────────────────────────────────────────────────────────────────────────

import { PLAN_CATALOGUE, getPlan } from "@nexboard/contracts";
const MB = 1024 * 1024;

// Per-plan maximum size for a single file, by category.
export const FILE_LIMITS = Object.fromEntries(Object.entries(PLAN_CATALOGUE).map(([id, plan]) => [id, {
  image: plan.maxImageBytes ?? Number.MAX_SAFE_INTEGER,
  pdf: plan.maxPdfBytes ?? Number.MAX_SAFE_INTEGER,
  office: plan.maxOfficeBytes ?? Number.MAX_SAFE_INTEGER,
  video: plan.maxVideoBytes ?? Number.MAX_SAFE_INTEGER,
  audio: plan.maxAudioBytes ?? Number.MAX_SAFE_INTEGER,
  other: plan.maxFileBytes ?? Number.MAX_SAFE_INTEGER,
}]));

// Maximum number of files accepted in one upload action.
export const MAX_FILES_PER_UPLOAD = Object.fromEntries(Object.entries(PLAN_CATALOGUE).map(([id, plan]) => [id, plan.maxFilesPerUpload]));

// Video duration ceiling (seconds) — long videos stay expensive even when small.
export const MAX_VIDEO_SECONDS = Object.fromEntries(Object.entries(PLAN_CATALOGUE).map(([id, plan]) => [id, plan.maxVideoDurationSeconds ?? Infinity]));

// Images above this pixel count are downscaled before upload (never rejected).
export const MAX_IMAGE_PIXELS = 24_000_000; // ~6000 × 4000
export const COMPRESS_ABOVE_BYTES = 1.5 * MB;

const SUPPORTED = {
  image: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "image/avif"],
  pdf: ["application/pdf"],
  video: ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"],
  audio: ["audio/mpeg", "audio/mp3", "audio/wav", "audio/webm", "audio/ogg", "audio/mp4", "audio/x-m4a"],
  office: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword", "application/vnd.oasis.opendocument.text", "application/rtf", "text/rtf", "text/plain",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "application/vnd.ms-excel.sheet.macroenabled.12", "application/vnd.oasis.opendocument.spreadsheet", "text/csv",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.slideshow", "application/vnd.oasis.opendocument.presentation",
  ],
  code: ["application/json", "application/javascript", "application/xml", "application/graphql", "text/javascript", "text/typescript", "text/css", "text/html", "text/markdown", "text/xml", "text/yaml", "application/yaml"],
};

export function categoryOf(file) {
  const type = (file?.type || "").toLowerCase();
  if (SUPPORTED.pdf.includes(type)) return "pdf";
  if (SUPPORTED.office.includes(type) || /\.(docx?|odt|rtf|txt|xlsx?|xlsm|ods|csv|pptx?|ppsx|odp)$/i.test(file?.name || "")) return "office";
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  return "other";
}

export function isSupported(file) {
  const type = (file?.type || "").toLowerCase();
  const supportedExtension = /\.(docx?|odt|rtf|txt|xlsx?|xlsm|ods|csv|pptx?|ppsx|odp|md|json|jsx?|tsx?|css|html?|xml|ya?ml|toml|sql|py|java|cpp?|h|hpp|go|rs|rb|php|swift|kt|scala|sh)$/i.test(file.name || "");
  if (!type && !supportedExtension) return false;
  if (/\.(zip|rar|7z|tar|gz|exe|dmg|msi|apk)$/i.test(file.name || "")) return false;
  return supportedExtension || Object.values(SUPPORTED).some((list) => list.includes(type));
}

export function limitFor(plan, category) {
  const table = FILE_LIMITS[plan] || FILE_LIMITS.free;
  return table[category] ?? table.other;
}

export function formatLimit(bytes) {
  if (!Number.isFinite(bytes) || bytes >= Number.MAX_SAFE_INTEGER / 2) return "Unlimited";
  const mb = bytes / MB;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

const PLAN_LABEL = { free: "Free", pro: "Pro", ultra: "Ultra", enterprise: "Enterprise" };

/**
 * Validate one file against the plan's rules.
 * Returns { ok: true, category } or { ok: false, reason, upgradable }.
 */
export function validateFile(file, plan = "free") {
  if (!isSupported(file)) {
    return { ok: false, reason: `“${file.name}” isn’t a supported file type. Upload an image, PDF, Office document, video or audio file.`, upgradable: false };
  }
  const category = categoryOf(file);
  const max = limitFor(plan, category);
  if (file.size > max) {
    const label = { image: "image", pdf: "PDF", office: "Office file", video: "video", audio: "audio file", other: "file" }[category];
    return {
      ok: false,
      category,
      reason: `This ${label} is ${formatLimit(file.size)} — larger than the ${formatLimit(max)} ${PLAN_LABEL[plan] || "Free"} plan limit.`,
      upgradable: plan !== "ultra",
    };
  }
  return { ok: true, category };
}

/** Validate a whole batch — enforces the per-action file count. */
export function validateBatch(files, plan = "free") {
  const max = MAX_FILES_PER_UPLOAD[plan] || MAX_FILES_PER_UPLOAD.free;
  if (files.length > max) {
    return { ok: false, reason: `You can upload up to ${max} files at once on the ${PLAN_LABEL[plan] || "Free"} plan.`, upgradable: plan !== "ultra" };
  }
  return { ok: true };
}

/** Read a video's duration locally so long videos are rejected before uploading. */
export function readVideoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(video.duration || 0); };
    video.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
    video.src = url;
  });
}

export function videoTooLong(seconds, plan = "free") {
  const max = MAX_VIDEO_SECONDS[plan] || MAX_VIDEO_SECONDS.free;
  if (!seconds || seconds <= max) return null;
  return `This video is ${Math.round(seconds / 60)} minutes long — the ${PLAN_LABEL[plan] || "Free"} plan supports up to ${Math.round(max / 60)} minutes.`;
}

/** Human-readable summary shown in upload areas before the user picks a file. */
export function uploadHint(plan = "free") {
  const table = FILE_LIMITS[plan] || FILE_LIMITS.free;
  const planName = getPlan(plan).displayName;
  return `${planName}: images ${formatLimit(table.image)} · Office/PDF ${formatLimit(table.office)} · video ${formatLimit(table.video)} · ${MAX_FILES_PER_UPLOAD[plan] || 5} at once`;
}
