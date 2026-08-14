import { backendConfig } from "./config";
import { uploadToSignedTarget } from "./uploadTransport";

const RESUME_MIME_BY_EXTENSION = Object.freeze({
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
});

async function publicRequest(path, init = {}) {
  const response = await fetch(`${backendConfig.apiUrl}${path}`, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), "X-Request-Id": crypto.randomUUID(), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const failure = Object.assign(new Error(payload?.error?.message || `Request failed (${response.status}).`), {
      code: payload?.error?.code || "PUBLIC_REQUEST_FAILED",
      requestId: payload?.error?.requestId || response.headers.get("X-Request-Id") || "",
    });
    throw failure;
  }
  return payload;
}

export const publicClient = {
  contact: (input) => publicRequest("/v1/public/contact", { method: "POST", body: JSON.stringify({ ...input, website: "" }) }),
  contactStatus: (contactRequestId, statusToken) => publicRequest(`/v1/public/contact/${encodeURIComponent(contactRequestId)}`, { headers: { "X-Contact-Token": statusToken } }),
  retryContact: (contactRequestId, statusToken) => publicRequest(`/v1/public/contact/${encodeURIComponent(contactRequestId)}/retry`, { method: "POST", headers: { "X-Contact-Token": statusToken }, body: JSON.stringify({ website: "" }) }),
  async uploadResume(file, onProgress) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    const mimeType = file.type || RESUME_MIME_BY_EXTENSION[extension] || "application/octet-stream";
    const initiated = await publicRequest("/v1/public/careers/uploads/initiate", { method: "POST", body: JSON.stringify({ originalName: file.name, mimeType, sizeBytes: file.size, website: "" }) });
    await uploadToSignedTarget(file, initiated, { onProgress });
    await publicRequest(`/v1/public/careers/uploads/${encodeURIComponent(initiated.uploadId)}/complete`, { method: "POST", body: JSON.stringify({ uploadToken: initiated.uploadToken }) });
    return { uploadId: initiated.uploadId, uploadToken: initiated.uploadToken };
  },
  apply: (input) => publicRequest("/v1/public/careers/apply", { method: "POST", body: JSON.stringify({ ...input, website: "" }) }),
};
