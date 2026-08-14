import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";

export const connectionTruthColumns = `verification_status,last_verification_attempt_at,last_verified_at,
  last_verification_error_code,permissions_summary`;

export async function markConnectionVerified(connectionId: string, permissionsSummary: Record<string, unknown>) {
  await query(
    `update integration_connections set verification_status='verified',last_verification_attempt_at=now(),last_verified_at=now(),
     last_verification_error_code=null,permissions_summary=$2::jsonb,updated_at=now() where id=$1 and status='active' and revoked_at is null`,
    [connectionId, JSON.stringify(permissionsSummary)],
  );
}

function providerStatus(error: unknown) {
  if (!(error instanceof ApiError)) return 0;
  const details = error.details && typeof error.details === "object" ? error.details as Record<string, unknown> : {};
  return Number(details.status || error.statusCode || 0);
}

export async function markConnectionVerificationFailed(connectionId: string, error: unknown) {
  const status = providerStatus(error);
  const reconnect = status === 401 || (error instanceof ApiError && /RECONNECT|CONNECTION_NOT_FOUND/.test(error.code));
  const code = error instanceof ApiError ? error.code : "PROVIDER_VERIFICATION_FAILED";
  await query(
    `update integration_connections set verification_status=$2,last_verification_attempt_at=now(),last_verification_error_code=$3,
     updated_at=now() where id=$1 and status='active' and revoked_at is null`,
    [connectionId, reconnect ? "needs_reconnect" : "failed", code],
  ).catch(() => {});
  return { reconnect, code };
}
