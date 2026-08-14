import { backendRequest } from "./httpClient";
export const adminClient = {
  overview: () => backendRequest("/v1/admin/overview"),
  users: (search = "") => backendRequest(`/v1/admin/users?search=${encodeURIComponent(search)}`),
  updateStatus: (userId, status, reason) => backendRequest(`/v1/admin/users/${userId}/status`, { method: "PATCH", body: JSON.stringify({ status, reason }) }),
  audit: () => backendRequest("/v1/admin/audit"),
};
