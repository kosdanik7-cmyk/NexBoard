import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import path from "node:path";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

type LegacyRecord = Record<string, unknown> & { id?: string };
type Phase = "dry-run" | "users" | "projects" | "assets" | "billing" | "verify" | "delta";
const phase = (process.argv[2] || "dry-run") as Phase;
if (!["dry-run", "users", "projects", "assets", "billing", "verify", "delta"].includes(phase)) throw new Error(`Unknown migration phase: ${phase}`);
const dryRun = phase === "dry-run" || process.argv.includes("--dry-run");
const required = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SECRET_KEY"] as const;
if (!dryRun) for (const key of required) if (!process.env[key]) throw new Error(`${key} is required.`);

const exportDir = process.env.BASE44_EXPORT_DIR || path.resolve("migration-data/base44");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL || "postgresql://dry-run:dry-run@127.0.0.1:1/dry-run", ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined });
const auth = createClient(process.env.SUPABASE_URL || "https://dry-run.invalid", process.env.SUPABASE_SECRET_KEY || "dry-run-placeholder-key", { auth: { persistSession: false, autoRefreshToken: false } });

async function records(entity: string): Promise<LegacyRecord[]> {
  const file = path.join(exportDir, `${entity}.json`);
  if (existsSync(file)) {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    return Array.isArray(parsed) ? parsed : parsed.items || parsed.data || [];
  }
  if (!process.env.BASE44_API_URL || !process.env.BASE44_APP_ID || !process.env.BASE44_ACCESS_TOKEN) {
    throw new Error(`Missing ${file}. Export Base44 ${entity} records there or configure the migration-only Base44 API variables.`);
  }
  const response = await fetch(`${process.env.BASE44_API_URL.replace(/\/$/, "")}/api/apps/${process.env.BASE44_APP_ID}/entities/${entity}`, {
    headers: { Authorization: `Bearer ${process.env.BASE44_ACCESS_TOKEN}`, "X-App-Id": process.env.BASE44_APP_ID },
  });
  if (!response.ok) throw new Error(`Base44 ${entity} export failed with ${response.status}`);
  const parsed = await response.json() as { data?: LegacyRecord[]; items?: LegacyRecord[] } | LegacyRecord[];
  return Array.isArray(parsed) ? parsed : parsed.data || parsed.items || [];
}

async function optionalRecords(entity: string) {
  const file = path.join(exportDir, `${entity}.json`);
  if (!existsSync(file) && (!process.env.BASE44_API_URL || !process.env.BASE44_APP_ID || !process.env.BASE44_ACCESS_TOKEN)) return [];
  return records(entity);
}

async function exportedEntityNames() {
  const fromDirectory = existsSync(exportDir)
    ? (await readdir(exportDir)).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5))
    : [];
  const configured = String(process.env.BASE44_ENTITY_LIST || "").split(",").map((name) => name.trim()).filter(Boolean);
  return [...new Set([...fromDirectory, ...configured])];
}

async function state(entity: string, legacyId: string) {
  if (dryRun) return undefined;
  return (await db.query<{ status: string; target_id: string | null }>(`select status,target_id from migration_state where source='base44' and entity_type=$1 and legacy_id=$2`, [entity, legacyId])).rows[0];
}

async function mark(entity: string, legacyId: string, status: string, targetId?: string | null, error?: string, metadata: Record<string, unknown> = {}) {
  if (dryRun) return;
  await db.query(
    `insert into migration_state(source,entity_type,legacy_id,target_id,status,attempts,error,metadata)
     values('base44',$1,$2,$3,$4,1,$5,$6::jsonb)
     on conflict(source,entity_type,legacy_id) do update set target_id=coalesce(excluded.target_id,migration_state.target_id),status=excluded.status,
     attempts=migration_state.attempts+1,error=excluded.error,metadata=migration_state.metadata||excluded.metadata,updated_at=now()`,
    [entity, legacyId, targetId || null, status, error || null, JSON.stringify(metadata)],
  );
}

