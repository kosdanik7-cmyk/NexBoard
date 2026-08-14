import { backendConfig } from "./config";
import { getSupabase } from "./supabaseClient";

export class BackendError extends Error {
  /** @param {string} message @param {{status?: number, code?: string, requestId?: string, details?: any, retryAfterMs?: number}} options */
  constructor(message, options = {}) {
    const { status = 0, code = "BACKEND_ERROR", requestId = "", details, retryAfterMs = 0 } = options;
    super(message); this.name = "BackendError"; this.status = status; this.code = code; this.requestId = requestId; this.details = details; this.retryAfterMs = retryAfterMs;
  }
}

export async function backendRequest(path, init = {}) {
  const supabase = getSupabase();
  let { data } = await supabase.auth.getSession();
  if (data.session?.expires_at && data.session.expires_at * 1000 < Date.now() + 60_000) {
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.data.session) data = refreshed.data;
  }
  const requestId = init.requestId || crypto.randomUUID();
  const execute = async (accessToken) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException("The request timed out.", "TimeoutError")), Number(init.timeoutMs) || 20_000);
    try {
      return await fetch(`${backendConfig.apiUrl}${path}`, {
        ...init,
        signal: init.signal || controller.signal,
        credentials: "include",
        headers: {
          ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          "X-Request-Id": requestId,
          ...init.headers,
        },
      });
    } catch (error) {
      if (error?.name === "AbortError" || error?.name === "TimeoutError") throw new BackendError("NexBoard did not respond in time. Please retry.", { code: "REQUEST_TIMEOUT", requestId });
      throw error;
    } finally { clearTimeout(timeout); }
  };
  let response = await execute(data.session?.access_token);
  // Expired/revoked access tokens are refreshed once, then the identical
  // idempotent request identity is retried. A second 401 is surfaced.
  if (response.status === 401 && data.session) {
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.data.session?.access_token) {
      data = refreshed.data;
      response = await execute(data.session.access_token);
    }
  }
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload?.error || {};
    const retryAfter = response.headers.get("Retry-After");
    const retryAfterMs = retryAfter ? (/^\d+(\.\d+)?$/.test(retryAfter) ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter) - Date.now())) : 0;
    throw new BackendError(error.message || `NexBoard request failed (${response.status}).`, { status: response.status, code: error.code, requestId: error.requestId || response.headers.get("X-Request-Id") || requestId, details: error.details, retryAfterMs });
  }
  return payload;
}
