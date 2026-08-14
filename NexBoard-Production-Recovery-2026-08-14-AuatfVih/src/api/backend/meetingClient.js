import { backendRequest } from "./httpClient";
import { getSupabase } from "./supabaseClient";

export const meetingClient = {
  active: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/meetings/active`),
  start: (projectId, title) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/meetings/start`, { method: "POST", body: JSON.stringify({ title }) }),
  join: (meetingId) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/join`, { method: "POST" }),
  leave: (meetingId) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/leave`, { method: "POST" }),
  heartbeat: (meetingId) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/heartbeat`, { method: "POST" }),
  end: (meetingId) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/end`, { method: "POST" }),
  message: (meetingId, kind, text, data = {}) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/messages`, { method: "POST", body: JSON.stringify({ kind, text, data }) }),
  updateMessage: (meetingId, messageId, input) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/messages/${encodeURIComponent(messageId)}`, { method: "PATCH", body: JSON.stringify(input) }),
  notes: (meetingId, input) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/notes`, { method: "PATCH", body: JSON.stringify(input) }),
  participant: (meetingId, input) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/participant`, { method: "PATCH", body: JSON.stringify(input) }),
  settings: (meetingId, input) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/settings`, { method: "PATCH", body: JSON.stringify(input) }),
  presentation: (meetingId, input) => backendRequest(`/v1/meetings/${encodeURIComponent(meetingId)}/presentation`, { method: "PATCH", body: JSON.stringify(input) }),
  subscribe(projectId, onChange) {
    const client = getSupabase();
    const channel = client.channel(`meetings:${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meetings", filter: `project_id=eq.${projectId}` }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "meeting_messages" }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "meeting_participants" }, onChange)
      .subscribe();
    return () => { void client.removeChannel(channel); };
  },
};
