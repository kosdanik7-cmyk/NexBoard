import { backendRequest } from "./httpClient";

export const templateClient = {
  list: (workspaceId) => backendRequest(`/v1/templates${workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ""}`),
  publicList: async (query = {}) => {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value != null && value !== ""));
    const response = await fetch(`${import.meta.env.VITE_API_URL || "/api"}/v1/public/templates${params.size ? `?${params}` : ""}`);
    if (!response.ok) throw new Error("Community templates could not be loaded.");
    return response.json();
  },
  createFromProject: (projectId, template) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/templates`, { method: "POST", body: JSON.stringify(template) }),
  install: (templateId, input) => backendRequest(`/v1/templates/${encodeURIComponent(templateId)}/install`, { method: "POST", body: JSON.stringify(input) }),
  versions: (templateId) => backendRequest(`/v1/templates/${encodeURIComponent(templateId)}/versions`),
  publishVersion: (templateId, input) => backendRequest(`/v1/templates/${encodeURIComponent(templateId)}/version`, { method: "POST", body: JSON.stringify(input) }),
  duplicate: (templateId, input) => backendRequest(`/v1/templates/${encodeURIComponent(templateId)}/duplicate`, { method: "POST", body: JSON.stringify(input) }),
  rate: (templateId, input) => backendRequest(`/v1/templates/${encodeURIComponent(templateId)}/rating`, { method: "POST", body: JSON.stringify(input) }),
  remove: (templateId) => backendRequest(`/v1/templates/${encodeURIComponent(templateId)}`, { method: "DELETE" }),
};
