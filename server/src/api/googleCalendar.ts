import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { env, requireConfigured } from "../config.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { decryptToken, encryptToken } from "../integrations/tokenVault.js";
import { externalFetch, externalJson } from "../integrations/http.js";
import { connectionTruthColumns, markConnectionVerificationFailed, markConnectionVerified } from "../integrations/connectionHealth.js";

type GoogleToken = { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };
type GoogleEvent = {
  id: string; etag?: string; status?: string; updated?: string; summary?: string; description?: string;
  location?: string; start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string }; recurrence?: string[];
  attendees?: Array<{ email: string; displayName?: string; responseStatus?: string }>;
  reminders?: Record<string, unknown>;
};
type EventList = { items?: GoogleEvent[]; nextPageToken?: string; nextSyncToken?: string };

const tokenSchema = z.object({ access_token: z.string(), refresh_token: z.string().optional(), expires_in: z.number().optional(), scope: z.string().optional() });
const params = z.object({ connectionId: z.string().uuid() });
const bindingParams = z.object({ bindingId: z.string().uuid() });
const conflictParams = z.object({ conflictId: z.string().uuid() });
const eventLinkParams = z.object({ bindingId: z.string().uuid(), eventLinkId: z.string().uuid() });
const eventFields = z.object({
  title: z.string().trim().min(1).max(500), description: z.string().max(20_000).default(""),
  startAt: z.string().datetime(), endAt: z.string().datetime(), allDay: z.boolean().default(false),
  location: z.string().max(1_000).default(""), timeZone: z.string().max(200).optional(),
  attendees: z.array(z.string().email()).max(100).default([]), recurrence: z.array(z.string().max(500)).max(20).default([]),
}).strict();
const eventInput = eventFields.refine((value) => new Date(value.endAt).getTime() > new Date(value.startAt).getTime(), { message: "Event end must be after its start.", path: ["endAt"] });
const eventPatch = eventFields.partial();

function configuration() {
  return {
    clientId: requireConfigured("GOOGLE_CALENDAR_CLIENT_ID", env.GOOGLE_CALENDAR_CLIENT_ID) as string,
    clientSecret: requireConfigured("GOOGLE_CALENDAR_CLIENT_SECRET", env.GOOGLE_CALENDAR_CLIENT_SECRET) as string,
    redirectUri: requireConfigured("GOOGLE_CALENDAR_OAUTH_REDIRECT_URL", env.GOOGLE_CALENDAR_OAUTH_REDIRECT_URL) as string,
    vaultSecret: requireConfigured("INTEGRATION_TOKEN_ENCRYPTION_KEY", env.INTEGRATION_TOKEN_ENCRYPTION_KEY) as string,
  };
}

async function calendarToken(connectionId: string, expectedUserId?: string) {
  const config = configuration();
  const result = await query<{ user_id: string; encrypted_access_token: Buffer | null; encrypted_refresh_token: Buffer | null; expires_at: Date | null }>(
    `select c.user_id,t.encrypted_access_token,t.encrypted_refresh_token,t.expires_at from integration_connections c
     join integration_tokens t on t.connection_id=c.id where c.id=$1 and c.provider='google_calendar' and c.status='active' and c.revoked_at is null`, [connectionId],
  );
  const stored = result.rows[0];
  if (!stored || (expectedUserId && stored.user_id !== expectedUserId)) throw new ApiError(404, "GOOGLE_CALENDAR_CONNECTION_NOT_FOUND", "Google Calendar connection not found.");
  let accessToken = decryptToken(stored.encrypted_access_token, config.vaultSecret);
  if (accessToken && stored.expires_at && stored.expires_at.getTime() > Date.now() + 60_000) return accessToken;
  const refreshToken = decryptToken(stored.encrypted_refresh_token, config.vaultSecret);
  if (!refreshToken) throw new ApiError(401, "GOOGLE_CALENDAR_RECONNECT_REQUIRED", "Reconnect Google Calendar to continue.");
  const refreshed = tokenSchema.parse(await externalJson<unknown>("google_calendar_oauth", "https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  }, { timeoutMs: 15_000, maxRetries: 1, idempotent: true, maxResponseBytes: 256 * 1024 }));
  accessToken = refreshed.access_token;
  await query(`update integration_tokens set encrypted_access_token=$2,expires_at=now()+($3::text||' seconds')::interval,updated_at=now() where connection_id=$1`, [connectionId, encryptToken(accessToken, config.vaultSecret), refreshed.expires_in || 3600]);
  return accessToken;
}

async function calendarJson<T>(accessToken: string, path: string, init: RequestInit = {}, idempotent = !init.method || init.method === "GET") {
  return externalJson<T>("google_calendar", `https://www.googleapis.com/calendar/v3${path}`, {
    ...init, headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}) },
  }, { timeoutMs: 20_000, maxRetries: idempotent ? 2 : 0, idempotent, maxResponseBytes: 8 * 1024 * 1024 });
}