function parseCanvas(value: unknown): LegacyRecord[] {
  if (!value) return [];
  if (typeof value === "string") {
    if (value.startsWith("http")) throw new Error("Remote canvas snapshots must be downloaded into the export before project migration.");
    try { value = JSON.parse(value); } catch { return []; }
  }
  const data = value as { objects?: LegacyRecord[] };
  return Array.isArray(data?.objects) ? data.objects : [];
}

function jsonObject(value: unknown) {
  if (!value) return {};
  if (typeof value === "string") { try { return JSON.parse(value); } catch { return {}; } }
  return typeof value === "object" ? value : {};
}

const alreadyImported = (record: { status?: string } | undefined) => ["migrated", "verified"].includes(String(record?.status || ""));

function stableMigrationUuid(kind: string, legacyId: string) {
  const hex = createHash("sha256").update(`nexboard:${kind}:${legacyId}`).digest("hex").slice(0, 32).split("");
  hex[12] = "4";
  hex[16] = ["8", "9", "a", "b"][Number.parseInt(hex[16] || "0", 16) % 4]!;
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function attachAssetId(value: unknown, sourceUrl: string, assetId: string): { value: unknown; changed: boolean } {
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((child) => { const result = attachAssetId(child, sourceUrl, assetId); changed ||= result.changed; return result.value; });
    return { value: next, changed };
  }
  if (!value || typeof value !== "object") return { value, changed: false };
  const next = { ...(value as Record<string, unknown>) };
  let changed = false;
  for (const [key, child] of Object.entries(next)) {
    if (["src", "url", "audio_url", "file_url", "imageUrl", "profile_picture"].includes(key) && child === sourceUrl) {
      next.asset_id = assetId;
      changed = true;
    } else if (child && typeof child === "object") {
      const nested = attachAssetId(child, sourceUrl, assetId);
      next[key] = nested.value;
      changed ||= nested.changed;
    }
  }
  return { value: next, changed };
}

function legacyDate(value: unknown) {
  if (value == null || value === "") return null;
  const numeric = typeof value === "number" ? value : /^\d+$/.test(String(value)) ? Number(value) : Number.NaN;
  const date = Number.isFinite(numeric) ? new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric) : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function legacyPlan(value: unknown) {
  const plan = String(value || "free").toLowerCase();
  if (plan.includes("ultra") || plan.includes("enterprise") || plan.includes("business")) return plan.includes("enterprise") ? "enterprise" : "ultra";
  if (plan.includes("pro") || plan.includes("premium") || plan.includes("paid")) return "pro";
  return "free";
}

async function migrateUsers() {
  const users = await records("User");
  console.log(JSON.stringify({ phase: "users", records: users.length, dryRun }));
  for (const user of users) {
    const legacyId = String(user.id || "");
    const email = String(user.email || "").trim().toLowerCase();
    if (!legacyId || !email) continue;
    if (alreadyImported(await state("User", legacyId))) continue;
    if (dryRun) { console.log(JSON.stringify({ entity: "User", legacyId, email, action: "import" })); continue; }
    try {
      let profile = (await db.query<{ id: string }>(`select id from profiles where lower(email::text)=$1`, [email])).rows[0];
      if (!profile) {
        const created = await auth.auth.admin.createUser({ email, email_confirm: Boolean(user.is_verified), user_metadata: { full_name: String(user.full_name || "") } });
        if (created.error || !created.data.user) throw created.error || new Error("Supabase user creation failed");
        profile = { id: created.data.user.id };
      }
      await db.query(
        `update profiles set full_name=$2,profile_colour=coalesce($3,profile_colour),legacy_base44_user_id=$4,migration_status='imported',updated_at=now() where id=$1`,
        [profile.id, String(user.full_name || ""), user.profile_color || null, legacyId],
      );
      await mark("User", legacyId, "migrated", profile.id, undefined, { requiresPasswordReset: true });
    } catch (error) { await mark("User", legacyId, "failed", null, error instanceof Error ? error.message : String(error)); }
  }
}

