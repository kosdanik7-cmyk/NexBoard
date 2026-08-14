import { createClient } from "@supabase/supabase-js";
import { backendConfig } from "./config";

let client;

export function getSupabase() {
  if (client) return client;
  if (!backendConfig.supabaseUrl || !backendConfig.supabasePublishableKey) throw new Error("Supabase browser configuration is missing.");
  client = createClient(backendConfig.supabaseUrl, backendConfig.supabasePublishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  return client;
}
