import { base44 } from "@/api/base44Client";
import { backendConfig } from "@/api/backend/config";
import { invitationClient } from "@/api/backend/invitationClient";

// All sharing operations run through the frontend SDK so they always use the
// same database (Test or Production) the user is currently working in.
// Backend functions always hit Production, which broke sharing in Test mode.

const roleMapOf = (p) => {
  try { return JSON.parse(p.collaborator_roles || "{}"); } catch { return {}; }
};

// Normalize legacy "email:Role" collaborator entries into plain emails + role map
export const normalizeCollaborators = (p) => {
  const roles = roleMapOf(p);
  const emails = [];
  for (const c of p.collaborators || []) {
    const [email, legacyRole] = String(c).split(":");
    if (!email) continue;
    if (!emails.includes(email)) emails.push(email);
    if (legacyRole && !roles[email]) roles[email] = legacyRole === "Administrator" ? "Admin" : legacyRole;
  }
  return { emails, roles };
};

const getProject = async (id) => {
  const list = await base44.entities.Project.filter({ id }).catch(() => []);
  return list && list[0];
};

const notify = (email, type, title, message, project_id) =>
  base44.entities.Notification.create({ user_email: email, type, title, message, project_id }).catch(() => {});

export async function sendInvites({ project, emails, role = "Editor", message = "" }) {
  if (backendConfig.provider === "nexboard") {
    const sent = [], skipped = [];
    for (const raw of emails) {
      const email = String(raw).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { skipped.push({ email, reason: "invalid email" }); continue; }
      try { sent.push(await invitationClient.invite(project.id, email, role, message)); }
      catch (error) {
        if (["ALREADY_MEMBER", "ALREADY_INVITED", "INVITE_SELF"].includes(error?.code)) skipped.push({ email, reason: error.message });
        else throw error;
      }
    }
    return { sent, skipped };
  }
  const user = await base44.auth.me();
  const fresh = (await getProject(project.id)) || project;
  const { emails: collabEmails, roles } = normalizeCollaborators(fresh);
  if (fresh.owner_email !== user.email && roles[user.email] !== "Admin") {
    throw new Error("Only the owner or an admin can invite people");
  }

  const pendingInvites = await base44.entities.ProjectInvitation.filter({ project_id: fresh.id, status: "pending" }).catch(() => []);
  const invitedPending = [...(fresh.invited_pending || [])];
  const sent = [], skipped = [];

  for (const raw of emails) {
    const email = String(raw).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { skipped.push({ email, reason: "invalid email" }); continue; }
    if (email === fresh.owner_email) { skipped.push({ email, reason: "is the owner" }); continue; }
    if (collabEmails.includes(email)) { skipped.push({ email, reason: "already has access" }); continue; }
    if (pendingInvites.some(i => i.invited_email === email)) { skipped.push({ email, reason: "already invited" }); continue; }

    const inv = await base44.entities.ProjectInvitation.create({
      project_id: fresh.id, project_name: fresh.name || "Untitled",
      owner_email: user.email, owner_name: user.full_name || user.email,
      invited_email: email, role, status: "pending",
      token: crypto.randomUUID().replace(/-/g, ""), message,
    });
    sent.push(inv);
    if (!invitedPending.includes(email)) invitedPending.push(email);

    base44.integrations.Core.SendEmail({
      to: email,
      subject: `${user.full_name || user.email} invited you to "${fresh.name}" on NexBoard`,
      body: `${user.full_name || user.email} invited you to collaborate on "${fresh.name}" as ${role}.\n\n${message ? `"${message}"\n\n` : ""}Open your NexBoard dashboard and check the "Shared with me" tab to accept or decline:\n${window.location.origin}/Dashboard\n\nIf you don't have a NexBoard account yet, sign up with this email address and the invitation will be waiting for you.`,
    }).catch(() => {});

    notify(email, "invite", "New project invitation",
      `${user.full_name || user.email} invited you to "${fresh.name}" as ${role}. Open "Shared with me" to accept.`, fresh.id);
  }

  // Persist normalization + pending invite emails (grants invitees read access)
  await base44.entities.Project.update(fresh.id, {
    collaborators: collabEmails,
    collaborator_roles: JSON.stringify(roles),
    invited_pending: invitedPending,
  });

  return { sent, skipped };
}

