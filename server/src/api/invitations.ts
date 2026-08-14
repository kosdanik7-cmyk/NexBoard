import { randomBytes, createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { query, transaction } from "../database/pool.js";
import { requireProjectRole, roleAllows } from "../middleware/permissions.js";
import { env } from "../config.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";
import { workspaceEntitlements } from "../storage/entitlements.js";
import { createAccessUrl } from "../storage/r2.js";
import { ensureBusinessInviteCapacity, ensureEditingSeat, releaseSeatWhenUnused } from "../billing/seats.js";

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const roleSchema = z.enum(["admin", "editor", "commenter", "viewer"]);
const emailDeliveryAvailable = () => Boolean(env.EMAIL_API_KEY && env.EMAIL_FROM);

function invitationJobPayload(input: { invitationId: string; email: string; token: string; projectName: string; inviterName: string; inviterEmail: string; role: string; expiresAt: string; message?: string; requestId: string }) {
  return { invitationId: input.invitationId, requestId: input.requestId, to: input.email.toLowerCase(), inviteUrl: `${env.APP_URL.replace(/\/$/, "")}/invite/${encodeURIComponent(input.token)}`, projectName: input.projectName, inviterName: input.inviterName, inviterEmail: input.inviterEmail, role: input.role, expiresAt: input.expiresAt, message: input.message || "" };
}

async function acceptInvitation(invitationId: string, userId: string, email: string) {
  return transaction(async (client) => {
    const result = await client.query<{ id: string; project_id: string; workspace_id: string; role: string; email: string }>(
      `select * from invitations where id=$1 and status='pending' and expires_at>now() for update`, [invitationId],
    );
    const invite = result.rows[0];
    if (!invite || invite.email.toLowerCase() !== email.toLowerCase()) throw new ApiError(404, "INVITATION_NOT_FOUND", "This invitation is unavailable or expired.");
    if (["admin", "editor"].includes(invite.role)) await ensureEditingSeat(client, invite.workspace_id, userId);
    await client.query(`insert into project_members(project_id,user_id,role,status) values($1,$2,$3,'active') on conflict(project_id,user_id) do update set role=excluded.role,status='active',updated_at=now()`, [invite.project_id, userId, invite.role]);
    await client.query(`update invitations set status='accepted',accepted_by=$2,accepted_at=now(),updated_at=now() where id=$1`, [invite.id, userId]);
    return { accepted: true, projectId: invite.project_id };
  });
}

export async function invitationRoutes(app: FastifyInstance) {
  app.get("/v1/public/invitations/:token", { config: { rateLimit: { max: 30, timeWindow: "10 minutes" } } }, async (request) => {
    const token = z.string().min(24).max(300).parse((request.params as Record<string, string>).token);
    const result = await query<{ email: string; role: string; expires_at: string; project_name: string; inviter_name: string }>(
      `select i.email,i.role,i.expires_at,p.name project_name,inviter.full_name inviter_name
       from invitations i join projects p on p.id=i.project_id and p.deleted_at is null join profiles inviter on inviter.id=i.invited_by
       where i.token_hash=$1 and i.status='pending' and i.expires_at>now()`, [tokenHash(token)],
    );
    const invitation = result.rows[0];
    if (!invitation) throw new ApiError(404, "INVITATION_NOT_FOUND", "This invitation is unavailable or expired.");
    const [local = "", domain = ""] = invitation.email.split("@");
    const maskedEmail = `${local.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(8, local.length - 1)))}@${domain}`;
    return { invitation: { projectName: invitation.project_name, inviterName: invitation.inviter_name, role: invitation.role, invitedEmail: maskedEmail, expiresAt: invitation.expires_at } };
  });

  app.register(async (authenticatedApp) => {
    authenticatedApp.addHook("preHandler", authenticate);

    authenticatedApp.get("/v1/invitations", async (request) => {
      const projectId = z.string().uuid().optional().parse((request.query as Record<string, string>).projectId);
      const result = await query(
        `select i.id,i.workspace_id,i.project_id,i.email invited_email,i.role,i.status,i.expires_at,i.created_at created_date,
          p.name project_name,owner.email owner_email,owner.full_name owner_name
         from invitations i join projects p on p.id=i.project_id join profiles owner on owner.id=i.invited_by
         where i.status='pending' and i.expires_at>now() and (lower(i.email)=lower($1) or has_project_role(i.project_id,'admin',$2))
         and ($3::uuid is null or i.project_id=$3) order by i.created_at desc`, [request.auth.email, request.auth.userId, projectId || null],
      );
      return { invitations: result.rows };
    });

    authenticatedApp.post("/v1/invitations/accept", async (request) => {
      const token = z.object({ token: z.string().min(24).max(300) }).parse(request.body).token;
      const invite = await query<{ id: string }>(`select id from invitations where token_hash=$1`, [tokenHash(token)]);
      if (!invite.rows[0]) throw new ApiError(404, "INVITATION_NOT_FOUND", "This invitation is unavailable or expired.");
      const result = await acceptInvitation(invite.rows[0].id, request.auth.userId, request.auth.email);
      await writeAudit({ actorId: request.auth.userId, action: "invitation.accept", targetType: "invitation", targetId: invite.rows[0].id, requestId: request.id, ip: request.ip, after: { projectId: result.projectId } });
      return result;
    });

    authenticatedApp.post("/v1/invitations/:invitationId/accept", async (request) => {
      const invitationId = z.string().uuid().parse((request.params as Record<string, string>).invitationId);
      const result = await acceptInvitation(invitationId, request.auth.userId, request.auth.email);
      await writeAudit({ actorId: request.auth.userId, action: "invitation.accept", targetType: "invitation", targetId: invitationId, requestId: request.id, ip: request.ip, after: { projectId: result.projectId } });
      return result;
    });

    authenticatedApp.post("/v1/invitations/:invitationId/decline", async (request) => {
      const invitationId = z.string().uuid().parse((request.params as Record<string, string>).invitationId);
      const result = await query(`update invitations set status='declined',updated_at=now() where id=$1 and lower(email)=lower($2) and status='pending' returning project_id`, [invitationId, request.auth.email]);
      if (!result.rows[0]) throw new ApiError(404, "INVITATION_NOT_FOUND", "This invitation is unavailable.");
      await writeAudit({ actorId: request.auth.userId, action: "invitation.decline", targetType: "invitation", targetId: invitationId, requestId: request.id, ip: request.ip, after: { projectId: result.rows[0].project_id } });
      return { declined: true, projectId: result.rows[0].project_id };
    });

    authenticatedApp.post("/v1/invitations/:invitationId/revoke", async (request) => {
      const invitationId = z.string().uuid().parse((request.params as Record<string, string>).invitationId);
      const invitation = await query<{ project_id: string }>(`select project_id from invitations where id=$1 and status='pending'`, [invitationId]);
      if (!invitation.rows[0]) throw new ApiError(404, "INVITATION_NOT_FOUND", "Pending invitation not found.");
      await requireProjectRole(invitation.rows[0].project_id, request.auth.userId, "admin");
      await query(`update invitations set status='revoked',updated_at=now() where id=$1`, [invitationId]);
      await writeAudit({ actorId: request.auth.userId, action: "invitation.revoke", targetType: "invitation", targetId: invitationId, requestId: request.id, ip: request.ip, after: { projectId: invitation.rows[0].project_id } });
      return { revoked: true, projectId: invitation.rows[0].project_id };
    });

    authenticatedApp.get("/v1/projects/:projectId/members", async (request) => {
      const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
      const requesterRole = await requireProjectRole(projectId, request.auth.userId, "viewer");
      const [members, invitations] = await Promise.all([
        query(`with candidate as (
          select pm.user_id,pm.role,pm.status,pm.created_at from project_members pm where pm.project_id=$1 and pm.status='active'
          union all
          select wm.user_id,case when wm.role in ('owner','admin') then 'admin' else w.default_project_role end role,wm.status,wm.created_at
          from projects pr join workspaces w on w.id=pr.workspace_id join workspace_members wm on wm.workspace_id=pr.workspace_id
          where pr.id=$1 and pr.visibility='workspace' and wm.status='active'
        ), ranked as (
          select distinct on(user_id) user_id,role,status,created_at from candidate order by user_id,
          case role when 'owner' then 5 when 'admin' then 4 when 'editor' then 3 when 'commenter' then 2 else 1 end desc
        ) select r.user_id,r.role,r.status,p.email,p.full_name,p.profile_colour,p.avatar_asset_id,a.object_key avatar_object_key
          from ranked r join profiles p on p.id=r.user_id left join assets a on a.id=p.avatar_asset_id and a.deleted_at is null and a.status='ready'
          order by r.created_at`, [projectId]),
        roleAllows(requesterRole, "admin")
          ? query(`select id,email invited_email,role,status,email_delivery_status,provider_message_id,email_sent_at,email_last_error_code,email_last_attempt_at,retry_count,expires_at,created_at created_date from invitations where project_id=$1 and status='pending' and expires_at>now() order by created_at desc`, [projectId])
          : Promise.resolve({ rows: [] }),
      ]);
      const hydratedMembers = await Promise.all(members.rows.map(async (member: any) => ({
        user_id: member.user_id,
        role: member.role,
        status: member.status,
        email: member.email,
        full_name: member.full_name,
        profile_colour: member.profile_colour,
        avatar_asset_id: member.avatar_asset_id,
        avatar_url: member.avatar_object_key ? await createAccessUrl(member.avatar_object_key).catch(() => null) : null,
      })));
      return { members: hydratedMembers, invitations: invitations.rows };
    });

    authenticatedApp.post("/v1/projects/:projectId/invitations", async (request, reply) => {
      const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
      await requireProjectRole(projectId, request.auth.userId, "admin");
      const input = z.object({ email: z.string().email(), role: roleSchema, message: z.string().max(2000).default("") }).parse(request.body);
      if (input.email.toLowerCase() === request.auth.email.toLowerCase()) throw new ApiError(409, "INVITE_SELF", "You already have access to this project.");
      const [project, member, pending] = await Promise.all([
        query<{ workspace_id: string; name: string; inviter_name: string; inviter_email: string }>(
          `select pr.workspace_id,pr.name,p.full_name inviter_name,p.email inviter_email from projects pr cross join profiles p where pr.id=$1 and pr.deleted_at is null and p.id=$2`,
          [projectId, request.auth.userId],
        ),
        query(`select 1 from project_members pm join profiles p on p.id=pm.user_id where pm.project_id=$1 and lower(p.email)=lower($2) and pm.status='active'`, [projectId, input.email]),
        query(`select id from invitations where project_id=$1 and lower(email)=lower($2) and status='pending' and expires_at>now()`, [projectId, input.email]),
      ]);
      if (member.rowCount) throw new ApiError(409, "ALREADY_MEMBER", "This person already has access.");
      if (pending.rowCount) throw new ApiError(409, "ALREADY_INVITED", "This person already has a pending invitation.");
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      const entitlements = await workspaceEntitlements(project.rows[0].workspace_id);
      const collaboratorLimit = Number(entitlements.collaborator_limit || 0);
      if (collaboratorLimit > 0) {
        const usage = await query<{ count: string }>(
          `select count(distinct email)::text count from (
            select p.email::text email from project_members pm join profiles p on p.id=pm.user_id where pm.project_id=$1 and pm.status='active'
            union select p.email::text from projects pr join workspace_members wm on wm.workspace_id=pr.workspace_id and wm.status='active'
              join profiles p on p.id=wm.user_id where pr.id=$1 and p.id<>pr.owner_id
            union select i.email::text from invitations i where i.project_id=$1 and i.status='pending' and i.expires_at>now()
          ) collaborators`, [projectId],
        );
        if (Number(usage.rows[0]?.count || 0) >= collaboratorLimit) throw new ApiError(403, "COLLABORATOR_LIMIT_REACHED", "This project has reached its collaborator allowance.", { limit: collaboratorLimit });
      }
      const token = randomBytes(32).toString("base64url");
      const queuedInvitation = await transaction(async (client) => {
        if (["admin", "editor"].includes(input.role)) await ensureBusinessInviteCapacity(client, project.rows[0]!.workspace_id, input.email);
        const deliveryAvailable = emailDeliveryAvailable();
        const invitation = await client.query<{ id: string; invited_email: string; role: string; status: string; email_delivery_status: string; expires_at: string; created_date: string }>(
          `insert into invitations(workspace_id,project_id,email,role,status,token_hash,invited_by,expires_at,email_delivery_status,email_last_error_code)
           values($1,$2,$3,$4,'pending',$5,$6,now()+interval '7 days',$7,$8) returning id,email invited_email,role,status,email_delivery_status,expires_at,created_at created_date`,
          [project.rows[0]!.workspace_id, projectId, input.email.toLowerCase(), input.role, tokenHash(token), request.auth.userId, deliveryAvailable ? "queued" : "failed", deliveryAvailable ? null : "EMAIL_NOT_CONFIGURED"],
        );
        const created = invitation.rows[0];
        if (!created) throw new ApiError(500, "INVITATION_CREATE_FAILED", "The invitation could not be created.");
        if (deliveryAvailable) await client.query(
          `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('email.invitation','email',$1::jsonb,'queued',now(),$2)
           on conflict(idempotency_key) where idempotency_key is not null do nothing`,
          [JSON.stringify(invitationJobPayload({ invitationId: created.id, email: input.email, token, projectName: project.rows[0]!.name, inviterName: project.rows[0]!.inviter_name, inviterEmail: project.rows[0]!.inviter_email, role: input.role, expiresAt: created.expires_at, message: input.message, requestId: request.id })), `invitation:${created.id}`],
        );
        return created;
      });
      await writeAudit({ actorId: request.auth.userId, action: "invitation.create", targetType: "invitation", targetId: queuedInvitation.id, requestId: request.id, ip: request.ip, after: { projectId, role: input.role, email: input.email.toLowerCase() } });
      const deliveryAvailable = emailDeliveryAvailable();
      return reply.status(201).send({ invited: true, invitation: queuedInvitation, emailDeliveryAvailable: deliveryAvailable, ...(deliveryAvailable ? {} : { inviteUrl: `${env.APP_URL.replace(/\/$/, "")}/invite/${encodeURIComponent(token)}` }) });
    });

    authenticatedApp.post("/v1/projects/:projectId/invitations/:invitationId/resend", async (request) => {
      const params = z.object({ projectId: z.string().uuid(), invitationId: z.string().uuid() }).parse(request.params);
      await requireProjectRole(params.projectId, request.auth.userId, "admin");
      const token = randomBytes(32).toString("base64url");
      const deliveryAvailable = emailDeliveryAvailable();
      const result = await transaction(async (client) => {
        const invitation = await client.query<{ id: string; email: string; role: string; project_name: string; inviter_name: string; inviter_email: string; expires_at: string }>(
          `select i.id,i.email,i.role,p.name project_name,inviter.full_name inviter_name,inviter.email inviter_email,i.expires_at
           from invitations i join projects p on p.id=i.project_id join profiles inviter on inviter.id=$3
           where i.id=$1 and i.project_id=$2 and i.status='pending' and i.expires_at>now() for update`,
          [params.invitationId, params.projectId, request.auth.userId],
        );
        const current = invitation.rows[0];
        if (!current) throw new ApiError(404, "INVITATION_NOT_FOUND", "Pending invitation not found.");
        const updated = await client.query<{ expires_at: string }>(
          `update invitations set token_hash=$2,expires_at=now()+interval '7 days',email_delivery_status=$3,email_last_error_code=$4,
            provider_message_id=null,email_sent_at=null,email_last_attempt_at=null,retry_count=retry_count+1,updated_at=now() where id=$1 returning expires_at`,
          [current.id, tokenHash(token), deliveryAvailable ? "queued" : "failed", deliveryAvailable ? null : "EMAIL_NOT_CONFIGURED"],
        );
        const expiresAt = updated.rows[0]!.expires_at;
        if (deliveryAvailable) await client.query(
          `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('email.invitation','email',$1::jsonb,'queued',now(),$2)`,
          [JSON.stringify(invitationJobPayload({ invitationId: current.id, email: current.email, token, projectName: current.project_name, inviterName: current.inviter_name, inviterEmail: current.inviter_email, role: current.role, expiresAt, requestId: request.id })), `invitation:${current.id}:${tokenHash(token).slice(0, 16)}`],
        );
        return { id: current.id, deliveryStatus: deliveryAvailable ? "queued" : "failed", expiresAt };
      });
      await writeAudit({ actorId: request.auth.userId, action: "invitation.resend", targetType: "invitation", targetId: params.invitationId, requestId: request.id, ip: request.ip, after: { projectId: params.projectId, deliveryAvailable } });
      return { resent: true, invitation: result, emailDeliveryAvailable: deliveryAvailable, ...(deliveryAvailable ? {} : { inviteUrl: `${env.APP_URL.replace(/\/$/, "")}/invite/${encodeURIComponent(token)}` }) };
    });

    authenticatedApp.delete("/v1/projects/:projectId/invitations/:invitationId", async (request) => {
      const params = z.object({ projectId: z.string().uuid(), invitationId: z.string().uuid() }).parse(request.params);
      await requireProjectRole(params.projectId, request.auth.userId, "admin");
      const result = await query(`update invitations set status='revoked',updated_at=now() where id=$1 and project_id=$2 and status='pending' returning id`, [params.invitationId, params.projectId]);
      if (!result.rowCount) throw new ApiError(404, "INVITATION_NOT_FOUND", "Pending invitation not found.");
      await writeAudit({ actorId: request.auth.userId, action: "invitation.revoke", targetType: "invitation", targetId: params.invitationId, requestId: request.id, ip: request.ip, after: { projectId: params.projectId } });
      return { revoked: true };
    });

    authenticatedApp.patch("/v1/projects/:projectId/members/:userId", async (request) => {
      const params = z.object({ projectId: z.string().uuid(), userId: z.string().uuid() }).parse(request.params);
      await requireProjectRole(params.projectId, request.auth.userId, "admin");
      const input = z.object({ role: roleSchema }).parse(request.body);
      const target = await query<{ role: string }>(`select role from project_members where project_id=$1 and user_id=$2 and status='active'`, [params.projectId, params.userId]);
      if (!target.rows[0] || roleAllows(target.rows[0].role, "owner")) throw new ApiError(409, "OWNER_ROLE_IMMUTABLE", "The project owner's role cannot be changed.");
      await transaction(async (client) => {
        const project = await client.query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 for update`, [params.projectId]);
        if (["admin", "editor"].includes(input.role)) await ensureEditingSeat(client, project.rows[0]!.workspace_id, params.userId);
        await client.query(`update project_members set role=$3,updated_at=now() where project_id=$1 and user_id=$2`, [params.projectId, params.userId, input.role]);
        if (!["admin", "editor"].includes(input.role)) await releaseSeatWhenUnused(client, project.rows[0]!.workspace_id, params.userId, "project_role_downgraded");
      });
      await writeAudit({ actorId: request.auth.userId, action: "project_member.role_change", targetType: "project_member", targetId: params.userId, requestId: request.id, ip: request.ip, after: { projectId: params.projectId, role: input.role } });
      return { updated: true };
    });

    authenticatedApp.delete("/v1/projects/:projectId/members/:userId", async (request) => {
      const params = z.object({ projectId: z.string().uuid(), userId: z.union([z.string().uuid(), z.literal("me")]) }).parse(request.params);
      const targetId = params.userId === "me" ? request.auth.userId : params.userId;
      if (targetId !== request.auth.userId) await requireProjectRole(params.projectId, request.auth.userId, "admin");
      const target = await query<{ role: string }>(`select role from project_members where project_id=$1 and user_id=$2 and status='active'`, [params.projectId, targetId]);
      if (!target.rows[0]) throw new ApiError(404, "MEMBER_NOT_FOUND", "Project member not found.");
      if (roleAllows(target.rows[0].role, "owner")) throw new ApiError(409, "OWNER_CANNOT_LEAVE", "Transfer project ownership before removing the owner.");
      await transaction(async (client) => {
        const project = await client.query<{ workspace_id: string }>(`select workspace_id from projects where id=$1 for update`, [params.projectId]);
        await client.query(`update project_members set status='left',updated_at=now() where project_id=$1 and user_id=$2`, [params.projectId, targetId]);
        await releaseSeatWhenUnused(client, project.rows[0]!.workspace_id, targetId, "project_access_removed");
      });
      await writeAudit({ actorId: request.auth.userId, action: targetId === request.auth.userId ? "project_member.leave" : "project_member.remove", targetType: "project_member", targetId, requestId: request.id, ip: request.ip, after: { projectId: params.projectId } });
      return { removed: true };
    });
  });
}