function eventDate(value?: { date?: string; dateTime?: string }) { return value?.dateTime || (value?.date ? `${value.date}T00:00:00.000Z` : null); }
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => `${JSON.stringify(key)}:${stable(child)}`).join(",")}}`;
  return JSON.stringify(value);
}
function fingerprint(value: unknown) { return createHash("sha256").update(stable(value)).digest("hex"); }
function remoteRecord(event: GoogleEvent) {
  return {
    title: String(event.summary || "Untitled Google event").slice(0, 500),
    description: String(event.description || "").slice(0, 20_000),
    start_at: eventDate(event.start), due_at: eventDate(event.end),
    custom_fields: { googleCalendar: { eventId: event.id, etag: event.etag || null, location: event.location || "", allDay: Boolean(event.start?.date), timeZone: event.start?.timeZone || event.end?.timeZone || null, recurrence: event.recurrence || [], attendees: event.attendees || [], reminders: event.reminders || null } },
  };
}
function googlePayload(record: Record<string, any>, timeZone?: string | null) {
  const custom = record.custom_fields?.googleCalendar || {};
  const allDay = Boolean(custom.allDay);
  const startValue = record.start_at ? new Date(record.start_at) : new Date();
  const endValue = record.due_at ? new Date(record.due_at) : new Date(startValue.getTime() + 60 * 60_000);
  return {
    summary: String(record.title || "Untitled event").slice(0, 1_000), description: String(record.description || "").slice(0, 8_000),
    ...(custom.location ? { location: String(custom.location).slice(0, 1_000) } : {}),
    start: allDay ? { date: startValue.toISOString().slice(0, 10) } : { dateTime: startValue.toISOString(), ...(timeZone ? { timeZone } : {}) },
    end: allDay ? { date: endValue.toISOString().slice(0, 10) } : { dateTime: endValue.toISOString(), ...(timeZone ? { timeZone } : {}) },
    ...(Array.isArray(custom.recurrence) && custom.recurrence.length ? { recurrence: custom.recurrence } : {}),
    ...(Array.isArray(custom.attendees) && custom.attendees.length ? { attendees: custom.attendees.map((attendee: any) => ({ email: String(attendee.email || attendee) })).filter((attendee: any) => attendee.email) } : {}),
    ...(custom.reminders ? { reminders: custom.reminders } : {}),
  };
}

async function bindingFor(bindingId: string, userId?: string) {
  const result = await query<any>(
    `select b.*,c.user_id,c.workspace_id from google_calendar_bindings b join integration_connections c on c.id=b.connection_id
     where b.id=$1 and b.enabled=true and c.provider='google_calendar' and c.status='active' and c.revoked_at is null`, [bindingId],
  );
  const binding = result.rows[0];
  if (!binding || (userId && binding.user_id !== userId)) throw new ApiError(404, "GOOGLE_CALENDAR_BINDING_NOT_FOUND", "Google Calendar binding not found.");
  return binding;
}

async function listRemoteChanges(binding: any, token: string, forceFull = false) {
  const events: GoogleEvent[] = [];
  let pageToken: string | undefined;
  let nextSyncToken: string | undefined;
  do {
    const search = new URLSearchParams({ showDeleted: "true", singleEvents: "false", maxResults: "2500" });
    if (!forceFull && binding.sync_token) search.set("syncToken", binding.sync_token);
    if (pageToken) search.set("pageToken", pageToken);
    const page = await calendarJson<EventList>(token, `/calendars/${encodeURIComponent(binding.calendar_id)}/events?${search}`);
    events.push(...(page.items || [])); pageToken = page.nextPageToken; nextSyncToken = page.nextSyncToken || nextSyncToken;
  } while (pageToken);
  return { events, nextSyncToken };
}

async function upsertRemoteEvent(binding: any, event: GoogleEvent) {
  const remote = remoteRecord(event);
  await transaction(async (client) => {
    const linked = await client.query<any>(
      `select l.*,r.title,r.description,r.start_at,r.due_at,r.custom_fields,r.updated_at record_updated_at,r.deleted_at record_deleted_at
       from google_calendar_event_links l join structured_records r on r.id=l.record_id where l.binding_id=$1 and l.google_event_id=$2 for update`,
      [binding.id, event.id],
    );
    const link = linked.rows[0];
    const remoteUpdated = event.updated ? new Date(event.updated) : new Date();
    if (event.status === "cancelled") {
      if (!link) return;
      const localChanged = binding.last_synced_at && new Date(link.record_updated_at).getTime() > new Date(binding.last_synced_at).getTime();
      if (localChanged && !link.record_deleted_at) {
        await client.query(`insert into google_calendar_conflicts(binding_id,event_link_id,record_id,google_event_id,local_snapshot,remote_snapshot) values($1,$2,$3,$4,$5::jsonb,$6::jsonb)`, [binding.id, link.id, link.record_id, event.id, JSON.stringify(link), JSON.stringify(event)]);
      } else {
        await client.query(`update structured_records set deleted_at=coalesce(deleted_at,now()),updated_at=now() where id=$1`, [link.record_id]);
        await client.query(`update google_calendar_event_links set remote_deleted_at=now(),google_etag=$2,google_updated_at=$3,updated_at=now() where id=$1`, [link.id, event.etag || null, remoteUpdated]);
      }
      return;
    }
    if (!link) {
      const recordId = randomUUID();
      await client.query(`insert into structured_records(id,project_id,title,description,status,priority,start_at,due_at,custom_fields,created_by,updated_by) values($1,$2,$3,$4,'planned','none',$5,$6,$7::jsonb,$8,$8)`, [recordId, binding.project_id, remote.title, remote.description, remote.start_at, remote.due_at, JSON.stringify(remote.custom_fields), binding.user_id]);
      await client.query(`insert into google_calendar_event_links(binding_id,record_id,google_event_id,google_etag,google_updated_at,mutation_fingerprint) values($1,$2,$3,$4,$5,$6)`, [binding.id, recordId, event.id, event.etag || null, remoteUpdated, fingerprint(remote)]);
      return;
    }
    const localSnapshot = { title: link.title, description: link.description, start_at: link.start_at, due_at: link.due_at, custom_fields: link.custom_fields };
    const localChanged = binding.last_synced_at && new Date(link.record_updated_at).getTime() > new Date(binding.last_synced_at).getTime() && fingerprint(localSnapshot) !== link.mutation_fingerprint;
    const remoteChanged = !link.google_updated_at || remoteUpdated.getTime() > new Date(link.google_updated_at).getTime();
    if (localChanged && remoteChanged) {
      await client.query(`insert into google_calendar_conflicts(binding_id,event_link_id,record_id,google_event_id,local_snapshot,remote_snapshot) values($1,$2,$3,$4,$5::jsonb,$6::jsonb)`, [binding.id, link.id, link.record_id, event.id, JSON.stringify(localSnapshot), JSON.stringify(event)]);
      return;
    }
    await client.query(`update structured_records set title=$2,description=$3,start_at=$4,due_at=$5,custom_fields=coalesce(custom_fields,'{}'::jsonb)||$6::jsonb,deleted_at=null,updated_by=$7,updated_at=now() where id=$1`, [link.record_id, remote.title, remote.description, remote.start_at, remote.due_at, JSON.stringify(remote.custom_fields), binding.user_id]);
    await client.query(`update google_calendar_event_links set google_etag=$2,google_updated_at=$3,mutation_fingerprint=$4,remote_deleted_at=null,updated_at=now() where id=$1`, [link.id, event.etag || null, remoteUpdated, fingerprint(remote)]);
  });
}

async function pushLocalChanges(binding: any, token: string) {
  const records = await query<any>(
    `select r.*,l.id link_id,l.google_event_id,l.google_etag,l.local_pushed_at,l.google_updated_at,
       exists(select 1 from google_calendar_conflicts c where c.event_link_id=l.id and c.status='unresolved') has_conflict
     from structured_records r left join google_calendar_event_links l on l.record_id=r.id and l.binding_id=$1
     where r.project_id=$2 and r.deleted_at is null and (r.start_at is not null or r.due_at is not null)
       and ($3::timestamptz is null or r.updated_at>$3::timestamptz or l.id is null) order by r.updated_at limit 1000`,
    [binding.id, binding.project_id, binding.last_synced_at || null],
  );
  let pushed = 0;
  for (const record of records.rows) {
    if (record.has_conflict) continue;
    const payload = googlePayload(record, binding.calendar_time_zone);
    const mutation = fingerprint({ title: record.title, description: record.description, start_at: record.start_at, due_at: record.due_at, custom_fields: record.custom_fields });
    if (!record.google_event_id) {
      const event = await calendarJson<GoogleEvent>(token, `/calendars/${encodeURIComponent(binding.calendar_id)}/events`, { method: "POST", body: JSON.stringify(payload) }, false);
      await query(`insert into google_calendar_event_links(binding_id,record_id,google_event_id,google_etag,google_updated_at,local_pushed_at,mutation_fingerprint) values($1,$2,$3,$4,$5,now(),$6) on conflict(binding_id,record_id) do update set google_event_id=excluded.google_event_id,google_etag=excluded.google_etag,google_updated_at=excluded.google_updated_at,local_pushed_at=now(),mutation_fingerprint=excluded.mutation_fingerprint,updated_at=now()`, [binding.id, record.id, event.id, event.etag || null, event.updated || new Date(), mutation]);
    } else {
      const event = await calendarJson<GoogleEvent>(token, `/calendars/${encodeURIComponent(binding.calendar_id)}/events/${encodeURIComponent(record.google_event_id)}`, { method: "PATCH", headers: record.google_etag ? { "If-Match": record.google_etag } : {}, body: JSON.stringify(payload) }, false);
      await query(`update google_calendar_event_links set google_etag=$2,google_updated_at=$3,local_pushed_at=now(),mutation_fingerprint=$4,updated_at=now() where id=$1`, [record.link_id, event.etag || null, event.updated || new Date(), mutation]);
    }
    pushed += 1;
  }
  return pushed;
}

export async function syncGoogleCalendarBinding(bindingId: string, userId?: string, forceFull = false) {
  const binding = await bindingFor(bindingId, userId);
  const token = await calendarToken(binding.connection_id, userId);
  let remote;
  try { remote = await listRemoteChanges(binding, token, forceFull); }
  catch (error) {
    const dependencyStatus = Number((error as ApiError)?.details && typeof (error as ApiError).details === "object" && "status" in ((error as ApiError).details as object) ? ((error as ApiError).details as any).status : 0);
    if (dependencyStatus !== 410 || forceFull) throw error;
    await query(`update google_calendar_bindings set sync_token=null,updated_at=now() where id=$1`, [binding.id]);
    remote = await listRemoteChanges({ ...binding, sync_token: null }, token, true);
  }
  for (const event of remote.events) await upsertRemoteEvent(binding, event);
  const pushed = await pushLocalChanges(binding, token);
  await query(`update google_calendar_bindings set sync_token=$2,full_sync_completed_at=case when sync_token is null then now() else full_sync_completed_at end,last_synced_at=now(),updated_at=now() where id=$1`, [binding.id, remote.nextSyncToken || binding.sync_token]);
  const conflicts = await query<{ count: string }>(`select count(*)::text count from google_calendar_conflicts where binding_id=$1 and status='unresolved'`, [binding.id]);
  return { bindingId: binding.id, pulled: remote.events.length, pushed, conflicts: Number(conflicts.rows[0]?.count || 0), syncedAt: new Date().toISOString() };
}

export async function googleCalendarRoutes(app: FastifyInstance) {
  app.post("/v1/integrations/google_calendar/connect", { preHandler: authenticate }, async (request) => {
    const input = z.object({ workspaceId: z.string().uuid(), returnTo: z.string().max(1000).optional() }).strict().parse(request.body);
    const member = await query(`select 1 from workspace_members where workspace_id=$1 and user_id=$2 and status='active'`, [input.workspaceId, request.auth.userId]);
    if (!member.rowCount) throw new ApiError(403, "WORKSPACE_PERMISSION_DENIED", "Workspace access is required.");
    const config = configuration(); const state = randomBytes(32).toString("base64url"); const verifier = randomBytes(48).toString("base64url"); const challenge = createHash("sha256").update(verifier).digest("base64url");
    const returnTo = input.returnTo?.startsWith("/") && !input.returnTo.startsWith("//") ? input.returnTo : "/Profile?tab=integrations";
    await query(`insert into integration_oauth_states(provider,user_id,workspace_id,state_hash,pkce_verifier_ciphertext,return_to,expires_at) values('google_calendar',$1,$2,$3,$4,$5,now()+interval '10 minutes')`, [request.auth.userId, input.workspaceId, createHash("sha256").update(state).digest("hex"), encryptToken(verifier, config.vaultSecret)?.toString("base64"), returnTo]);
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: "code", access_type: "offline", prompt: "consent", include_granted_scopes: "false", scope: "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly", state, code_challenge: challenge, code_challenge_method: "S256" }).toString();
    return { url: url.toString() };
  });

  app.get("/v1/integrations/google_calendar/callback", async (request, reply) => {
    const input = z.object({ code: z.string().optional(), state: z.string(), error: z.string().optional() }).parse(request.query); const config = configuration();
    const state = await transaction(async (client) => {
      const result = await client.query<any>(`select user_id,workspace_id,return_to,pkce_verifier_ciphertext from integration_oauth_states where provider='google_calendar' and state_hash=$1 and consumed_at is null and expires_at>now() for update`, [createHash("sha256").update(input.state).digest("hex")]);
      if (!result.rows[0]) throw new ApiError(401, "GOOGLE_CALENDAR_OAUTH_STATE_INVALID", "The Google Calendar connection request expired, was already used, or is invalid.");
      await client.query(`update integration_oauth_states set consumed_at=now() where provider='google_calendar' and state_hash=$1`, [createHash("sha256").update(input.state).digest("hex")]); return result.rows[0];
    });
    const destination = new URL(state.return_to, env.APP_URL);
    if (input.error || !input.code) { destination.searchParams.set("googleCalendar", "cancelled"); return reply.redirect(destination.toString()); }
    const token = tokenSchema.parse(await externalJson<unknown>("google_calendar_oauth", "https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, code: input.code, code_verifier: decryptToken(Buffer.from(state.pkce_verifier_ciphertext, "base64"), config.vaultSecret) || "", redirect_uri: config.redirectUri, grant_type: "authorization_code" }) }, { timeoutMs: 15_000, maxRetries: 0, maxResponseBytes: 256 * 1024 }));
    const account = z.object({ id: z.string(), email: z.string().email(), name: z.string().optional() }).parse(await externalJson<unknown>("google_calendar", "https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: `Bearer ${token.access_token}` } }, { timeoutMs: 15_000, maxRetries: 1, maxResponseBytes: 256 * 1024 }));
    await transaction(async (client) => {
      const connection = await client.query<{ id: string }>(`insert into integration_connections(workspace_id,user_id,provider,external_account_id,display_name,status,scopes,revoked_at,verification_status,last_verification_attempt_at,last_verified_at,last_verification_error_code,permissions_summary) values($1,$2,'google_calendar',$3,$4,'active',$5,null,'verified',now(),now(),null,$6::jsonb) on conflict(workspace_id,user_id,provider,external_account_id) do update set display_name=excluded.display_name,status='active',scopes=excluded.scopes,revoked_at=null,verification_status='verified',last_verification_attempt_at=now(),last_verified_at=now(),last_verification_error_code=null,permissions_summary=excluded.permissions_summary,updated_at=now() returning id`, [state.workspace_id, state.user_id, account.id, account.name || account.email, (token.scope || "").split(" ").filter(Boolean), JSON.stringify({ accountEmail: account.email, access: "Calendar list and event editing" })]);
      await client.query(`insert into integration_tokens(connection_id,encrypted_access_token,encrypted_refresh_token,expires_at) values($1,$2,$3,now()+($4::text||' seconds')::interval) on conflict(connection_id) do update set encrypted_access_token=excluded.encrypted_access_token,encrypted_refresh_token=coalesce(excluded.encrypted_refresh_token,integration_tokens.encrypted_refresh_token),expires_at=excluded.expires_at,updated_at=now()`, [connection.rows[0]!.id, encryptToken(token.access_token, config.vaultSecret), encryptToken(token.refresh_token, config.vaultSecret), token.expires_in || 3600]);
    });
    destination.searchParams.set("googleCalendar", "connected"); return reply.redirect(destination.toString());
  });

  app.get("/v1/integrations/google_calendar/connections", { preHandler: authenticate }, async (request) => ({ connections: (await query(`select id,workspace_id,display_name,status,scopes,created_at,updated_at,${connectionTruthColumns} from integration_connections where user_id=$1 and provider='google_calendar' and status='active' and revoked_at is null order by updated_at desc`, [request.auth.userId])).rows }));
  app.post("/v1/integrations/google_calendar/:connectionId/verify", { preHandler: authenticate }, async (request) => {
    const { connectionId } = params.parse(request.params);
    try {
      const token = await calendarToken(connectionId, request.auth.userId);
      const result = await calendarJson<{ items?: Array<{ id: string; summary?: string; accessRole?: string; primary?: boolean }> }>(token, "/users/me/calendarList?showHidden=false&maxResults=250");
      const writable = (result.items || []).filter((calendar) => ["owner", "writer"].includes(calendar.accessRole || ""));
      const summary = { access: "Calendar list and event editing", writableCalendars: writable.slice(0, 50).map((calendar) => ({ id: calendar.id, name: calendar.summary || calendar.id, primary: Boolean(calendar.primary) })), writableCalendarCount: writable.length };
      await markConnectionVerified(connectionId, summary);
      return { verified: true, permissionsSummary: summary, verifiedAt: new Date().toISOString() };
    } catch (error) {
      const state = await markConnectionVerificationFailed(connectionId, error);
      if (state.reconnect) throw new ApiError(401, "GOOGLE_CALENDAR_RECONNECT_REQUIRED", "Reconnect Google Calendar to continue.");
      throw error;
    }
  });
  app.get("/v1/integrations/google_calendar/:connectionId/calendars", { preHandler: authenticate }, async (request) => {
    const { connectionId } = params.parse(request.params); const token = await calendarToken(connectionId, request.auth.userId);
    const result = await calendarJson<{ items?: Array<{ id: string; summary?: string; primary?: boolean; accessRole?: string; backgroundColor?: string; timeZone?: string }> }>(token, "/users/me/calendarList?minAccessRole=writer&showHidden=false&maxResults=250");
    return { calendars: (result.items || []).map((calendar) => ({ id: calendar.id, name: calendar.summary || calendar.id, primary: Boolean(calendar.primary), accessRole: calendar.accessRole, color: calendar.backgroundColor, timeZone: calendar.timeZone })) };
  });
  app.get("/v1/integrations/google_calendar/:connectionId/bindings", { preHandler: authenticate }, async (request) => { const { connectionId } = params.parse(request.params); await calendarToken(connectionId, request.auth.userId); return { bindings: (await query(`select id,project_id,calendar_id,calendar_name,calendar_time_zone,last_synced_at,full_sync_completed_at,enabled from google_calendar_bindings where connection_id=$1 order by created_at`, [connectionId])).rows }; });
  app.post("/v1/integrations/google_calendar/:connectionId/bindings", { preHandler: authenticate }, async (request, reply) => {
    const { connectionId } = params.parse(request.params); await calendarToken(connectionId, request.auth.userId);
    const input = z.object({ projectId: z.string().uuid(), calendarId: z.string().min(1).max(1_000), calendarName: z.string().max(500).optional(), timeZone: z.string().max(200).optional() }).strict().parse(request.body); await requireProjectRole(input.projectId, request.auth.userId, "editor");
    const connection = await query<{ workspace_id: string }>(`select workspace_id from integration_connections where id=$1 and user_id=$2`, [connectionId, request.auth.userId]); const project = await query<{ workspace_id: string }>(`select workspace_id from projects where id=$1`, [input.projectId]);
    if (!connection.rows[0] || connection.rows[0].workspace_id !== project.rows[0]?.workspace_id) throw new ApiError(409, "GOOGLE_CALENDAR_WORKSPACE_MISMATCH", "The project and Google Calendar connection must belong to the same workspace.");
    const result = await query(`insert into google_calendar_bindings(connection_id,project_id,calendar_id,calendar_name,calendar_time_zone,created_by) values($1,$2,$3,$4,$5,$6) on conflict(connection_id,project_id,calendar_id) do update set calendar_name=excluded.calendar_name,calendar_time_zone=excluded.calendar_time_zone,enabled=true,updated_at=now() returning *`, [connectionId, input.projectId, input.calendarId, input.calendarName || input.calendarId, input.timeZone || null, request.auth.userId]);
    return reply.status(201).send({ binding: result.rows[0] });
  });
  app.post("/v1/integrations/google_calendar/bindings/:bindingId/sync", { preHandler: authenticate, config: { rateLimit: { max: 12, timeWindow: "1 minute" } } }, async (request) => syncGoogleCalendarBinding(bindingParams.parse(request.params).bindingId, request.auth.userId, Boolean((request.body as any)?.forceFull)));
  app.get("/v1/integrations/google_calendar/bindings/:bindingId/events", { preHandler: authenticate }, async (request) => {
    const binding = await bindingFor(bindingParams.parse(request.params).bindingId, request.auth.userId); await requireProjectRole(binding.project_id, request.auth.userId, "viewer");
    return { events: (await query(`select l.id event_link_id,l.google_event_id,l.google_etag,l.google_updated_at,r.id record_id,r.title,r.description,r.start_at,r.due_at,r.status,r.custom_fields,r.updated_at from google_calendar_event_links l join structured_records r on r.id=l.record_id where l.binding_id=$1 and r.deleted_at is null and l.remote_deleted_at is null order by r.start_at nulls last,r.title`, [binding.id])).rows };
  });
  app.post("/v1/integrations/google_calendar/bindings/:bindingId/events", { preHandler: authenticate }, async (request, reply) => {
    const binding = await bindingFor(bindingParams.parse(request.params).bindingId, request.auth.userId); await requireProjectRole(binding.project_id, request.auth.userId, "editor"); const input = eventInput.parse(request.body); const token = await calendarToken(binding.connection_id, request.auth.userId); const recordId = randomUUID(); const googleEventId = `nxb${recordId.replace(/-/g, "")}`;
    const record = { id: recordId, title: input.title, description: input.description, start_at: input.startAt, due_at: input.endAt, custom_fields: { googleCalendar: { eventId: googleEventId, location: input.location, allDay: input.allDay, timeZone: input.timeZone || binding.calendar_time_zone || null, recurrence: input.recurrence, attendees: input.attendees.map((email) => ({ email })) } } };
    const remote = await calendarJson<GoogleEvent>(token, `/calendars/${encodeURIComponent(binding.calendar_id)}/events`, { method: "POST", body: JSON.stringify({ id: googleEventId, ...googlePayload(record, input.timeZone || binding.calendar_time_zone), extendedProperties: { private: { nexboardRecordId: recordId, nexboardBindingId: binding.id } } }) }, false);
    await transaction(async (client) => { await client.query(`insert into structured_records(id,project_id,title,description,status,priority,start_at,due_at,custom_fields,created_by,updated_by) values($1,$2,$3,$4,'planned','none',$5,$6,$7::jsonb,$8,$8)`, [recordId, binding.project_id, input.title, input.description, input.startAt, input.endAt, JSON.stringify(record.custom_fields), request.auth.userId]); await client.query(`insert into google_calendar_event_links(binding_id,record_id,google_event_id,google_etag,google_updated_at,local_pushed_at,mutation_fingerprint) values($1,$2,$3,$4,$5,now(),$6)`, [binding.id, recordId, remote.id, remote.etag || null, remote.updated || new Date(), fingerprint(record)]); });
    return reply.status(201).send({ event: { recordId, googleEventId: remote.id, title: input.title, startAt: input.startAt, endAt: input.endAt } });
  });
  app.patch("/v1/integrations/google_calendar/bindings/:bindingId/events/:eventLinkId", { preHandler: authenticate }, async (request) => {
    const { bindingId, eventLinkId } = eventLinkParams.parse(request.params); const binding = await bindingFor(bindingId, request.auth.userId); await requireProjectRole(binding.project_id, request.auth.userId, "editor"); const input = eventPatch.parse(request.body);
    const current = await query<any>(`select l.*,r.title,r.description,r.start_at,r.due_at,r.custom_fields from google_calendar_event_links l join structured_records r on r.id=l.record_id where l.id=$1 and l.binding_id=$2 and r.deleted_at is null`, [eventLinkId, binding.id]); const existing = current.rows[0]; if (!existing) throw new ApiError(404, "GOOGLE_CALENDAR_EVENT_NOT_FOUND", "Calendar event not found.");
    const merged = { title: input.title ?? existing.title, description: input.description ?? existing.description, start_at: input.startAt ?? existing.start_at, due_at: input.endAt ?? existing.due_at, custom_fields: { ...(existing.custom_fields || {}), googleCalendar: { ...(existing.custom_fields?.googleCalendar || {}), ...(input.location !== undefined ? { location: input.location } : {}), ...(input.allDay !== undefined ? { allDay: input.allDay } : {}), ...(input.timeZone !== undefined ? { timeZone: input.timeZone } : {}), ...(input.attendees !== undefined ? { attendees: input.attendees.map((email: string) => ({ email })) } : {}), ...(input.recurrence !== undefined ? { recurrence: input.recurrence } : {}) } } };
    if (new Date(merged.due_at).getTime() <= new Date(merged.start_at).getTime()) throw new ApiError(400, "GOOGLE_CALENDAR_EVENT_RANGE_INVALID", "Event end must be after its start.");
    const token = await calendarToken(binding.connection_id, request.auth.userId); const remote = await calendarJson<GoogleEvent>(token, `/calendars/${encodeURIComponent(binding.calendar_id)}/events/${encodeURIComponent(existing.google_event_id)}`, { method: "PATCH", headers: existing.google_etag ? { "If-Match": existing.google_etag } : {}, body: JSON.stringify(googlePayload(merged, merged.custom_fields.googleCalendar.timeZone || binding.calendar_time_zone)) }, false);
    await transaction(async (client) => { await client.query(`update structured_records set title=$2,description=$3,start_at=$4,due_at=$5,custom_fields=$6::jsonb,updated_by=$7,updated_at=now() where id=$1`, [existing.record_id, merged.title, merged.description, merged.start_at, merged.due_at, JSON.stringify(merged.custom_fields), request.auth.userId]); await client.query(`update google_calendar_event_links set google_etag=$2,google_updated_at=$3,local_pushed_at=now(),mutation_fingerprint=$4,updated_at=now() where id=$1`, [eventLinkId, remote.etag || null, remote.updated || new Date(), fingerprint(merged)]); }); return { updated: true, event: remote };
  });
  app.delete("/v1/integrations/google_calendar/bindings/:bindingId/events/:eventLinkId", { preHandler: authenticate }, async (request) => {
    const { bindingId, eventLinkId } = eventLinkParams.parse(request.params); const binding = await bindingFor(bindingId, request.auth.userId); await requireProjectRole(binding.project_id, request.auth.userId, "editor"); const linked = await query<any>(`select google_event_id,record_id from google_calendar_event_links where id=$1 and binding_id=$2`, [eventLinkId, binding.id]); if (!linked.rows[0]) throw new ApiError(404, "GOOGLE_CALENDAR_EVENT_NOT_FOUND", "Calendar event not found."); const token = await calendarToken(binding.connection_id, request.auth.userId);
    await externalFetch("google_calendar", `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(binding.calendar_id)}/events/${encodeURIComponent(linked.rows[0].google_event_id)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }, { timeoutMs: 20_000, maxRetries: 0, idempotent: true, maxResponseBytes: 1024 });
    await transaction(async (client) => { await client.query(`update structured_records set deleted_at=now(),updated_by=$2,updated_at=now() where id=$1`, [linked.rows[0].record_id, request.auth.userId]); await client.query(`update google_calendar_event_links set remote_deleted_at=now(),updated_at=now() where id=$1`, [eventLinkId]); }); return { deleted: true };
  });
  app.get("/v1/integrations/google_calendar/bindings/:bindingId/conflicts", { preHandler: authenticate }, async (request) => { const binding = await bindingFor(bindingParams.parse(request.params).bindingId, request.auth.userId); return { conflicts: (await query(`select id,record_id,google_event_id,local_snapshot,remote_snapshot,status,created_at from google_calendar_conflicts where binding_id=$1 and status='unresolved' order by created_at desc`, [binding.id])).rows }; });
  app.patch("/v1/integrations/google_calendar/conflicts/:conflictId", { preHandler: authenticate }, async (request) => {
    const { conflictId } = conflictParams.parse(request.params); const input = z.object({ resolution: z.enum(["keep_local", "keep_google"]) }).strict().parse(request.body);
    const result = await query<any>(`select c.*,b.connection_id,b.calendar_id,b.calendar_time_zone,ic.user_id from google_calendar_conflicts c join google_calendar_bindings b on b.id=c.binding_id join integration_connections ic on ic.id=b.connection_id where c.id=$1 and c.status='unresolved'`, [conflictId]); const conflict = result.rows[0];
    if (!conflict || conflict.user_id !== request.auth.userId) throw new ApiError(404, "GOOGLE_CALENDAR_CONFLICT_NOT_FOUND", "Calendar conflict not found.");
    if (input.resolution === "keep_google") { const remote = remoteRecord(conflict.remote_snapshot); await query(`update structured_records set title=$2,description=$3,start_at=$4,due_at=$5,custom_fields=coalesce(custom_fields,'{}'::jsonb)||$6::jsonb,deleted_at=null,updated_by=$7,updated_at=now() where id=$1`, [conflict.record_id, remote.title, remote.description, remote.start_at, remote.due_at, JSON.stringify(remote.custom_fields), request.auth.userId]); }
    else { const token = await calendarToken(conflict.connection_id, request.auth.userId); await calendarJson(token, `/calendars/${encodeURIComponent(conflict.calendar_id)}/events/${encodeURIComponent(conflict.google_event_id)}`, { method: "PATCH", body: JSON.stringify(googlePayload(conflict.local_snapshot, conflict.calendar_time_zone)) }, false); }
    await query(`update google_calendar_conflicts set status=$2,resolved_by=$3,resolved_at=now() where id=$1`, [conflictId, input.resolution, request.auth.userId]); return { resolved: true, resolution: input.resolution };
  });
  app.delete("/v1/integrations/google_calendar/:connectionId", { preHandler: authenticate }, async (request) => { const { connectionId } = params.parse(request.params); const changed = await query(`update integration_connections set status='revoked',revoked_at=now(),updated_at=now() where id=$1 and user_id=$2 and provider='google_calendar' and revoked_at is null`, [connectionId, request.auth.userId]); if (!changed.rowCount) throw new ApiError(404, "GOOGLE_CALENDAR_CONNECTION_NOT_FOUND", "Google Calendar connection not found."); await query(`delete from integration_tokens where connection_id=$1`, [connectionId]); return { disconnected: true }; });
}
