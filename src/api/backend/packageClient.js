import { backendRequest } from "./httpClient";
const base = (projectId) => `/v1/projects/${encodeURIComponent(projectId)}/packages`;
export const packageClient = {
  list: (projectId) => backendRequest(base(projectId)),
  create: (projectId, input) => backendRequest(base(projectId), { method: "POST", body: JSON.stringify(input) }),
  access: (projectId, packageId) => backendRequest(`${base(projectId)}/${encodeURIComponent(packageId)}/access`),
  preview: (input) => backendRequest("/v1/board-packages/preview", { method: "POST", body: JSON.stringify(input), timeoutMs: 60_000 }),
  import: (input) => backendRequest("/v1/board-packages/import", { method: "POST", body: JSON.stringify(input), timeoutMs: 120_000 }),
};