async function migrateProjects() {
  const projects = await records("Project");
  console.log(JSON.stringify({ phase: "projects", records: projects.length, dryRun }));
  for (const project of projects) {
    const legacyId = String(project.id || "");
    if (!legacyId || alreadyImported(await state("Project", legacyId))) continue;
    if (dryRun) { console.log(JSON.stringify({ entity: "Project", legacyId, objects: parseCanvas(project.canvas_data).length, action: "import" })); continue; }
    const client = await db.connect();
    try {
      await client.query("begin");
      const owner = await client.query<{ id: string; default_workspace_id: string }>(`select id,default_workspace_id from profiles where legacy_base44_user_id=$1 or lower(email::text)=lower($2) limit 1`, [project.owner_id || "", project.owner_email || ""]);
      if (!owner.rows[0]) throw new Error("Project owner was not migrated");
      const targetId = (await state("Project", legacyId))?.target_id || randomUUID();
      const objects = parseCanvas(project.canvas_data);
      await client.query(
        `insert into projects(id,workspace_id,owner_id,name,description,revision,board_theme,settings,public_share_enabled,public_share_id,legacy_base44_project_id,migration_status)
         values($1,$2,$3,$4,$5,1,$6::jsonb,$7::jsonb,$8,$9,$10,'imported')
         on conflict(legacy_base44_project_id) do update set name=excluded.name,description=excluded.description,updated_at=now()`,
        [targetId, owner.rows[0].default_workspace_id, owner.rows[0].id, String(project.name || "Untitled"), String(project.description || ""),
          JSON.stringify(jsonObject(project.board_theme)), JSON.stringify(jsonObject(project.settings)), Boolean(project.public_share_enabled || project.is_public), project.public_share_id || project.share_id || null, legacyId],
      );
      for (let index = 0; index < objects.length; index += 1) {
        const object = objects[index]!;
        const id = String(object.id || `migrated-${index}`);
        const { type = "unknown", x = 0, y = 0, w = 100, h = 100, width, height, rotation = 0, zIndex = index, parentId = null, locked = false, hidden = false, ...data } = object;
        delete data._sync;
        await client.query(
          `insert into canvas_objects(id,project_id,type,x,y,width,height,rotation,z_index,parent_id,locked,hidden,data,object_version,created_by,updated_by)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,1,$14,$14)
           on conflict(project_id,id) do update set data=excluded.data,x=excluded.x,y=excluded.y,width=excluded.width,height=excluded.height,updated_at=now()`,
          [id, targetId, String(type), Number(x), Number(y), Number(width ?? w), Number(height ?? h), Number(rotation), Number(zIndex), parentId, Boolean(locked), Boolean(hidden), JSON.stringify(data), owner.rows[0].id],
        );
      }
      let collaboratorRoles: Record<string, string> = {};
      try { collaboratorRoles = typeof project.collaborator_roles === "string" ? JSON.parse(project.collaborator_roles) : project.collaborator_roles as Record<string, string> || {}; } catch { collaboratorRoles = {}; }
      for (const entry of Array.isArray(project.collaborators) ? project.collaborators : []) {
        const [rawEmail, legacyRole] = String(entry).split(":");
        const email = String(rawEmail || "").trim().toLowerCase();
        const member = await client.query<{ id: string }>(`select id from profiles where lower(email::text)=lower($1)`, [email]);
        if (!member.rows[0] || member.rows[0].id === owner.rows[0].id) continue;
        const requested = String(collaboratorRoles[email] || legacyRole || "viewer").toLowerCase();
        const role = ["admin", "editor", "commenter", "viewer"].includes(requested) ? requested : "viewer";
        await client.query(`insert into project_members(project_id,user_id,role,status) values($1,$2,$3,'active') on conflict(project_id,user_id) do update set role=excluded.role,status='active',updated_at=now()`, [targetId, member.rows[0].id, role]);
      }
      await client.query(`insert into project_snapshots(project_id,revision,compressed_snapshot,created_by,reason,name) values($1,1,$2::jsonb,$3,'pre_migration','Base44 import') on conflict do nothing`, [targetId, JSON.stringify(objects), owner.rows[0].id]);
      await client.query("commit");
      await mark("Project", legacyId, "migrated", targetId, undefined, { objectCount: objects.length });
    } catch (error) { await client.query("rollback"); await mark("Project", legacyId, "failed", null, error instanceof Error ? error.message : String(error)); }
    finally { client.release(); }
  }
}

