import { parseOfficeContent } from "./officeImportParser.js";
import { defaultSizeFor } from "../components/canvas/objectSizeRegistry.js";

const OFFICE_DEFINITIONS = {
  document: {
    extensions: ["docx", "doc", "odt", "rtf", "txt"],
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/msword",
      "application/vnd.oasis.opendocument.text",
      "application/rtf",
      "text/rtf",
      "text/plain",
    ],
  },
  spreadsheet: {
    extensions: ["xlsx", "xls", "xlsm", "ods", "csv", "tsv"],
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "application/vnd.ms-excel.sheet.macroenabled.12",
      "application/vnd.oasis.opendocument.spreadsheet",
      "text/csv",
      "text/tab-separated-values",
    ],
  },
  presentation: {
    extensions: ["pptx", "ppt", "ppsx", "odp"],
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
      "application/vnd.oasis.opendocument.presentation",
    ],
    aspectRatio: 16 / 9,
  },
};

const byExtension = new Map();
const byMimeType = new Map();
Object.entries(OFFICE_DEFINITIONS).forEach(([kind, definition]) => {
  definition.extensions.forEach((extension) => byExtension.set(extension, kind));
  definition.mimeTypes.forEach((mimeType) => byMimeType.set(mimeType.toLowerCase(), kind));
});

export const OFFICE_FILE_ACCEPT = Object.values(OFFICE_DEFINITIONS)
  .flatMap((definition) => definition.extensions.map((extension) => `.${extension}`))
  .join(",");

export function fileExtension(name = "") {
  const match = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] || "";
}

export function detectOfficeKind({ name = "", type = "", mimeType = "", original_name: originalName = "" } = {}) {
  const normalizedMime = String(type || mimeType).toLowerCase().split(";")[0];
  return byMimeType.get(normalizedMime) || byExtension.get(fileExtension(name || originalName)) || null;
}

export function officeDefinition(kind) {
  return OFFICE_DEFINITIONS[kind] || null;
}

export function createOfficeCanvasObject(asset, file, position = { x: 200, y: 120 }) {
  const sourceName = file?.name || asset?.original_name || asset?.file_name || "Office file";
  const mimeType = file?.type || asset?.mime_type || asset?.file_type || "application/octet-stream";
  const kind = detectOfficeKind({ name: sourceName, type: mimeType });
  if (!kind) return null;
  const definition = officeDefinition(kind);
  const size = defaultSizeFor("office", kind);
  const common = {
    id: `office_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    x: position.x,
    y: position.y,
    w: size.w,
    h: size.h,
    aspectRatio: definition.aspectRatio || null,
    title: sourceName.replace(/\.[^.]+$/, ""),
    originalFilename: sourceName,
    mimeType,
    fileExtension: fileExtension(sourceName),
    assetId: asset?.id || asset?.asset_id || null,
    asset_id: asset?.id || asset?.asset_id || null,
    src: asset?.file_url || asset?.url || asset?.asset_url || null,
    revision: 1,
    status: asset?.status === "processing" ? "processing" : "ready",
    sourceProvider: asset?.source_provider || "upload",
    sourceFileId: asset?.source_file_id || null,
    sourceModifiedTime: asset?.source_modified_time || null,
    sourceUrl: asset?.source_url || null,
    importedAt: new Date().toISOString(),
    currentPage: 1,
  };
  return { ...common, type: "office", officeKind: kind };
}

export async function createNativeOfficeCanvasObject(asset, file, position = { x: 200, y: 120 }) {
  const common = createOfficeCanvasObject(asset, file, position);
  if (!common) return null;
  // The uploaded source is always primary truth. Conversion is a separate,
  // explicit user action from the Office object so source fidelity is never
  // implied by a flattened browser preview.
  return { ...common, sourceFidelity: "original", nativeConversionAvailable: ["docx", "xlsx", "xlsm", "csv", "tsv", "txt", "rtf"].includes(common.fileExtension), importWarning: "Original Office file preserved. Open it for source-faithful editing; choose Convert only when you want an independent native copy." };
}

export async function convertOfficeSourceToNative(object, blob) {
  const native = await parseOfficeContent(blob, object.officeKind, object.originalFilename || "");
  if (!native || native.unsupported) throw new Error(native?.warnings?.[0] || "This format cannot be converted without unacceptable fidelity loss.");
  const shared = { title: object.title, x: object.x, y: object.y, importedOfficeKind: object.officeKind, sourceAssetId: object.assetId || object.asset_id, sourceOriginalFilename: object.originalFilename, conversionDisclosure: native.conversionDisclosure, conversionWarnings: native.warnings || [] };
  if (object.officeKind === "document") return { ...shared, type: "doc", ...defaultSizeFor("doc"), content: native.content || "" };
  if (object.officeKind === "spreadsheet") return { ...shared, type: "sheet", ...defaultSizeFor("sheet"), rows: native.rows || [[""]], sheets: native.sheets, activeSheetId: native.activeSheetId || native.sheets?.[0]?.id, workbookMetadata: native.workbookMetadata || {} };
  throw new Error("Native presentation conversion is intentionally unavailable; keep editing the original presentation in Office.");
}

export function routeUploadedAsset(asset, file) {
  const name = file?.name || asset?.original_name || "";
  const mimeType = file?.type || asset?.mime_type || asset?.file_type || "";
  const officeKind = detectOfficeKind({ name, type: mimeType });
  if (officeKind) return { kind: "office", officeKind };
  if (mimeType === "application/pdf" || fileExtension(name) === "pdf") return { kind: "pdf" };
  if (String(mimeType).startsWith("video/")) return { kind: "video" };
  if (String(mimeType).startsWith("audio/")) return { kind: "audio" };
  if (String(mimeType).startsWith("image/")) return { kind: "image" };
  return { kind: "attachment" };
}

export const officeFileRegistry = Object.freeze(OFFICE_DEFINITIONS);
