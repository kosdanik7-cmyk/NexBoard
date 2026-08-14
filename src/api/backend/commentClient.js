import { backendRequest } from "./httpClient";
import { getSupabase } from "./supabaseClient";

export const commentClient = {
  list: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/comments`),
  create: (projectId, input) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/comments`, { method: "POST", body: JSON.stringify(input) }),
  update: (projectId, commentId, input) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/comments/${encodeURIComponent(commentId)}`, { method: "PATCH", body: JSON.stringify(input) }),
  delete: (projectId, commentId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/comments/${encodeURIComponent(commentId)}`, { method: "DELETE" }),
  subscribe(projectId, onChange) {
    const channel = getSupabase().channel(`comments:${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "project_comments", filter: `project_id=eq.${projectId}` }, onChange)
      .subscribe();
    return () => { void getSupabase().removeChannel(channel); };
  },
};
