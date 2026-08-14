import type { FastifyRequest } from "fastify";
import { supabaseAdmin } from "../supabase.js";
import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";

async function authenticateWithStatus(request: FastifyRequest, allowedStatuses: string[]) {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new ApiError(401, "AUTH_REQUIRED", "A valid NexBoard session is required.");
  const accessToken = header.slice(7);
  const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
  if (error || !data.user) throw new ApiError(401, "INVALID_SESSION", "The session has expired or is invalid.");
  const profile = await query<{ status: string; email: string }>("select status, email from profiles where id = $1", [data.user.id]);
  if (!profile.rows[0]) throw new ApiError(403, "PROFILE_MISSING", "The user profile has not been provisioned.");
  if (!allowedStatuses.includes(profile.rows[0].status)) throw new ApiError(403, "ACCOUNT_SUSPENDED", "This account is not active.");
  let aal: "aal1" | "aal2" = "aal1";
  let issuedAt = 0;
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1] || "", "base64url").toString("utf8")) as { aal?: string; iat?: number };
    if (payload.aal === "aal2") aal = "aal2";
    issuedAt = Number(payload.iat || 0);
  } catch { /* Supabase already verified the token; malformed claims stay aal1. */ }
  request.auth = { userId: data.user.id, email: profile.rows[0].email, accessToken, status: profile.rows[0].status, aal, issuedAt };
}

export async function authenticate(request: FastifyRequest) {
  return authenticateWithStatus(request, ["active"]);
}

export async function authenticateAccount(request: FastifyRequest) {
  return authenticateWithStatus(request, ["active", "deletion_pending"]);
}
