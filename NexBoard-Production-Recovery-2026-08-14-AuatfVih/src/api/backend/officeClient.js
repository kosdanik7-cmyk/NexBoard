import { backendRequest } from "./httpClient";

export const officeClient = {
  session(assetId, mode = "edit") {
    return backendRequest(`/v1/office/${encodeURIComponent(assetId)}/session`, {
      method: "POST",
      body: JSON.stringify({ mode }),
    });
  },
  versions(assetId) {
    return backendRequest(`/v1/office/${encodeURIComponent(assetId)}/revisions`);
  },
  restore(assetId, revisionId) {
    return backendRequest(`/v1/office/${encodeURIComponent(assetId)}/revisions/${encodeURIComponent(revisionId)}/restore`, { method: "POST" });
  },
  importStatus(assetId) {
    return backendRequest(`/v1/office/${encodeURIComponent(assetId)}/import-status`);
  },
};
