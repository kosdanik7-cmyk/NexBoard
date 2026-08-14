import { ApiError } from "../utilities/errors.js";

export type AiAttachmentKind = "file" | "screenshot";
export type AiAttachmentAsset = {
  id: string;
  mime_type: string;
  verified_mime_type: string | null;
  metadata: Record<string, unknown>;
};

/** Enforces plan access and server-issued screenshot provenance after the
 * caller has loaded assets in exactly the requested order. */
export function assertAiAttachmentPolicy(input: {
  assetIds: string[];
  fileKinds?: AiAttachmentKind[];
  assets: AiAttachmentAsset[];
  aiFileIngestion: boolean;
}) {
  const kinds = input.assetIds.map((_, index) => input.fileKinds?.[index] || "file");
  if (input.fileKinds && input.fileKinds.length !== input.assetIds.length) {
    throw new ApiError(400, "AI_ATTACHMENT_KIND_MISMATCH", "Each AI asset must have one matching file kind.");
  }
  if (kinds.includes("file") && !input.aiFileIngestion) {
    throw new ApiError(403, "AI_FILE_ENTITLEMENT_REQUIRED", "This file remains available on your board. Analysing file contents with Valentara requires Pro, Ultra, Business, or Enterprise.", { ordinaryUploadsAvailable: true, requiredFeature: "ai_file_ingestion" });
  }
  if (input.assets.length !== input.assetIds.length || input.assets.some((asset, index) => asset.id !== input.assetIds[index])) {
    throw new ApiError(403, "AI_ASSET_ACCESS_DENIED", "One or more attached files are unavailable for AI analysis.");
  }
  input.assets.forEach((asset, index) => {
    if (kinds[index] !== "screenshot") return;
    const mimeType = asset.verified_mime_type || asset.mime_type;
    if (asset.metadata?.purpose !== "ai_board_capture" || !mimeType.startsWith("image/")) {
      throw new ApiError(403, "AI_SCREENSHOT_PROVENANCE_INVALID", "The board screenshot could not be verified. Capture it again from the Valentara panel.");
    }
  });
  return kinds;
}