async function migrateInvitations() {
  const invitations = await optionalRecords("ProjectInvitation");
  console.log(JSON.stringify({ phase: "invitations", records: invitations.length, dryRun }));
  for (const invitation of invitations) {
    const legacyId = String(invitation.id || "");
    if (!legacyId || alreadyImported(await state("ProjectInvitation", legacyId))) continue;
    if (dryRun) { console.log(JSON.stringify({ entity: "ProjectInvitation", legacyId, action: "import" })); continue; }
    try {
      const project = await db.query<{ id: string; workspace_id: string; owner_id: string }>(`select id,workspace_id,owner_id from projects where legacy_base44_project_id=$1 or id::text=$1`, [String(invitation.project_id || "")]);
      if (!project.rows[0]) throw new Error("Invitation project was not migrated");
      const inviter = await db.query<{ id: string }>(`select id from profiles where lower(email::text)=lower($1) limit 1`, [String(invitation.owner_email || "")]);
      const rawStatus = String(invitation.status || "pending").toLowerCase();
      const status = ["pending", "accepted", "declined", "revoked", "expired"].includes(rawStatus) ? rawStatus : "pending";
      const token = String(invitation.token || randomUUID());
      const result = await db.query<{ id: string }>(
        `insert into invitations(workspace_id,project_id,email,role,status,token_hash,invited_by,expires_at,created_at)
         values($1,$2,$3,$4,$5,$6,$7,coalesce($8::timestamptz,now()+interval '7 days'),coalesce($9::timestamptz,now())) returning id`,
        [project.rows[0].workspace_id, project.rows[0].id, String(invitation.invited_email || invitation.email || "").toLowerCase(),
          ["admin", "editor", "commenter", "viewer"].includes(String(invitation.role || "").toLowerCase()) ? String(invitation.role).toLowerCase() : "viewer",
          status, createHash("sha256").update(token).digest("hex"), inviter.rows[0]?.id || project.rows[0].owner_id,
          invitation.expires_at || null, invitation.created_date || invitation.created_at || null],
      );
      await mark("ProjectInvitation", legacyId, "migrated", result.rows[0]?.id);
    } catch (error) { await mark("ProjectInvitation", legacyId, "failed", null, error instanceof Error ? error.message : String(error)); }
  }
}

async function migrateCompatibilityRecords() {
  const excluded = new Set(["User", "Project", "UserAsset", "ProjectInvitation"]);
  const entities = (await exportedEntityNames()).filter((entity) => !excluded.has(entity));
  for (const entity of entities) {
    const source = await records(entity);
    console.log(JSON.stringify({ phase: "compatibility", entity, records: source.length, dryRun }));
    for (const record of source) {
      const legacyId = String(record.id || "");
      if (!legacyId || alreadyImported(await state(entity, legacyId))) continue;
      if (dryRun) { console.log(JSON.stringify({ entity, legacyId, action: "import_app_record" })); continue; }
      try {
        const project = record.project_id ? await db.query<{ id: string; workspace_id: string; owner_id: string }>(`select id,workspace_id,owner_id from projects where legacy_base44_project_id=$1 or id::text=$1`, [String(record.project_id)]) : { rows: [] as { id: string; workspace_id: string; owner_id: string }[] };
        const identity = String(record.created_by || record.owner_id || record.user_id || record.user_email || record.owner_email || record.author_email || "");
        const owner = await db.query<{ id: string; default_workspace_id: string }>(`select id,default_workspace_id from profiles where legacy_base44_user_id=$1 or lower(email::text)=lower($1) limit 1`, [identity]);
        const ownerId = owner.rows[0]?.id || project.rows[0]?.owner_id;
        const workspaceId = project.rows[0]?.workspace_id || owner.rows[0]?.default_workspace_id;
        if (!ownerId) throw new Error("Record owner could not be reconciled");
        const { id: _id, ...data } = record;
        const target = await db.query<{ id: string }>(
          `insert into app_records(entity_name,owner_user_id,workspace_id,project_id,data,legacy_base44_id,created_at,updated_at)
           values($1,$2,$3,$4,$5::jsonb,$6,coalesce($7::timestamptz,now()),coalesce($8::timestamptz,now()))
           on conflict(entity_name,legacy_base44_id) do update set data=excluded.data,updated_at=excluded.updated_at returning id`,
          [entity, ownerId, workspaceId || null, project.rows[0]?.id || null, JSON.stringify(data), legacyId, record.created_date || record.created_at || null, record.updated_date || record.updated_at || null],
        );
        await mark(entity, legacyId, "migrated", target.rows[0]?.id);
      } catch (error) { await mark(entity, legacyId, "failed", null, error instanceof Error ? error.message : String(error)); }
    }
  }
}

