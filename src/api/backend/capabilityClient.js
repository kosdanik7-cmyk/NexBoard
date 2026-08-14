import { backendRequest } from "./httpClient";

let cached;
export async function getPublicCapabilities({ refresh = false } = {}) {
  if (!refresh && cached) return cached;
  cached = await backendRequest("/v1/capabilities", { skipAuth: true });
  return cached;
}

export function getProtectedCapabilityDiagnostics() {
  return backendRequest("/v1/me/capabilities");
}
