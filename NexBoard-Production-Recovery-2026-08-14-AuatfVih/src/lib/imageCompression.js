import { MAX_IMAGE_PIXELS, COMPRESS_ABOVE_BYTES } from "@/lib/uploadLimits";

// Downscale / recompress oversized photos in the browser before uploading.
// Keeps visual quality high (0.85 JPEG-equivalent WebP) while cutting transfer
// size, storage use and decode cost on the canvas. Never touches small files,
// GIFs, SVGs or anything the browser can't decode.
export async function compressImage(file) {
  if (!file.type.startsWith("image/")) return file;
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
  if (file.size <= COMPRESS_ABOVE_BYTES) return file;

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;

  const pixels = bitmap.width * bitmap.height;
  const scale = pixels > MAX_IMAGE_PIXELS ? Math.sqrt(MAX_IMAGE_PIXELS / pixels) : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob || blob.size >= file.size) return file;

  const name = file.name.replace(/\.[^.]+$/, "") + ".webp";
  return new File([blob], name, { type: "image/webp", lastModified: file.lastModified });
}

// Stable content fingerprint — lets the app reuse an already-uploaded asset
// instead of transferring and storing the same bytes twice.
export async function hashFile(file) {
  if (!crypto?.subtle) return "";
  const buffer = await file.arrayBuffer().catch(() => null);
  if (!buffer) return "";
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}