import { backendRequest } from "./httpClient";

export const billingClient = {
  checkout: (workspaceId, planId, interval, seatCount = planId === "business" ? 2 : 1, operationId = crypto.randomUUID()) => backendRequest("/v1/billing/checkout", { method: "POST", body: JSON.stringify({ workspaceId, planId, interval, seatCount, operationId }) }),
  portal: (workspaceId) => backendRequest("/v1/billing/portal", { method: "POST", body: JSON.stringify({ workspaceId }) }),
  cancel: (workspaceId) => backendRequest("/v1/billing/cancel", { method: "POST", body: JSON.stringify({ workspaceId }) }),
  subscription: (workspaceId) => backendRequest(`/v1/billing/subscription?workspaceId=${encodeURIComponent(workspaceId)}`),
  diagnostics: (workspaceId) => backendRequest(`/v1/billing/diagnostics?workspaceId=${encodeURIComponent(workspaceId)}`),
  businessSeats: (workspaceId) => backendRequest(`/v1/billing/business-seats?workspaceId=${encodeURIComponent(workspaceId)}`),
  updateBusinessSeats: (workspaceId, seatCount) => backendRequest("/v1/billing/business-seats", { method: "PATCH", body: JSON.stringify({ workspaceId, seatCount }) }),
};
