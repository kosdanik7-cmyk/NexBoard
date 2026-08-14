import { backendRequest } from "./httpClient";
import { uploadToSignedTarget } from "./uploadTransport";

const inFlightUploads = new Map();

async function sha256(file) {
  if (file.size > 64 * 1024 * 1024) return undefined;
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function performUpload(file, options) {
  const { workspaceId, projectId, onProgress, signal, purpose } = options;
  const fingerprint = await sha256(file);
  const initiated = await backendRequest("/v1/uploads/initiate", { method: "POST", body: JSON.stringify({ workspaceId, projectId, originalName: file.name, mimeType: file.type || "application/octet-stream", sizeBytes: file.size, sha256: fingerprint, purpose }) });
  if (initiated.deduplicated) return { id: initiated.assetId, deduplicated: true };
  try {
    await uploadToSignedTarget(file, initiated, { onProgress, signal });
    return (await backendRequest(`/v1/uploads/${initiated.uploadId}/complete`, { method: "POST", body: JSON.stringify({ sha256: fingerprint }) })).asset;
  } catch (error) {
    await backendRequest(`/v1/uploads/${initiated.uploadId}/abort`, { method: "POST" }).catch(() => {});
    throw error;
  }
}

export const assetClient = {
  list: (workspaceId) => backendRequest(`/v1/assets${workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ""}`),
  usage: (workspaceId) => backendRequest(`/v1/storage/usage?workspaceId=${encodeURIComponent(workspaceId)}`),
  get: (assetId) => backendRequest(`/v1/assets/${assetId}`),
  /** @param {File} file @param {{workspaceId?: string, projectId?: string, onProgress?: (progress: number) => void, signal?: AbortSignal, purpose?: "ai_board_capture"}} options */
  upload(file, options = {}) {
    const key = `${options.workspaceId || "default"}:${options.purpose || "file"}:${file.name}:${file.size}:${file.lastModified}`;
    const existing = inFlightUploads.get(key);
    if (existing) return existing;
    const upload = performUpload(file, options).finally(() => inFlightUploads.delete(key));
    inFlightUploads.set(key, upload);
    return upload;
  },
  abort: (uploadId) => backendRequest(`/v1/uploads/${uploadId}/abort`, { method: "POST" }),
  delete: (assetId) => backendRequest(`/v1/assets/${assetId}`, { method: "DELETE" }),
  access: (assetId, download = false) => backendRequest(`/v1/assets/${assetId}/access?download=${download}`),
  async hydrateUrls(value) {
    const copy = typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
    const urls = new Map();
    const resolve = async (assetId) => {
      if (!urls.has(assetId)) urls.set(assetId, this.access(assetId).then((result) => result.url));
      return urls.get(assetId);
    };
    const visit = async (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) { await Promise.all(node.map(visit)); return; }
      const assetId = node.asset_id || node.assetId;
      if (assetId) {
        try {
          const url = await resolve(assetId);
          let replaced = false;
          for (const key of ["file_url", "src", "url", "audio_url", "imageUrl", "profile_picture"]) {
            if (key in node) { node[key] = url; replaced = true; }
          }
          if (!replaced) node.asset_url = url;
        } catch { /* A missing/unauthorized asset stays visibly unavailable. */ }
      }
      await Promise.all(Object.values(node).filter((child) => child && typeof child === "object").map(visit));
    };
    await visit(copy);
    return copy;
  },
};
