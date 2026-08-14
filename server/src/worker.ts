import { createHash, createHmac, randomUUID } from "node:crypto";
import { env } from "./config.js";
import { pool, closeDatabase } from "./database/pool.js";
import { createAccessUrl, deleteObject } from "./storage/r2.js";
import { supabaseAdmin } from "./supabase.js";
import { reconcileStorageUsage } from "./storage/entitlements.js";
import { reconcileWorkspaceStorage } from "./storage/reconciliation.js";
import { processAsset } from "./storage/processAsset.js";
import { stripe } from "./billing/stripe.js";
import { externalJson } from "./integrations/http.js";
import { z } from "zod";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { processAssetIntelligence } from "./storage/assetIntelligence.js";
import { buildBoardPackage } from "./packages/boardPackage.js";
import { decryptToken } from "./integrations/tokenVault.js";
import { assertPublicWebhookUrl } from "./integrations/platform.js";
import { externalFetch } from "./integrations/http.js";
import { syncGoogleCalendarBinding } from "./api/googleCalendar.js";

type Job = { id: string; type: string; payload: Record<string, unknown>; attempts: number; max_attempts: number };
let stopping = false;
const workerId = `worker-${randomUUID()}`;
let currentJobId: string | null = null;

export async function heartbeat() {
  await pool.query(
    `insert into worker_heartbeats(worker_id,queues,heartbeat_at,current_job_id,metadata)
     values($1,$2,now(),$3,$4::jsonb)
     on conflict(worker_id) do update set heartbeat_at=now(),current_job_id=excluded.current_job_id,queues=excluded.queues,metadata=excluded.metadata`,
    [workerId, ["asset", "storage", "upload", "email", "account", "office", "snapshot", "recycle", "webhook", "package", "billing"], currentJobId, JSON.stringify({ pid: process.pid, version: env.APP_VERSION })],
  );
  if (currentJobId) await pool.query(`update jobs set lock_expires_at=now()+interval '5 minutes',updated_at=now() where id=$1 and locked_by=$2 and status='running'`, [currentJobId, workerId]);
}

export async function scheduleRecurring(type: string, delay: string) {
  await pool.query(
    `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values($1,split_part($1,'.',1),'{}','queued',now()+$2::interval,$3)
     on conflict(idempotency_key) where idempotency_key is not null do update set
       status=case when jobs.status in ('completed','failed','dead_letter','cancelled') then 'queued' else jobs.status end,
       run_after=case when jobs.status in ('completed','failed','dead_letter','cancelled') then excluded.run_after else jobs.run_after end,
       attempts=case when jobs.status in ('completed','failed','dead_letter','cancelled') then 0 else jobs.attempts end,
       last_error=case when jobs.status in ('completed','failed','dead_letter','cancelled') then null else jobs.last_error end,updated_at=now()`,
    [type, delay, `recurring:${type}`],
  );
}

async function ensureRecurring(type: string) {
  await pool.query(
    `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values($1,split_part($1,'.',1),'{}','queued',now(),$2)
     on conflict(idempotency_key) where idempotency_key is not null do nothing`,
    [type, `recurring:${type}`],
  );
}

export async function claimJob(): Promise<Job | null> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      `update jobs set status=case when cancel_requested_at is not null then 'cancelled' when attempts>=max_attempts then 'dead_letter' else 'retry' end,
        dead_lettered_at=case when attempts>=max_attempts then now() else dead_lettered_at end,
        run_after=case when attempts>=max_attempts then run_after else now()+interval '5 seconds' end,
        error_code='WORKER_LOCK_EXPIRED',last_error='The worker lease expired before acknowledgement.',locked_at=null,locked_by=null,lock_expires_at=null,updated_at=now()
       where status='running' and lock_expires_at<now()`,
    );
    const result = await client.query<Job>(
      `select id,type,payload,attempts,max_attempts from jobs where status in ('queued','retry') and run_after<=now()
       order by priority desc,created_at for update skip locked limit 1`,
    );
    if (!result.rows[0]) { await client.query("commit"); return null; }
    const claimed = await client.query<Job>(
      `update jobs set status='running',locked_at=now(),lock_expires_at=now()+interval '5 minutes',locked_by=$2,
        started_at=now(),attempts=attempts+1,error_code=null,failure_reason=null,updated_at=now() where id=$1 returning id,type,payload,attempts,max_attempts`,
      [result.rows[0].id, workerId],
    );
    await client.query("commit");
    return claimed.rows[0] || null;
  } catch (error) { await client.query("rollback"); throw error; }
  finally { client.release(); }
}

