import { backendRequest, BackendError } from "./httpClient";
import { backendConfig } from "./config";
import { getSupabase } from "./supabaseClient";
import { toShareConfigurationInput } from "./shareContracts";

async function publicShareRequest(path, init = {}) {
  const response = await fetch(`${backendConfig.apiUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      "X-Request-Id": crypto.randomUUID(),
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = payload?.error || {};
    throw new BackendError(error.message || `NexBoard request failed (${response.status}).`, {
      status: response.status,
      code: error.code,
      requestId: error.requestId,
      details: error.details,
    });
  }
  return payload;
}

export const shareClient = {
  get: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/share`),
  configure: (projectId, input) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/share`, { method: "PUT", body: JSON.stringify(toShareConfigurationInput(input)) }),
  revoke: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/share`, { method: "DELETE" }),
  rotateToken: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/share/token/rotate`, { method: "POST", body: "{}" }),
  regenerateCode: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/share/code/regenerate`, { method: "POST", body: "{}" }),
  revealCode: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/share/code/reveal`, { method: "POST", body: JSON.stringify({ confirmation: "REVEAL" }) }),
  publicStatus: (token) => publicShareRequest(`/v1/public/shares/${encodeURIComponent(token)}`),
  createGuestSession: (token, input) => publicShareRequest(`/v1/public/shares/${encodeURIComponent(token)}/session`, { method: "POST", body: JSON.stringify(input) }),
  getGuestBoard: (token) => publicShareRequest(`/v1/public/shares/${encodeURIComponent(token)}/board`),
  addGuestComment: (token, input) => publicShareRequest(`/v1/public/shares/${encodeURIComponent(token)}/comments`, { method: "POST", body: JSON.stringify(input) }),
  updateGuestReview: (token, input) => publicShareRequest(`/v1/public/shares/${encodeURIComponent(token)}/review`, { method: "PUT", body: JSON.stringify(input) }),
  closeGuestSession: (token) => publicShareRequest(`/v1/public/shares/${encodeURIComponent(token)}/session`, { method: "DELETE" }),
  subscribe(projectId, onChange) {
    const client = getSupabase();
    const channel = client.channel(`project:${projectId}`)
      .on("broadcast", { event: "share.access.changed" }, ({ payload }) => onChange?.(payload || {}))
      .subscribe();
    return () => { void client.removeChannel(channel); };
  },
};
