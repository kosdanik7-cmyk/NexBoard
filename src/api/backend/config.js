const bool = (value, fallback) => value == null || value === "" ? fallback : String(value).toLowerCase() === "true";

const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const browserApiUrl = typeof window !== "undefined" ? `${window.location.origin}/api` : "";
const configuredApiUrl = import.meta.env.VITE_API_URL || "";
const inferredApiUrl = browserApiUrl || configuredApiUrl || "http://127.0.0.1:8787";

export const backendConfig = Object.freeze({
  provider: "nexboard",
  // Browser traffic is deliberately same-origin in every deployed build. This
  // removes split-domain cookie/CORS drift and makes /api the only topology.
  apiUrl: inferredApiUrl.replace(/\/$/, ""),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || "",
  supabasePublishableKey,
  googleAuthClientId: import.meta.env.VITE_GOOGLE_AUTH_CLIENT_ID || "",
  newAuth: bool(import.meta.env.VITE_ENABLE_NEW_AUTH, true),
  newSync: bool(import.meta.env.VITE_ENABLE_NEW_SYNC, true),
  newStorage: bool(import.meta.env.VITE_ENABLE_NEW_STORAGE, true),
  newBilling: bool(import.meta.env.VITE_ENABLE_NEW_BILLING, true),
  publicSiteUrl: (import.meta.env.VITE_PUBLIC_SITE_URL || import.meta.env.VITE_APP_URL || import.meta.env.VITE_PUBLIC_APP_URL || "").replace(/\/$/, ""),
  appUrl: (import.meta.env.VITE_APP_URL || import.meta.env.VITE_PUBLIC_APP_URL || "").replace(/\/$/, ""),
  adminUrl: (import.meta.env.VITE_ADMIN_URL || "").replace(/\/$/, ""),
  officeUrl: (import.meta.env.VITE_OFFICE_URL || "").replace(/\/$/, ""),
});

export function assertNexBoardConfiguration() {
  if (backendConfig.provider !== "nexboard") return;
  if (!backendConfig.supabaseUrl || !backendConfig.supabasePublishableKey) {
    throw new Error("NexBoard authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.");
  }
  if (!backendConfig.apiUrl) throw new Error("VITE_API_URL is required for the NexBoard backend.");
}