export async function handleJob(job: Job) {
  if (job.type === "google_calendar.sync_all") {
    const bindings = await pool.query<{ id: string }>(`select id from google_calendar_bindings where enabled=true and (last_synced_at is null or last_synced_at<now()-interval '15 minutes') order by last_synced_at nulls first limit 25`);
    const failures: Array<{ bindingId: string; code: string }> = [];
    for (const binding of bindings.rows) {
      try { await syncGoogleCalendarBinding(binding.id); }
      catch (error) { failures.push({ bindingId: binding.id, code: error && typeof error === "object" && "code" in error ? String(error.code) : "GOOGLE_CALENDAR_SYNC_FAILED" }); }
    }
    if (failures.length) await pool.query(`insert into system_metrics(metric_name,value,dimensions) values('google_calendar.sync_failures',$1,$2::jsonb)`, [failures.length, JSON.stringify({ attempted: bindings.rowCount, failures })]);
    return;
  }
  if (job.type === "package.build") {
    const packageId = z.string().uuid().parse(String(job.payload.packageId || ""));
    const wrappedPackageKey = typeof job.payload.wrappedPackageKey === "string" ? Buffer.from(job.payload.wrappedPackageKey, "base64") : null;
    const packageKey = wrappedPackageKey && env.INTEGRATION_TOKEN_ENCRYPTION_KEY
      ? decryptToken(wrappedPackageKey, env.INTEGRATION_TOKEN_ENCRYPTION_KEY) || undefined
      : undefined;
    if (wrappedPackageKey && !packageKey) throw new Error("The package encryption key could not be unwrapped.");
    await buildBoardPackage(packageId, packageKey, typeof job.payload.encryptionSalt === "string" ? job.payload.encryptionSalt : undefined);
    // Only a server-wrapped key is queued. Remove the envelope after the worker
    // has acknowledged successful package generation.
    await pool.query(`update jobs set payload=payload-'wrappedPackageKey'-'encryptionSalt',updated_at=now() where id=$1`, [job.id]);
    return;
  }
  if (job.type === "webhook.deliver") {
    const deliveryId = z.string().uuid().parse(String(job.payload.deliveryId || ""));
    const record = await pool.query<any>(`select d.id,d.event_id,d.event_type,d.payload,e.id endpoint_id,e.url,e.secret_ciphertext,e.enabled,e.revoked_at from webhook_deliveries d join webhook_endpoints e on e.id=d.endpoint_id where d.id=$1`, [deliveryId]);
    const delivery = record.rows[0];
    if (!delivery || !delivery.enabled || delivery.revoked_at) { await pool.query(`update webhook_deliveries set status='cancelled',error_code='ENDPOINT_REVOKED' where id=$1`, [deliveryId]); return; }
    const url = await assertPublicWebhookUrl(delivery.url);
    const vaultSecret = env.INTEGRATION_TOKEN_ENCRYPTION_KEY;
    if (!vaultSecret) throw new Error("Webhook signing secret vault is not configured.");
    const secret = decryptToken(delivery.secret_ciphertext, vaultSecret);
    if (!secret) throw new Error("Webhook signing secret is unavailable.");
    const body = JSON.stringify({ id: delivery.event_id, type: delivery.event_type, createdAt: new Date().toISOString(), data: delivery.payload || {} });
    const timestamp = Math.floor(Date.now() / 1000); const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex"); const started = Date.now();
    await pool.query(`update webhook_deliveries set status='sending',attempt=$2,error_code=null,next_attempt_at=null where id=$1`, [deliveryId, Math.max(1, job.attempts)]);
    try {
      const response = await externalFetch(`webhook:${delivery.endpoint_id}`, url, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "NexBoard-Webhooks/1.0", "X-NexBoard-Event": delivery.event_type, "X-NexBoard-Delivery": delivery.event_id, "X-NexBoard-Signature": `t=${timestamp},v1=${signature}` }, body }, { timeoutMs: 15_000, maxRetries: 0, idempotencyKey: delivery.event_id, maxResponseBytes: 8 * 1024 });
      const excerpt = (await response.text()).slice(0, 2_000); await pool.query(`update webhook_deliveries set status='delivered',response_status=$2,response_excerpt=$3,duration_ms=$4,delivered_at=now() where id=$1`, [deliveryId, response.status, excerpt, Date.now() - started]);
    } catch (error) {
      await pool.query(`update webhook_deliveries set status='failed',duration_ms=$2,error_code=$3,next_attempt_at=now()+(least(3600,power(2,$4)::int*15)::text||' seconds')::interval where id=$1`, [deliveryId, Date.now() - started, error && typeof error === "object" && "code" in error ? String(error.code) : "WEBHOOK_DELIVERY_FAILED", Math.max(1, job.attempts)]); throw error;
    }
    return;
  }
  if (job.type === "asset.process") {
    await processAsset(String(job.payload.assetId || ""));
    return;
  }
  if (job.type === "asset.intelligence") {
    const assetId = z.string().uuid().parse(String(job.payload.assetId || ""));
    const extractionType = z.enum(["ocr", "pdf_text", "office_text", "sheet_index", "transcript", "metadata", "waveform", "thumbnail", "smart_tags"]).parse(job.payload.extractionType);
    await processAssetIntelligence(assetId, extractionType);
    return;
  }
  if (job.type === "asset.delete") {
    const result = await pool.query<{ object_key: string }>(
      `select object_key from assets a where id=$1 and deleted_at is not null and (purge_after<=now() or $2::boolean)
       and not exists(select 1 from asset_references ar where ar.asset_id=a.id)
       and not exists(select 1 from profiles p where p.avatar_asset_id=a.id)
       and not exists(select 1 from workspaces w where w.logo_asset_id=a.id)
       and not exists(select 1 from projects p where p.thumbnail_asset_id=a.id)
       and not exists(select 1 from project_snapshots s where s.snapshot_asset_id=a.id)
       and not exists(select 1 from assets child where child.thumbnail_asset_id=a.id and child.deleted_at is null)`, [job.payload.assetId, Boolean(job.payload.permanent)],
    );
    if (result.rows[0]) {
      await deleteObject(result.rows[0].object_key);
      await pool.query(`delete from assets where id=$1 and deleted_at is not null and (purge_after<=now() or $2::boolean)`, [job.payload.assetId, Boolean(job.payload.permanent)]);
    }
    return;
  }
  if (job.type === "project.purge") {
    const projectId = String(job.payload.projectId || "");
    const client = await pool.connect();
    let candidateAssets: string[] = [];
    try {
      await client.query("begin");
      const project = await client.query(`select id from projects where id=$1 and deleted_at is not null and (purge_after<=now() or $2::boolean) for update`, [projectId, Boolean(job.payload.permanent)]);
      if (!project.rowCount) { await client.query("commit"); return; }
      candidateAssets = (await client.query<{ id: string }>(`select id from assets where project_id=$1 and deleted_at is null`, [projectId])).rows.map((asset) => asset.id);
      await client.query(`delete from projects where id=$1`, [projectId]);
      if (candidateAssets.length) {
        const orphaned = await client.query<{ id: string }>(
          `update assets a set deleted_at=coalesce(deleted_at,now()),purge_after=now(),updated_at=now()
           where a.id=any($1::uuid[]) and not exists(select 1 from asset_references r where r.asset_id=a.id)
           and not exists(select 1 from profiles p where p.avatar_asset_id=a.id)
           and not exists(select 1 from workspaces w where w.logo_asset_id=a.id)
           and not exists(select 1 from projects p where p.thumbnail_asset_id=a.id) returning id`, [candidateAssets],
        );
        candidateAssets = orphaned.rows.map((asset) => asset.id);
      }
      for (const assetId of candidateAssets) await client.query(
        `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('asset.delete','asset',$1::jsonb,'queued',now(),$2)
         on conflict(idempotency_key) where idempotency_key is not null do update set status='queued',run_after=now(),payload=excluded.payload,cancel_requested_at=null,updated_at=now()`,
        [JSON.stringify({ assetId, permanent: true }), `asset-delete:${assetId}`],
      );
      await client.query("commit");
    } catch (error) { await client.query("rollback"); throw error; }
    finally { client.release(); }
    return;
  }
  if (job.type === "office.preview") {
    // ONLYOFFICE creates its own lightweight canvases while editing. A
    // dedicated converter can replace this marker without changing the job
    // contract; until then the frontend uses its deterministic file preview.
    await pool.query(`update office_files set metadata=metadata||$2::jsonb,updated_at=now() where asset_id=$1`, [job.payload.assetId, JSON.stringify({ previewStatus: env.OFFICE_URL ? "editor_preview" : "unavailable" })]);
    return;
  }
  if (job.type === "public_upload.delete") {
    const upload = await pool.query<{ object_key: string }>(`select object_key from public_upload_sessions where id=$1 and state='completed' and consumed_at<now()-interval '30 days'`, [job.payload.uploadId]);
    if (upload.rows[0]) {
      await deleteObject(upload.rows[0].object_key);
      await pool.query(`update public_upload_sessions set state='deleted',updated_at=now() where id=$1`, [job.payload.uploadId]);
    }
    return;
  }
  if (job.type === "upload.cleanup") {
    const expired = await pool.query<{ object_key: string }>(`update upload_sessions set state='expired',updated_at=now() where state='pending' and expires_at<now() returning object_key`);
    for (const upload of expired.rows) await deleteObject(upload.object_key).catch(() => {});
    const publicExpired = await pool.query<{ object_key: string }>(`update public_upload_sessions set state='expired',updated_at=now() where state='pending' and expires_at<now() returning object_key`);
    for (const upload of publicExpired.rows) await deleteObject(upload.object_key).catch(() => {});
    await scheduleRecurring("upload.cleanup", "15 minutes");
    return;
  }
  if (job.type === "recycle.cleanup") {
    await pool.query(
      `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key)
       select 'project.purge','storage',jsonb_build_object('projectId',id),'queued',now(),'project-purge:'||id::text from projects
       where deleted_at is not null and purge_after<=now()
       on conflict(idempotency_key) where idempotency_key is not null do update set status=case when jobs.status='completed' then 'queued' else jobs.status end,run_after=now(),updated_at=now()`,
    );
    await pool.query(
      `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key)
       select 'asset.delete','asset',jsonb_build_object('assetId',id),'queued',now(),'asset-delete:'||id::text from assets
       where deleted_at is not null and purge_after<=now()
       on conflict(idempotency_key) where idempotency_key is not null do update set status=case when jobs.status='completed' then 'queued' else jobs.status end,run_after=now(),updated_at=now()`,
    );
    await pool.query(`delete from canvas_objects where deleted_at is not null and purge_after<=now()`);
    await pool.query(`delete from project_branches where deleted_at is not null and purge_after<=now()`);
    await scheduleRecurring("recycle.cleanup", "1 hour");
    return;
  }
  if (job.type === "storage.reconcile") {
    const workspaceId = String(job.payload.workspaceId || "");
    const workspaces = workspaceId
      ? [{ id: workspaceId }]
      : (await pool.query<{ id: string }>(`select id from workspaces where deleted_at is null order by id`)).rows;
    for (const workspace of workspaces) await reconcileWorkspaceStorage(workspace.id);
    await pool.query(`update live_sessions set disconnected_at=coalesce(disconnected_at,now()) where disconnected_at is null and heartbeat_at<now()-interval '75 seconds'`);
    await pool.query(`delete from system_metrics where recorded_at<now()-interval '90 days'`);
    if (!workspaceId) await scheduleRecurring("storage.reconcile", "6 hours");
    return;
  }
  if (job.type === "billing.reconcile") {
    // Past-due access remains active only for the plan's explicit grace period.
    // Stripe recovery webhooks can move an `unpaid` row back to `active` later.
    await pool.query(
      `with expired as (
         update subscriptions s set status='unpaid',updated_at=now()
         where s.status='past_due'
           and coalesce(s.period_end,s.updated_at)
             + (greatest(0,coalesce((s.entitlements->>'grace_period_days')::int,0))::text||' days')::interval <= now()
         returning s.workspace_id
       )
       update workspaces w set plan_id='free',updated_at=now()
       where w.id in (select workspace_id from expired)
         and not exists(select 1 from subscriptions active where active.workspace_id=w.id and active.status in ('active','trialing'))`,
    );
    await scheduleRecurring("billing.reconcile", "1 hour");
    return;
  }
  if (job.type === "account.delete") {
    const userId = String(job.payload.userId || "");
    const request = await pool.query<{ id: string; status: string; decisions: { workspaces?: Array<{ id: string; action: string; newOwnerId?: string }>; projects?: Array<{ id: string; action: string; newOwnerId?: string }> }; scheduled_for: string }>(
      `select id,status,decisions,scheduled_for from account_deletion_requests where user_id=$1 for update`, [userId],
    );
    const deletion = request.rows[0];
    if (!deletion || deletion.status === "cancelled" || deletion.status === "completed") return;
    if (new Date(deletion.scheduled_for).getTime() > Date.now()) throw new Error("Account deletion was claimed before its grace period ended.");
    await pool.query(`update account_deletion_requests set status='processing',current_step='subscriptions',processing_started_at=coalesce(processing_started_at,now()),attempts=attempts+1,last_error=null,updated_at=now() where user_id=$1`, [userId]);
    const workspaceDecisions = deletion.decisions.workspaces || [];
    const deletedWorkspaceIds = workspaceDecisions.filter((decision) => decision.action === "delete").map((decision) => decision.id);
    if (deletedWorkspaceIds.length) {
      const subscriptions = await pool.query<{ id: string; stripe_subscription_id: string | null; status: string }>(
        `select id,stripe_subscription_id,status from subscriptions where workspace_id=any($1::uuid[]) and status in ('active','trialing','past_due')`, [deletedWorkspaceIds],
      );
      for (const subscription of subscriptions.rows) {
        if (subscription.stripe_subscription_id) {
          try {
            const remote = await stripe().subscriptions.retrieve(subscription.stripe_subscription_id);
            if (remote.status !== "canceled") await stripe().subscriptions.cancel(subscription.stripe_subscription_id, {}, { idempotencyKey: `account-delete:${userId}:${subscription.id}` });
          } catch (error) {
            if (!(error && typeof error === "object" && "code" in error && error.code === "resource_missing")) throw error;
          }
        }
        await pool.query(`update subscriptions set status='canceled',cancel_at_period_end=false,updated_at=now() where id=$1`, [subscription.id]);
      }
    }
    await pool.query(`update account_deletion_requests set current_step='ownership',updated_at=now() where user_id=$1`, [userId]);
    const ownershipClient = await pool.connect();
    try {
      await ownershipClient.query("begin");
      for (const decision of workspaceDecisions) {
        if (decision.action === "transfer" && decision.newOwnerId) {
          await ownershipClient.query(`update workspaces set owner_id=$2,updated_at=now() where id=$1 and owner_id=$3 and deleted_at is null`, [decision.id, decision.newOwnerId, userId]);
          await ownershipClient.query(`update projects set owner_id=$2,updated_at=now() where workspace_id=$1 and owner_id=$3 and deleted_at is null`, [decision.id, decision.newOwnerId, userId]);
        } else if (decision.action === "delete") {
          await ownershipClient.query(`update workspaces set deleted_at=coalesce(deleted_at,now()),purge_after=coalesce(purge_after,now()+interval '30 days'),updated_at=now() where id=$1 and owner_id=$2`, [decision.id, userId]);
          await ownershipClient.query(`update projects set deleted_at=coalesce(deleted_at,now()),deleted_by=coalesce(deleted_by,$2),purge_after=coalesce(purge_after,now()+interval '30 days'),updated_at=now() where workspace_id=$1 and deleted_at is null`, [decision.id, userId]);
        }
      }
      for (const decision of deletion.decisions.projects || []) {
        if (decision.action === "transfer" && decision.newOwnerId) await ownershipClient.query(`update projects set owner_id=$2,updated_at=now() where id=$1 and owner_id=$3 and deleted_at is null`, [decision.id, decision.newOwnerId, userId]);
        else if (decision.action === "delete") await ownershipClient.query(`update projects set deleted_at=coalesce(deleted_at,now()),deleted_by=coalesce(deleted_by,$2),purge_after=coalesce(purge_after,now()+interval '30 days'),updated_at=now() where id=$1 and owner_id=$2`, [decision.id, userId]);
      }
      const unresolved = await ownershipClient.query<{ count: number }>(`select count(*)::int count from workspaces where owner_id=$1 and deleted_at is null union all select count(*)::int from projects where owner_id=$1 and deleted_at is null`, [userId]);
      if (unresolved.rows.some((row) => Number(row.count) > 0)) throw new Error("Owned work remains after applying deletion decisions.");
      await ownershipClient.query(`update invitations set status='revoked',updated_at=now() where invited_by=$1 and status='pending'`, [userId]);
      await ownershipClient.query("commit");
    } catch (error) {
      await ownershipClient.query("rollback");
      throw error;
    } finally { ownershipClient.release(); }
    await pool.query(`update account_deletion_requests set current_step='authentication',updated_at=now() where user_id=$1`, [userId]);
    const authDeletion = await supabaseAdmin.auth.admin.deleteUser(userId, true);
    if (authDeletion.error) throw new Error(`Supabase authentication deletion failed: ${authDeletion.error.message}`);
    const finalClient = await pool.connect();
    try {
      await finalClient.query("begin");
      await finalClient.query(`update profiles set status='deleted',email='deleted+'||id||'@invalid.nexboard',full_name='Deleted user',avatar_asset_id=null,updated_at=now() where id=$1 and status='deletion_pending'`, [userId]);
      await finalClient.query(`update account_deletion_requests set status='completed',current_step='completed',completed_at=now(),last_error=null,updated_at=now() where user_id=$1`, [userId]);
      await finalClient.query("commit");
    } catch (error) { await finalClient.query("rollback"); throw error; }
    finally { finalClient.release(); }
    return;
  }
  if (job.type.startsWith("email.")) {
    if (!env.EMAIL_API_KEY) throw new Error("Email provider is not configured");
    const to = z.string().email().parse(String(job.payload.to || ""));
    const template = job.type === "email.invitation" ? "invitation" : job.type === "email.contact" ? "contact" : job.type === "email.career" ? "career" : String(job.payload.template || "admin_alert");
    const variables = (job.payload.variables || job.payload) as Record<string, string>;
    const resumeUrl = template === "career" && variables.resumeObjectKey ? await createAccessUrl(variables.resumeObjectKey, "attachment", 7 * 24 * 60 * 60) : "Not uploaded";
    const templates: Record<string, { subject: string; text: string }> = {
      invitation: { subject: `${variables.inviterName || variables.inviterEmail || "A teammate"} invited you to ${variables.projectName || "NexBoard"}`, text: `${variables.inviterName || variables.inviterEmail || "A teammate"} invited you to “${variables.projectName || "a NexBoard project"}” as ${variables.role || "collaborator"}.\n\n${variables.message ? `${variables.message}\n\n` : ""}This invitation expires ${variables.expiresAt ? new Date(variables.expiresAt).toUTCString() : "in seven days"}.\n\nOpen the secure invitation: ${variables.inviteUrl || ""}` },
      contact: { subject: `[NexBoard Contact] ${String(variables.subject || "Website message").replace(/[\r\n]+/g, " ").slice(0, 180)}`, text: `Name: ${variables.name || ""}\nEmail: ${variables.email || ""}\nSubject: ${variables.subject || ""}\nSubmitted: ${variables.submittedAt || new Date().toISOString()}\nRequest ID: ${variables.requestId || "unavailable"}\n\n${variables.message || ""}` },
      career: { subject: `NexBoard application: ${variables.name || "Applicant"}`, text: `Name: ${variables.name || ""}\nEmail: ${variables.email || ""}\nPhone: ${variables.phone || ""}\nLinkedIn: ${variables.linkedin || "Not provided"}\nPortfolio: ${variables.portfolio || "Not provided"}\n\nWhy they want to join:\n${variables.why || ""}\n\nResume (expires in 7 days): ${resumeUrl}` },
      comment_mention: { subject: "You were mentioned in NexBoard", text: `Open the project to view the mention: ${variables.projectUrl || env.APP_URL}` },
      subscription_notice: { subject: "Your NexBoard subscription", text: variables.message || "Your subscription was updated." },
      payment_failure: { subject: "Payment action needed", text: "Please open NexBoard billing to update your payment method." },
      account_deletion: { subject: "NexBoard account deletion", text: "Your deletion request is being processed." },
      admin_alert: { subject: variables.subject || "NexBoard notification", text: variables.body || "A NexBoard system event requires attention." },
    };
    const content = templates[template] || templates.admin_alert!;
    const idempotencyKey = String(job.payload.idempotencyKey || job.id);
    const recipientHash = createHash("sha256").update(to.toLowerCase()).digest("hex");
    try {
      if (job.type === "email.invitation" && job.payload.invitationId) await pool.query(`update invitations set email_delivery_status='sending',email_last_attempt_at=now(),updated_at=now() where id=$1 and status='pending'`, [job.payload.invitationId]);
      if (job.type === "email.contact" && job.payload.contactRequestId) await pool.query(`update public_contact_requests set delivery_status='sending',last_attempt_at=now(),updated_at=now() where id=$1`, [job.payload.contactRequestId]);
      const result = await externalJson<{ id?: string }>("resend", "https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.EMAIL_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject: content.subject, text: content.text, ...(job.payload.replyTo ? { reply_to: String(job.payload.replyTo) } : {}) }) }, { timeoutMs: 20_000, maxRetries: 2, idempotencyKey, maxResponseBytes: 256 * 1024 });
      await pool.query(`insert into email_deliveries(provider,template,recipient_hash,provider_message_id,status,error_code,request_id) values($1,$2,$3,$4,'sent',null,$5)`, [env.EMAIL_PROVIDER, template, recipientHash, result.id || null, job.payload.requestId || null]);
      if (job.type === "email.invitation" && job.payload.invitationId) await pool.query(`update invitations set email_delivery_status='sent',provider_message_id=$2,email_last_error_code=null,email_sent_at=now(),email_last_attempt_at=now(),updated_at=now() where id=$1 and status='pending'`, [job.payload.invitationId, result.id || null]);
      if (job.type === "email.contact" && job.payload.contactRequestId) await pool.query(`update public_contact_requests set delivery_status='sent',provider_message_id=$2,last_error_code=null,sent_at=now(),last_attempt_at=now(),updated_at=now() where id=$1`, [job.payload.contactRequestId, result.id || null]);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "EMAIL_PROVIDER_FAILED";
      await pool.query(`insert into email_deliveries(provider,template,recipient_hash,status,error_code,request_id) values($1,$2,$3,'failed',$4,$5)`, [env.EMAIL_PROVIDER, template, recipientHash, code, job.payload.requestId || null]);
      throw error;
    }
    return;
  }
  if (job.type === "snapshot.compact") {
    await pool.query(
      `insert into project_snapshots(project_id,revision,compressed_snapshot,created_by,reason,name)
       select p.id,p.revision,coalesce(jsonb_agg(jsonb_build_object('id',o.id,'type',o.type,'x',o.x,'y',o.y,'w',o.width,'h',o.height,
         'rotation',o.rotation,'zIndex',o.z_index,'parentId',o.parent_id,'locked',o.locked,'hidden',o.hidden)||o.data)
         filter(where o.id is not null),'[]'::jsonb),p.owner_id,'periodic','Automatic checkpoint'
       from projects p left join canvas_objects o on o.project_id=p.id and o.deleted_at is null and o.private_to_user_id is null where p.id=$1 and p.deleted_at is null
       group by p.id on conflict(project_id,revision,reason) do nothing`,
      [job.payload.projectId],
    );
    const retention = await pool.query<{ retention_days: number }>(
      `select coalesce((coalesce(s.entitlements,pe.entitlements)->>'version_retention_days')::int,30) retention_days
       from projects p join workspaces w on w.id=p.workspace_id
       left join subscriptions s on s.workspace_id=w.id and s.status in ('active','trialing','past_due')
       left join plan_entitlements pe on pe.plan_id=w.plan_id where p.id=$1 order by s.updated_at desc nulls last limit 1`, [job.payload.projectId],
    );
    const retentionDays = Number(retention.rows[0]?.retention_days ?? 30);
    if (retentionDays > 0) {
      await pool.query(
        `delete from project_snapshots s where s.project_id=$1 and s.created_at<now()-($2::text||' days')::interval and s.retention_exempt=false
         and not exists(select 1 from project_branches b where b.source_snapshot_id=s.id and b.status='active' and b.deleted_at is null)`,
        [job.payload.projectId, retentionDays],
      );
      await pool.query(`delete from project_operations where project_id=$1 and result_revision<$2 and created_at<now()-($3::text||' days')::interval`, [job.payload.projectId, job.payload.beforeRevision, retentionDays]);
    }
    return;
  }
  throw new Error(`Unknown job type: ${job.type}`);
}

