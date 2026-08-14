export const STORAGE_CATEGORIES = [
  "images", "video", "audio", "pdfs", "office_documents", "spreadsheets",
  "code_text", "derivatives", "ai_artifacts", "other",
] as const;

export type StorageCategory = typeof STORAGE_CATEGORIES[number];

type AssetClassificationInput = {
  mimeType?: string | null;
  originalName?: string | null;
  signature?: Buffer | null;
  purpose?: string | null;
  metadata?: Record<string, unknown> | null;
};

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "audio/mp3": "audio/mpeg",
  "audio/x-wav": "audio/wav",
  "audio/x-m4a": "audio/mp4",
  "video/x-m4v": "video/mp4",
  "application/x-pdf": "application/pdf",
  "text/x-csv": "text/csv",
};

const extensionOf = (name = "") => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";

export function normalizeMimeType(value = "") {
  const mime = value.toLowerCase().split(";", 1)[0]?.trim() || "";
  return MIME_ALIASES[mime] || mime || "application/octet-stream";
}

function signatureMime(signature?: Buffer | null) {
  if (!signature?.length) return null;
  const hex = signature.toString("hex");
  const ascii = signature.toString("ascii");
  if (hex.startsWith("89504e470d0a1a0a")) return "image/png";
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (ascii.startsWith("GIF87a") || ascii.startsWith("GIF89a")) return "image/gif";
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP") return "image/webp";
  if (ascii.startsWith("%PDF-")) return "application/pdf";
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WAVE") return "audio/wav";
  if (ascii.startsWith("ID3") || /^fff[23b]/.test(hex)) return "audio/mpeg";
  if (hex.startsWith("1a45dfa3")) return "application/webm";
  if (ascii.slice(4, 8) === "ftyp") return "application/mp4";
  if (hex.startsWith("504b0304") || hex.startsWith("504b0506") || hex.startsWith("504b0708")) return "application/zip";
  if (hex.startsWith("d0cf11e0a1b11ae1")) return "application/x-ole-storage";
  return null;
}

export function classifyStorageAsset(input: AssetClassificationInput): {
  category: StorageCategory;
  verifiedMimeType: string;
  reason: "purpose" | "signature" | "mime" | "extension" | "unknown";
  countsTowardQuota: boolean;
} {
  const extension = extensionOf(input.originalName || "");
  const declaredMime = normalizeMimeType(input.mimeType || "");
  const detectedMime = signatureMime(input.signature);
  const metadataPurpose = String(input.purpose || input.metadata?.storagePurpose || input.metadata?.assetPurpose || input.metadata?.purpose || "").toLowerCase();

  if (/thumbnail|preview|derivative|waveform|poster|transcode/.test(metadataPurpose)) {
    return { category: "derivatives", verifiedMimeType: detectedMime || declaredMime, reason: "purpose", countsTowardQuota: false };
  }
  if (/^ai(?:_|-)|ai_artifact|generated_ai/.test(metadataPurpose)) {
    return { category: "ai_artifacts", verifiedMimeType: detectedMime || declaredMime, reason: "purpose", countsTowardQuota: true };
  }

  const verifiedMimeType = detectedMime && detectedMime !== "application/zip" && detectedMime !== "application/x-ole-storage"
    ? detectedMime
    : declaredMime;
  const reason = detectedMime ? "signature" as const : declaredMime !== "application/octet-stream" ? "mime" as const : "extension" as const;

  if (verifiedMimeType.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "avif", "svg"].includes(extension))
    return { category: "images", verifiedMimeType, reason, countsTowardQuota: true };
  if (verifiedMimeType === "application/pdf" || extension === "pdf")
    return { category: "pdfs", verifiedMimeType: "application/pdf", reason, countsTowardQuota: true };
  if (verifiedMimeType.startsWith("video/") || ["mp4", "m4v", "mov", "webm", "avi", "mkv"].includes(extension))
    return { category: "video", verifiedMimeType, reason, countsTowardQuota: true };
  if (verifiedMimeType.startsWith("audio/") || ["mp3", "wav", "m4a", "aac", "ogg", "oga", "webma", "flac"].includes(extension))
    return { category: "audio", verifiedMimeType, reason, countsTowardQuota: true };
  if (["xls", "xlsx", "xlsm", "ods", "csv"].includes(extension) || /spreadsheet|ms-excel|text\/csv/.test(verifiedMimeType))
    return { category: "spreadsheets", verifiedMimeType, reason, countsTowardQuota: true };
  if (["doc", "docx", "odt", "rtf", "ppt", "pptx", "ppsx", "odp"].includes(extension) || /wordprocessing|msword|presentation|powerpoint|opendocument\.(text|presentation)|rtf/.test(verifiedMimeType))
    return { category: "office_documents", verifiedMimeType, reason, countsTowardQuota: true };
  if (verifiedMimeType.startsWith("text/") || /json|javascript|typescript|xml|yaml|toml|graphql|x-nexboard/.test(verifiedMimeType) || ["txt", "md", "json", "nexboard", "js", "jsx", "ts", "tsx", "css", "html", "xml", "yaml", "yml", "toml", "sql", "py", "java", "c", "cpp", "h", "hpp", "go", "rs", "rb", "php", "swift", "kt", "scala", "sh"].includes(extension))
    return { category: "code_text", verifiedMimeType, reason, countsTowardQuota: true };
  return { category: "other", verifiedMimeType, reason: reason === "extension" && !extension ? "unknown" : reason, countsTowardQuota: true };
}