class HashStream extends Transform {
  hash = createHash("sha256");
  _transform(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null, data?: Buffer) => void) { this.hash.update(chunk); callback(null, chunk); }
  digest() { return this.hash.digest("hex"); }
}

async function migrateAssets() {
  const assets = await records("UserAsset");
  const users = await optionalRecords("User");
  const avatarUrls = new Set(users.map((user) => String(user.profile_picture || user.avatar_url || "")).filter((url) => url.startsWith("http")));
  console.log(JSON.stringify({ phase: "assets", records: assets.length, dryRun }));
  if (dryRun) return;
  const s3 = new S3Client({ region: "auto", endpoint: process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! } });
  for (const asset of assets) {
    const legacyId = String(asset.id || "");
    if (!legacyId || alreadyImported(await state("UserAsset", legacyId))) continue;
    try {
      const owner = await db.query<{ id: string; default_workspace_id: string }>(`select id,default_workspace_id from profiles where legacy_base44_user_id=$1 or lower(email::text)=lower($2) limit 1`, [asset.created_by || "", asset.owner_email || ""]);
      if (!owner.rows[0]) throw new Error("Asset owner was not migrated");
      const sourceUrl = String(asset.file_url || asset.url || "");
      if (!sourceUrl.startsWith("http")) throw new Error("Asset source URL is missing");
      const response = await fetch(sourceUrl);
      if (!response.ok || !response.body) throw new Error(`Asset download failed: ${response.status}`);
      const targetId = stableMigrationUuid("asset", legacyId);
      const objectKey = `workspaces/${owner.rows[0].default_workspace_id}/migrated/${targetId}`;
      const hashing = new HashStream();
      const stream = Readable.fromWeb(response.body as never).pipe(hashing);
      await s3.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET!, Key: objectKey, Body: stream, ContentLength: Number(response.headers.get("content-length") || asset.size_bytes || 0) || undefined, ContentType: String(asset.mime_type || response.headers.get("content-type") || "application/octet-stream") }));
      const sha256 = hashing.digest();
      const metadata = await s3.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET!, Key: objectKey }));
      const expectedSize = Number(response.headers.get("content-length") || asset.size_bytes || 0);
      const confirmedSize = Number(metadata.ContentLength || 0);
      if (expectedSize > 0 && confirmedSize !== expectedSize) throw new Error(`Migrated asset size mismatch: expected ${expectedSize}, received ${confirmedSize}`);
      const confirmedType = String(metadata.ContentType || asset.mime_type || response.headers.get("content-type") || "application/octet-stream");
      await db.query(
        `insert into assets(id,workspace_id,owner_id,storage_provider,bucket,object_key,original_name,mime_type,size_bytes,sha256,status,legacy_source_url,legacy_base44_id)
         values($1,$2,$3,'r2',$4,$5,$6,$7,$8,$9,'ready',$10,$11)
         on conflict(legacy_base44_id) do update set sha256=excluded.sha256,size_bytes=excluded.size_bytes,mime_type=excluded.mime_type,status='ready',updated_at=now()`,
        [targetId, owner.rows[0].default_workspace_id, owner.rows[0].id, process.env.R2_BUCKET, objectKey, String(asset.name || asset.original_name || "Migrated file"),
          confirmedType, confirmedSize, sha256, sourceUrl, legacyId],
      );
      const candidates = await db.query<{ project_id: string; id: string; data: Record<string, unknown> }>(
        `select project_id,id,data from canvas_objects where deleted_at is null and position($1 in data::text)>0`, [sourceUrl],
      );
      for (const object of candidates.rows) {
        const patched = attachAssetId(object.data, sourceUrl, targetId);
        if (!patched.changed) continue;
        await db.query(`update canvas_objects set data=$3::jsonb,updated_at=now() where project_id=$1 and id=$2`, [object.project_id, object.id, JSON.stringify(patched.value)]);
        await db.query(`insert into asset_references(asset_id,project_id,object_id,reference_type) values($1,$2,$3,'canvas_object') on conflict do nothing`, [targetId, object.project_id, object.id]);
      }
      if (avatarUrls.has(sourceUrl)) await db.query(`update profiles set avatar_asset_id=$2,updated_at=now() where id=$1`, [owner.rows[0].id, targetId]);
      await mark("UserAsset", legacyId, "migrated", targetId, undefined, { sha256 });
    } catch (error) { await mark("UserAsset", legacyId, "failed", null, error instanceof Error ? error.message : String(error)); }
  }
}