async function executeClaimedJob(job: Job) {
  currentJobId = job.id;
  await heartbeat();
  try {
    await handleJob(job);
    await pool.query(`update jobs set status=case when cancel_requested_at is null then 'completed' else 'cancelled' end,completed_at=now(),processing_duration_ms=greatest(0,extract(epoch from (now()-started_at))*1000)::bigint,
      locked_at=null,locked_by=null,lock_expires_at=null,updated_at=now() where id=$1 and status='running'`, [job.id]);
    const recurringDelay: Record<string, string> = { "upload.cleanup": "15 minutes", "storage.reconcile": "6 hours", "recycle.cleanup": "1 hour", "billing.reconcile": "1 hour", "google_calendar.sync_all": "15 minutes" };
    const nextDelay = recurringDelay[job.type];
    if (nextDelay) await scheduleRecurring(job.type, nextDelay);
    return { id: job.id, type: job.type, status: "completed" };
  } catch (error) {
    const failed = job.attempts >= job.max_attempts;
    if (failed && job.type === "asset.process") {
      await pool.query(`update assets set status='failed',metadata=metadata||$2::jsonb,updated_at=now() where id=$1`, [job.payload.assetId, JSON.stringify({ processingError: error instanceof Error ? error.message : String(error) })]);
      await pool.query(`update office_files set status='failed',import_warnings=import_warnings||$2::jsonb,updated_at=now() where asset_id=$1`, [job.payload.assetId, JSON.stringify(["File inspection failed. The original remains available for download and processing can be retried."])]).catch(() => {});
    }
    const message = error instanceof Error ? error.message : String(error);
    const errorCode = error && typeof error === "object" && "code" in error ? String(error.code) : "JOB_EXECUTION_FAILED";
    await pool.query(
      `update jobs set status=$2,last_error=$3,error_code=$4,failure_reason=$5::jsonb,
        run_after=now()+(interval '1 second'*(least(3600,power(2,attempts))+floor(random()*greatest(1,least(30,power(2,attempts))/4)))),
        dead_lettered_at=case when $2='dead_letter' then now() else null end,
        processing_duration_ms=greatest(0,extract(epoch from (now()-started_at))*1000)::bigint,
        locked_at=null,locked_by=null,lock_expires_at=null,updated_at=now() where id=$1`,
      [job.id, failed ? "dead_letter" : "retry", message.slice(0, 4_000), errorCode, JSON.stringify({ message: message.slice(0, 4_000), dependency: /stripe|supabase|email|r2|google|office/i.test(message) })],
    );
    if (job.type === "account.delete") await pool.query(`update account_deletion_requests set status='failed',last_error=$2,current_step='failed',updated_at=now() where user_id=$1 and status='processing'`, [job.payload.userId, message.slice(0, 4_000)]).catch(() => {});
    if (job.type === "email.invitation" && job.payload.invitationId) await pool.query(`update invitations set email_delivery_status=$2,retry_count=retry_count+1,email_last_error_code=$3,email_last_attempt_at=now(),updated_at=now() where id=$1 and status='pending'`, [job.payload.invitationId, failed ? "failed" : "retrying", errorCode.slice(0, 160)]).catch(() => {});
    if (job.type === "email.contact" && job.payload.contactRequestId) await pool.query(`update public_contact_requests set delivery_status=$2,last_error_code=$3,last_attempt_at=now(),updated_at=now() where id=$1`, [job.payload.contactRequestId, failed ? "failed" : "retrying", errorCode.slice(0, 160)]).catch(() => {});
    console.error(JSON.stringify({ level: "error", event: "job_failed", requestId: job.payload.requestId || null, jobId: job.id, type: job.type, errorCode, message }));
    return { id: job.id, type: job.type, status: failed ? "dead_letter" : "retry", errorCode };
  } finally {
    currentJobId = null;
    await heartbeat().catch(() => {});
  }
}

