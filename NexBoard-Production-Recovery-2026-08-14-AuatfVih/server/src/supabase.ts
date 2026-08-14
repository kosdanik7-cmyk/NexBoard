import { createClient } from "@supabase/supabase-js";
import { env } from "./config.js";

export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
  global: { headers: { "X-Client-Info": "nexboard-api" } },
});
