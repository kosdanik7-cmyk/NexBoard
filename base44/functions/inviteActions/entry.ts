import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const VALID_ROLES = new Set(["Viewer", "Commenter", "Editor", "Admin"]);
const MAX_INVITES_PER_REQUEST = 25;

function safeAppOrigin(req: Request): string {
  const configured = Deno.env.get("PUBLIC_APP_URL");
  if (configured) return configured.replace(/\/$/, "");
  try {
    const candidate = new URL(req.headers.get("origin") || "");
    const host = candidate.hostname.toLowerCase();
    if (candidate.protocol === "https:" && (host === "nexboard.ca" || host.endsWith(".nexboard.ca") || host.endsWith(".base44.app"))) {
      return candidate.origin;
    }
  } catch { /* fall through */ }
  return "https://nexboard.ca";
}

// All project-sharing operations go through here so permissions and the
// project's real access data stay consistent (invited users can't update the
// project record themselves until they're collaborators — service role
// performs the writes after strict checks).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const svc = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { action } = body;
    const origin = safeAppOrigin(req);

    const getProject = async (id) => {
      try {
        const list = await svc.entities.Project.filter({ id });
        return list && list[0];
      } catch { return null; }
    };
    const getInvitation = async (id) => {
      try {
        const list = await svc.entities.ProjectInvitation.filter({ id });
        return list && list[0];
      } catch { return null; }
    };
    const roleMapOf = (p) => {
      try { return JSON.parse(p.collaborator_roles || "{}"); } catch { return {}; }
    };
    // Normalize legacy "email:Role" collaborator entries into plain emails + role map
    const normalize = (p) => {
      const roles = roleMapOf(p);
      const emails = [];
      for (const c of p.collaborators || []) {
        const [email, legacyRole] = String(c).split(":");
        if (!email) continue;
        if (!emails.includes(email)) emails.push(email);
        if (legacyRole && !roles[email]) {
          const normalizedRole = legacyRole === "Administrator" ? "Admin" : legacyRole;
          roles[email] = VALID_ROLES.has(normalizedRole) ? normalizedRole : "Editor";
        }
      }
      return { emails, roles };
    };
    const canManage = (p, roles) => p.owner_email === user.email || roles[user.email] === "Admin";
    const notify = (email, type, title, message, project_id) =>
      svc.entities.Notification.create({ user_email: email, type, title, message, project_id }).catch(e => console.error("notify error", e));

    // ── SEND ──────────────────────────────────────────────────────────────────
    if (action === "send") {
      const { project_id, emails = [], role = "Editor" } = body;
      const message = String(body.message || "").trim().slice(0, 1000);
      if (!Array.isArray(emails) || emails.length > MAX_INVITES_PER_REQUEST) {
        return Response.json({ error: `Invite up to ${MAX_INVITES_PER_REQUEST} people at a time` }, { status: 400 });
      }
      if (!VALID_ROLES.has(role)) return Response.json({ error: "Invalid collaborator role" }, { status: 400 });
      const project = await getProject(project_id);
      if (!project) {
        console.error(`send: project ${project_id} not found (requested by ${user.email})`);
        return Response.json({ error: "Project not found" }, { status: 404 });
      }
      const { emails: collabEmails, roles } = normalize(project);
      if (!canManage(project, roles)) {
        console.error(`send: ${user.email} is not owner/admin of ${project_id} (owner: ${project.owner_email})`);
        return Response.json({ error: "Only the owner or an admin can invite people" }, { status: 403 });
      }

      // Persist normalization of any legacy entries
      await svc.entities.Project.update(project.id, { collaborators: collabEmails, collaborator_roles: JSON.stringify(roles) });

      const pendingInvites = await svc.entities.ProjectInvitation.filter({ project_id, status: "pending" });
      const sent = [], skipped = [];
      for (const raw of emails) {
        const email = String(raw).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { skipped.push({ email, reason: "invalid" }); continue; }
        if (email === project.owner_email) { skipped.push({ email, reason: "owner" }); continue; }
        if (collabEmails.includes(email)) { skipped.push({ email, reason: "already has access" }); continue; }
        if (pendingInvites.some(i => i.invited_email === email)) { skipped.push({ email, reason: "already invited" }); continue; }

        const inv = await svc.entities.ProjectInvitation.create({
          project_id, project_name: project.name || "Untitled",
          owner_email: user.email, owner_name: user.full_name || user.email,
          invited_email: email, role, status: "pending",
          token: crypto.randomUUID().replace(/-/g, ""), message,
        });
        sent.push(inv);

        await svc.integrations.Core.SendEmail({
          to: email,
          subject: `${user.full_name || user.email} invited you to "${project.name}" on NexBoard`,
          body: `${user.full_name || user.email} invited you to collaborate on "${project.name}" as ${role}.\n\n${message ? `"${message}"\n\n` : ""}Open your NexBoard dashboard and check the "Shared with me" tab to accept or decline:\n${origin}/Dashboard\n\nIf you don't have a NexBoard account yet, sign up with this email address and the invitation will be waiting for you.`,
        }).catch(e => console.error("invite email error", e));

        await notify(email, "invite", "New project invitation",
          `${user.full_name || user.email} invited you to "${project.name}" as ${role}. Open "Shared with me" to accept.`, project_id);
      }
      console.log(`send: ${sent.length} sent, ${skipped.length} skipped`, JSON.stringify(skipped));
      return Response.json({ sent, skipped });
    }

    // ── ACCEPT / DECLINE ──────────────────────────────────────────────────────
    if (action === "accept" || action === "decline") {
      const { invitation_id } = body;
      const inv = await getInvitation(invitation_id);
      if (!inv) return Response.json({ error: "Invitation not found" }, { status: 404 });
      if (inv.invited_email !== user.email) return Response.json({ error: "This invitation is not for your account" }, { status: 403 });
      if (inv.status !== "pending") return Response.json({ error: "This invitation is no longer active" }, { status: 400 });

      if (action === "decline") {
        await svc.entities.ProjectInvitation.update(inv.id, { status: "declined", declined_date: new Date().toISOString() });
        await notify(inv.owner_email, "invite_declined", "Invitation declined",
          `${user.full_name || user.email} declined the invitation to "${inv.project_name}".`, inv.project_id);
        return Response.json({ ok: true });
      }

      const project = await getProject(inv.project_id);
      if (!project) return Response.json({ error: "This project no longer exists" }, { status: 404 });
      const { emails: collabEmails, roles } = normalize(project);
      if (!collabEmails.includes(user.email)) collabEmails.push(user.email);
      roles[user.email] = VALID_ROLES.has(inv.role) ? inv.role : "Editor";
      await svc.entities.Project.update(project.id, { collaborators: collabEmails, collaborator_roles: JSON.stringify(roles) });
      await svc.entities.ProjectInvitation.update(inv.id, { status: "accepted", accepted_date: new Date().toISOString() });
      await notify(inv.owner_email, "invite_accepted", "Invitation accepted",
        `${user.full_name || user.email} accepted your invitation to "${inv.project_name}" and joined as ${inv.role}.`, inv.project_id);
      return Response.json({ ok: true, project_id: project.id });
    }

    // ── REVOKE ────────────────────────────────────────────────────────────────
    if (action === "revoke") {
      const { invitation_id } = body;
      const inv = await getInvitation(invitation_id);
      if (!inv) return Response.json({ error: "Invitation not found" }, { status: 404 });
      const project = await getProject(inv.project_id);
      const roles = project ? normalize(project).roles : {};
      if (!project || !canManage(project, roles)) return Response.json({ error: "Not allowed" }, { status: 403 });
      await svc.entities.ProjectInvitation.update(inv.id, { status: "revoked", revoked_date: new Date().toISOString() });
      await notify(inv.invited_email, "invite_revoked", "Invitation revoked",
        `Your invitation to "${inv.project_name}" was revoked.`, inv.project_id);
      return Response.json({ ok: true });
    }

    // ── CHANGE ROLE ───────────────────────────────────────────────────────────
    if (action === "changeRole") {
      const { project_id, email, role } = body;
      if (!VALID_ROLES.has(role)) return Response.json({ error: "Invalid collaborator role" }, { status: 400 });
      const project = await getProject(project_id);
      if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
      const { emails: collabEmails, roles } = normalize(project);
      if (!canManage(project, roles)) return Response.json({ error: "Not allowed" }, { status: 403 });
      const normalizedEmail = String(email || "").trim().toLowerCase();
      if (!collabEmails.includes(normalizedEmail)) return Response.json({ error: "Not a collaborator" }, { status: 400 });
      roles[normalizedEmail] = role;
      await svc.entities.Project.update(project.id, { collaborators: collabEmails, collaborator_roles: JSON.stringify(roles) });
      await notify(normalizedEmail, "role_changed", "Your role changed",
        `Your role in "${project.name}" is now ${role}.`, project_id);
      return Response.json({ ok: true });
    }

    // ── REMOVE COLLABORATOR / LEAVE ──────────────────────────────────────────
    if (action === "remove" || action === "leave") {
      const { project_id } = body;
      const email = String(action === "leave" ? user.email : body.email || "").trim().toLowerCase();
      const project = await getProject(project_id);
      if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
      const { emails: collabEmails, roles } = normalize(project);
      if (action === "remove" && !canManage(project, roles)) return Response.json({ error: "Not allowed" }, { status: 403 });
      if (email === String(project.owner_email || "").toLowerCase()) return Response.json({ error: "The project owner cannot be removed" }, { status: 400 });
      const nextEmails = collabEmails.filter(e => e !== email);
      delete roles[email];
      await svc.entities.Project.update(project.id, { collaborators: nextEmails, collaborator_roles: JSON.stringify(roles) });
      if (action === "remove") {
        await notify(email, "access_removed", "Access removed", `Your access to "${project.name}" was removed.`, project_id);
      } else {
        await notify(project.owner_email, "info", "Collaborator left", `${user.full_name || user.email} left "${project.name}".`, project_id);
      }
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("inviteActions error", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
