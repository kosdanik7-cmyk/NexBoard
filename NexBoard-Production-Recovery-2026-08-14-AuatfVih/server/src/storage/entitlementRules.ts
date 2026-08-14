export type Entitlements = Record<string, number | boolean | string>;

export function uploadLimitForMime(entitlements: Entitlements, mimeType: string) {
  const maxFile = Number(entitlements.max_file_bytes || 0);
  const typeKey = mimeType.startsWith("image/") ? "max_image_bytes"
    : mimeType === "application/pdf" ? "max_pdf_bytes"
      : mimeType.startsWith("video/") ? "max_video_bytes"
        : mimeType.startsWith("audio/") ? "max_audio_bytes"
          : /officedocument|msword|ms-excel|ms-powerpoint|opendocument|rtf|text\/csv/.test(mimeType) ? "max_office_bytes"
            : "max_file_bytes";
  return Number(entitlements[typeKey] || maxFile);
}

export function storageWouldExceed(limit: number, used: number, incoming: number) {
  return limit > 0 && used + incoming > limit;
}