export async function acceptInvite(inv) {
  if (backendConfig.provider === "nexboard") return invitationClient.accept(inv.id);
  const user = await base44.auth.me();
  const project = await getProject(inv.project_id);
  if (!project) throw new Error("This project no longer exists");
  const { emails: collabEmails, roles } = normalizeCollaborators(project);
  if (!collabEmails.includes(user.email)) collabEmails.push(user.email);
  roles[user.email] = inv.role || "Editor";
  await base44.entities.Project.update(project.id, {
    collaborators: collabEmails,
    collaborator_roles: JSON.stringify(roles),
    invited_pending: (project.invited_pending || []).filter(e => e !== user.email),
  });
  await base44.entities.ProjectInvitation.update(inv.id, { status: "accepted", accepted_date: new Date().toISOString() });
  notify(inv.owner_email, "invite_accepted", "Invitation accepted",
    `${user.full_name || user.email} accepted your invitation to "${inv.project_name}" and joined as ${inv.role}.`, inv.project_id);
  return { ok: true, project_id: project.id };
}

export async function declineInvite(inv) {
  if (backendConfig.provider === "nexboard") return invitationClient.decline(inv.id);
  const user = await base44.auth.me();
  await base44.entities.ProjectInvitation.update(inv.id, { status: "declined", declined_date: new Date().toISOString() });
  const project = await getProject(inv.project_id);
  if (project) {
    await base44.entities.Project.update(project.id, {
      invited_pending: (project.invited_pending || []).filter(e => e !== user.email),
    }).catch(() => {});
  }
  notify(inv.owner_email, "invite_declined", "Invitation declined",
    `${user.full_name || user.email} declined the invitation to "${inv.project_name}".`, inv.project_id);
  return { ok: true };
}

export async function revokeInvite(inv) {
  if (backendConfig.provider === "nexboard") return invitationClient.revokeById(inv.id);
  await base44.entities.ProjectInvitation.update(inv.id, { status: "revoked", revoked_date: new Date().toISOString() });
  const project = await getProject(inv.project_id);
  if (project) {
    await base44.entities.Project.update(project.id, {
      invited_pending: (project.invited_pending || []).filter(e => e !== inv.invited_email),
    }).catch(() => {});
  }
  notify(inv.invited_email, "invite_revoked", "Invitation revoked",
    `Your invitation to "${inv.project_name}" was revoked.`, inv.project_id);
  return { ok: true };
}

export async function changeCollaboratorRole(project, email, role) {
  if (backendConfig.provider === "nexboard") {
    const { members } = await invitationClient.members(project.id);
    const member = members.find((candidate) => candidate.email?.toLowerCase() === String(email).toLowerCase());
    if (!member) throw new Error("Project member not found");
    return invitationClient.changeRole(project.id, member.user_id, role);
  }
  const fresh = (await getProject(project.id)) || project;
  const { emails: collabEmails, roles } = normalizeCollaborators(fresh);
  roles[email] = role;
  await base44.entities.Project.update(fresh.id, {
    collaborators: collabEmails, collaborator_roles: JSON.stringify(roles),
  });
  notify(email, "role_changed", "Your role changed", `Your role in "${fresh.name}" is now ${role}.`, fresh.id);
}

export async function removeCollaborator(project, email) {
  if (backendConfig.provider === "nexboard") {
    const { members } = await invitationClient.members(project.id);
    const member = members.find((candidate) => candidate.email?.toLowerCase() === String(email).toLowerCase());
    if (!member) throw new Error("Project member not found");
    return invitationClient.remove(project.id, member.user_id);
  }
  const fresh = (await getProject(project.id)) || project;
  const { emails: collabEmails, roles } = normalizeCollaborators(fresh);
  delete roles[email];
  await base44.entities.Project.update(fresh.id, {
    collaborators: collabEmails.filter(e => e !== email),
    collaborator_roles: JSON.stringify(roles),
  });
  notify(email, "access_removed", "Access removed", `Your access to "${fresh.name}" was removed.`, fresh.id);
}

export async function leaveProject(project) {
  if (backendConfig.provider === "nexboard") return invitationClient.remove(project.id, "me");
  const user = await base44.auth.me();
  const fresh = (await getProject(project.id)) || project;
  const { emails: collabEmails, roles } = normalizeCollaborators(fresh);
  delete roles[user.email];
  await base44.entities.Project.update(fresh.id, {
    collaborators: collabEmails.filter(e => e !== user.email),
    collaborator_roles: JSON.stringify(roles),
  });
  notify(fresh.owner_email, "info", "Collaborator left", `${user.full_name || user.email} left "${fresh.name}".`, fresh.id);
}