async function migrateBilling() {
  const users = await records("User");
  console.log(JSON.stringify({ phase: "billing", records: users.length, dryRun }));
  for (const user of users.filter((item) => item.stripe_customer_id || item.stripe_subscription_id)) {
    const legacyId = String(user.id || "");
    if (alreadyImported(await state("Billing", legacyId))) continue;
    if (dryRun) { console.log(JSON.stringify({ entity: "Billing", legacyId, customer: user.stripe_customer_id, subscription: user.stripe_subscription_id })); continue; }
    try {
      const profile = await db.query<{ id: string; default_workspace_id: string }>(`select id,default_workspace_id from profiles where legacy_base44_user_id=$1`, [legacyId]);
      if (!profile.rows[0]) throw new Error("Billing user was not migrated");
      if (user.stripe_customer_id) await db.query(`insert into billing_customers(workspace_id,user_id,stripe_customer_id) values($1,$2,$3) on conflict(workspace_id) do update set stripe_customer_id=excluded.stripe_customer_id`, [profile.rows[0].default_workspace_id, profile.rows[0].id, user.stripe_customer_id]);
      if (user.stripe_subscription_id) {
        if (!user.stripe_customer_id) throw new Error("Subscription has no Stripe customer ID; reconcile it in Stripe before import");
        const planId = legacyPlan(user.subscription_plan || user.plan);
        const priceId = user.stripe_price_id || user.subscription_price_id || null;
        const periodStart = legacyDate(user.current_period_start || user.period_start);
        const periodEnd = legacyDate(user.current_period_end || user.period_end || user.subscription_end_date);
        const trialEnd = legacyDate(user.trial_end || user.trial_ends_at);
        const subscription = await db.query<{ id: string }>(
          `insert into subscriptions(workspace_id,user_id,stripe_subscription_id,stripe_customer_id,stripe_price_id,plan_id,status,period_start,period_end,trial_end,cancel_at_period_end,entitlements)
           select $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,entitlements from plan_entitlements where plan_id=$6
           on conflict(stripe_subscription_id) do update set stripe_customer_id=excluded.stripe_customer_id,
             stripe_price_id=coalesce(excluded.stripe_price_id,subscriptions.stripe_price_id),plan_id=excluded.plan_id,status=excluded.status,
             period_start=coalesce(excluded.period_start,subscriptions.period_start),period_end=coalesce(excluded.period_end,subscriptions.period_end),
             trial_end=coalesce(excluded.trial_end,subscriptions.trial_end),cancel_at_period_end=excluded.cancel_at_period_end,
             entitlements=excluded.entitlements,updated_at=now() returning id`,
          [profile.rows[0].default_workspace_id, profile.rows[0].id, user.stripe_subscription_id, user.stripe_customer_id, priceId,
            planId, String(user.subscription_status || "active"), periodStart, periodEnd, trialEnd, Boolean(user.cancel_at_period_end)],
        );
        if (subscription.rows[0] && user.stripe_subscription_item_id && priceId) {
          await db.query(
            `insert into subscription_items(subscription_id,stripe_item_id,stripe_price_id,quantity) values($1,$2,$3,$4)
             on conflict(stripe_item_id) do update set stripe_price_id=excluded.stripe_price_id,quantity=excluded.quantity,updated_at=now()`,
            [subscription.rows[0].id, user.stripe_subscription_item_id, priceId, Number(user.subscription_quantity || 1)],
          );
        }
      }
      await mark("Billing", legacyId, "migrated", profile.rows[0].default_workspace_id, undefined, { preservedCustomerId: Boolean(user.stripe_customer_id), preservedSubscriptionId: Boolean(user.stripe_subscription_id) });
    } catch (error) { await mark("Billing", legacyId, "failed", null, error instanceof Error ? error.message : String(error)); }
  }
}