export async function drainJobs(options: { maxJobs?: number; maxDurationMs?: number } = {}) {
  const maxJobs = Math.max(1, Math.min(100, options.maxJobs || 20));
  const deadline = Date.now() + Math.max(1_000, Math.min(55_000, options.maxDurationMs || 50_000));
  const results: Array<Record<string, unknown>> = [];
  await heartbeat();
  await ensureRecurring("upload.cleanup");
  await ensureRecurring("storage.reconcile");
  await ensureRecurring("recycle.cleanup");
  await ensureRecurring("billing.reconcile");
  await ensureRecurring("google_calendar.sync_all");
  while (results.length < maxJobs && Date.now() < deadline) {
    const job = await claimJob();
    if (!job) break;
    results.push(await executeClaimedJob(job));
  }
  return { workerId, processed: results.length, results, stoppedForDeadline: Date.now() >= deadline };
}

async function run() {
  console.log(JSON.stringify({ level: "info", event: "worker_started", workerId }));
  await heartbeat();
  const heartbeatTimer = setInterval(() => void heartbeat().catch((error) => console.error(JSON.stringify({ level: "error", event: "worker_heartbeat_failed", workerId, message: error instanceof Error ? error.message : String(error) }))), 10_000);
  await scheduleRecurring("upload.cleanup", "0 seconds");
  await scheduleRecurring("storage.reconcile", "0 seconds");
  await scheduleRecurring("recycle.cleanup", "0 seconds");
  await scheduleRecurring("billing.reconcile", "0 seconds");
  await scheduleRecurring("google_calendar.sync_all", "0 seconds");
  while (!stopping) {
    const job = await claimJob();
    if (!job) { await new Promise((resolve) => setTimeout(resolve, 1000)); continue; }
    await executeClaimedJob(job);
  }
  clearInterval(heartbeatTimer);
  await pool.query(`delete from worker_heartbeats where worker_id=$1`, [workerId]).catch(() => {});
}

const launchedDirectly = Boolean(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url);
if (launchedDirectly) {
  process.once("SIGTERM", () => { stopping = true; });
  process.once("SIGINT", () => { stopping = true; });
  await run();
  await closeDatabase();
}
