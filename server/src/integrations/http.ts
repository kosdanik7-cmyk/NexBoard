import { query } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { retryAfterMilliseconds, retryableStatus } from "./httpPolicy.js";

export { retryAfterMilliseconds, retryableStatus } from "./httpPolicy.js";

type ExternalOptions = {
  timeoutMs?: number;
  maxRetries?: number;
  idempotent?: boolean;
  idempotencyKey?: string;
  maxResponseBytes?: number;
  expectedContentTypes?: string[];
};

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function recordHealth(service: string, ok: boolean, latencyMs: number, details: Record<string, unknown> = {}) {
  await query(
    `insert into external_service_health(service,state,consecutive_failures,last_success_at,last_failure_at,average_latency_ms,details,updated_at)
     values($1,$2,$3,case when $4 then now() end,case when $4 then null else now() end,$5,$6::jsonb,now())
     on conflict(service) do update set state=excluded.state,
       consecutive_failures=case when $4 then 0 else external_service_health.consecutive_failures+1 end,
       last_success_at=case when $4 then now() else external_service_health.last_success_at end,
       last_failure_at=case when $4 then external_service_health.last_failure_at else now() end,
       average_latency_ms=case when external_service_health.average_latency_ms is null then $5 else external_service_health.average_latency_ms*.8+$5*.2 end,
       details=excluded.details,updated_at=now()`,
    [service, ok ? "healthy" : "degraded", ok ? 0 : 1, ok, latencyMs, JSON.stringify(details)],
  ).catch(() => {});
}

async function circuitOpen(service: string) {
  const result = await query<{ open: boolean }>(
    `select coalesce(consecutive_failures>=5 and last_failure_at>now()-interval '30 seconds',false) open from external_service_health where service=$1`, [service],
  ).catch(() => ({ rows: [] as { open: boolean }[] }));
  return Boolean(result.rows[0]?.open);
}

export async function externalFetch(service: string, url: string, init: RequestInit = {}, options: ExternalOptions = {}) {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRetries = Math.max(0, Math.min(3, options.maxRetries ?? 1));
  const method = String(init.method || "GET").toUpperCase();
  const safeToRetry = options.idempotent ?? (["GET", "HEAD", "OPTIONS"].includes(method) || Boolean(options.idempotencyKey));
  if (await circuitOpen(service)) throw new ApiError(503, "DEPENDENCY_CIRCUIT_OPEN", `${service} is temporarily unavailable. Try again shortly.`);
  let finalError: unknown;
  for (let attempt = 0; attempt <= (safeToRetry ? maxRetries : 0); attempt += 1) {
    const started = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = new Headers(init.headers);
      if (options.idempotencyKey && !headers.has("Idempotency-Key")) headers.set("Idempotency-Key", options.idempotencyKey);
      const response = await fetch(url, { ...init, headers, signal: controller.signal, redirect: init.redirect || "error" });
      const latency = Math.round(performance.now() - started);
      if (response.ok) {
        await recordHealth(service, true, latency, { status: response.status });
        return response;
      }
      const retryable = retryableStatus(response.status);
      finalError = new ApiError(response.status === 429 ? 429 : 502, "DEPENDENCY_REQUEST_FAILED", `${service} could not complete the request.`, { dependency: service, status: response.status });
      await recordHealth(service, false, latency, { status: response.status, retryable });
      if (!retryable || attempt >= maxRetries || !safeToRetry) throw finalError;
      const retryAfter = retryAfterMilliseconds(response.headers.get("retry-after"));
      await wait(Math.min(10_000, retryAfter ?? (250 * 2 ** attempt + Math.random() * 200)));
    } catch (error) {
      finalError = error;
      const latency = Math.round(performance.now() - started);
      await recordHealth(service, false, latency, { error: error instanceof Error ? error.name : "unknown", attempt });
      if (attempt >= maxRetries || !safeToRetry) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(502, "DEPENDENCY_UNAVAILABLE", `${service} is temporarily unavailable.`, { dependency: service, timedOut: error instanceof Error && error.name === "AbortError" });
      }
      await wait(Math.min(5_000, 250 * 2 ** attempt + Math.random() * 200));
    } finally { clearTimeout(timer); }
  }
  throw finalError;
}

export async function externalJson<T>(service: string, url: string, init: RequestInit = {}, options: ExternalOptions = {}) {
  const response = await externalFetch(service, url, init, { ...options, expectedContentTypes: options.expectedContentTypes || ["application/json"] });
  const contentType = response.headers.get("content-type")?.toLowerCase() || "";
  const expected = options.expectedContentTypes || ["application/json"];
  if (!expected.some((type) => contentType.includes(type))) throw new ApiError(502, "DEPENDENCY_CONTENT_TYPE_INVALID", `${service} returned an unexpected response format.`);
  const maximum = options.maxResponseBytes ?? 2 * 1024 * 1024;
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError(502, "DEPENDENCY_RESPONSE_EMPTY", `${service} returned an empty response.`);
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximum) { await reader.cancel(); throw new ApiError(502, "DEPENDENCY_RESPONSE_TOO_LARGE", `${service} returned too much data.`); }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(merged)) as T; }
  catch { throw new ApiError(502, "DEPENDENCY_JSON_INVALID", `${service} returned invalid JSON.`); }
}
