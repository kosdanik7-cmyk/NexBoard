export type OfficeKind = "document" | "spreadsheet" | "presentation";

const registry: Record<OfficeKind, { extensions: string[]; mimeTypes: string[]; documentType: "word" | "cell" | "slide" }> = {
  document: {
    extensions: ["docx", "doc", "odt", "rtf", "txt"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword", "application/vnd.oasis.opendocument.text", "application/rtf", "text/rtf", "text/plain"],
    documentType: "word",
  },
  spreadsheet: {
    extensions: ["xlsx", "xls", "xlsm", "ods", "csv", "tsv"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "application/vnd.ms-excel.sheet.macroenabled.12", "application/vnd.oasis.opendocument.spreadsheet", "text/csv", "text/tab-separated-values"],
    documentType: "cell",
  },
  presentation: {
    extensions: ["pptx", "ppt", "ppsx", "odp"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.slideshow", "application/vnd.oasis.opendocument.presentation"],
    documentType: "slide",
  },
};

const extensionMap = new Map<string, OfficeKind>();
const mimeMap = new Map<string, OfficeKind>();
for (const [kind, value] of Object.entries(registry) as [OfficeKind, typeof registry[OfficeKind]][]) {
  value.extensions.forEach((extension) => extensionMap.set(extension, kind));
  value.mimeTypes.forEach((mimeType) => mimeMap.set(mimeType, kind));
}

export function extensionOf(filename: string) {
  return filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";
}

export function officeKindFor(filename: string, mimeType: string): OfficeKind | null {
  return mimeMap.get(mimeType.toLowerCase().split(";")[0] || "") || extensionMap.get(extensionOf(filename)) || null;
}

export function officeDocumentType(kind: OfficeKind) {
  return registry[kind].documentType;
}

export function isOfficeMime(filename: string, mimeType: string) {
  return officeKindFor(filename, mimeType) !== null;
}

export function isZipOfficeFile(filename: string) {
  return ["docx", "xlsx", "xlsm", "pptx", "ppsx"].includes(extensionOf(filename));
}

export const officeFileTypes = registry;
