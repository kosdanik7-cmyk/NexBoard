import { backendRequest } from "./httpClient";

const ALLOWED_EVENTS = new Set([
  "account_created", "login_completed", "project_created", "project_opened", "object_created",
  "upload_started", "upload_completed", "upload_failed", "collaboration_joined", "presentation_started",
  "export_completed", "upgrade_started", "subscription_activated", "save_completed", "save_failed",
  "offline_recovery_completed", "meeting_started", "meeting_joined", "share_created", "share_revoked",
  "checkout_started", "checkout_failed",
]);

const SAFE_KEY = /^[a-z][a-z0-9_]{0,39}$/;
const sanitize = (properties = {}) => Object.fromEntries(Object.entries(properties)
  .filter(([key, value]) => SAFE_KEY.test(key) && ["string", "number", "boolean"].includes(typeof value))
  .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 80) : value]));

export const analyticsClient = {
  /**
   * @param {string} event
   * @param {{workspaceId?: string, projectId?: string, properties?: Record<string, string | number | boolean>}} [context]
   */
  capture(event, { workspaceId, projectId, properties = {} } = {}) {
    if (!ALLOWED_EVENTS.has(event)) return Promise.resolve({ accepted: false });
    return backendRequest("/v1/analytics/events", {
      method: "POST",
      timeoutMs: 5_000,
      body: JSON.stringify({ event, ...(workspaceId ? { workspaceId } : {}), ...(projectId ? { projectId } : {}), properties: sanitize(properties) }),
    }).catch((error) => {
      console.warn(`Operational telemetry '${event}' was not recorded`, error?.code || error?.message || error);
      return { accepted: false };
    });
  },
};