async function verify() {
  const migrated = await db.query<{ entity_type: string; legacy_id: string; target_id: string | null }>(`select entity_type,legacy_id,target_id from migration_state where source='base44' and status='migrated'`);
  for (const item of migrated.rows) {
    let exists = false;
    if (item.entity_type === "User") exists = Boolean((await db.query(`select 1 from profiles where id::text=$1 and legacy_base44_user_id=$2`, [item.target_id, item.legacy_id])).rowCount);
    else if (item.entity_type === "Project") exists = Boolean((await db.query(`select 1 from projects where id::text=$1 and legacy_base44_project_id=$2`, [item.target_id, item.legacy_id])).rowCount);
    else if (item.entity_type === "UserAsset") exists = Boolean((await db.query(`select 1 from assets where id::text=$1 and legacy_base44_id=$2 and status='ready'`, [item.target_id, item.legacy_id])).rowCount);
    else if (item.entity_type === "ProjectInvitation") exists = Boolean((await db.query(`select 1 from invitations where id::text=$1`, [item.target_id])).rowCount);
    else if (item.entity_type === "Billing") exists = Boolean((await db.query(`select 1 from billing_customers where workspace_id::text=$1 union all select 1 from subscriptions where workspace_id::text=$1 limit 1`, [item.target_id])).rowCount);
    else exists = Boolean((await db.query(`select 1 from app_records where id::text=$1 and entity_name=$2 and legacy_base44_id=$3`, [item.target_id, item.entity_type, item.legacy_id])).rowCount);
    await db.query(`update migration_state set status=$4,error=$5,updated_at=now() where source='base44' and entity_type=$1 and legacy_id=$2 and target_id is not distinct from $3`, [item.entity_type, item.legacy_id, item.target_id, exists ? "verified" : "failed", exists ? null : "Target verification failed"]);
  }
  const result = await db.query(`select entity_type,status,count(*)::int count from migration_state where source='base44' group by entity_type,status order by entity_type,status`);
  console.table(result.rows);
  const failed = result.rows.filter((row: Record<string, unknown>) => row.status === "failed").reduce((sum: number, row: Record<string, unknown>) => sum + Number(row.count), 0);
  if (failed) process.exitCode = 2;
}

try {
  if (phase === "dry-run") { await migrateUsers(); await migrateProjects(); await migrateAssets(); await migrateInvitations(); await migrateCompatibilityRecords(); await migrateBilling(); }
  if (phase === "users" || phase === "delta") await migrateUsers();
  if (phase === "projects" || phase === "delta") { await migrateProjects(); await migrateInvitations(); await migrateCompatibilityRecords(); }
  if (phase === "assets" || phase === "delta") await migrateAssets();
  if (phase === "billing" || phase === "delta") await migrateBilling();
  if (phase === "verify" || phase === "delta") await verify();
} finally { await db.end(); }
