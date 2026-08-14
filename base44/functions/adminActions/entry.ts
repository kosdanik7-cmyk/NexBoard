import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

const USER_PATCH_FIELDS = new Set(['role', 'subscription_plan', 'subscription_status', 'account_status', 'admin_notes']);
const VALID_VALUES: Record<string, Set<string>> = {
  role: new Set(['admin', 'user']),
  subscription_plan: new Set(['free', 'pro', 'ultra']),
  subscription_status: new Set(['active', 'trialing', 'past_due', 'canceled', 'inactive']),
  account_status: new Set(['active', 'suspended']),
};

function publicUser(user: Record<string, unknown>) {
  return {
    id: user.id, email: user.email, full_name: user.full_name || '', role: user.role || 'user',
    subscription_plan: user.subscription_plan || 'free', subscription_status: user.subscription_status || 'inactive',
    account_status: user.account_status || (user.disabled ? 'suspended' : 'active'),
    is_verified: Boolean(user.is_verified), created_date: user.created_date, updated_date: user.updated_date,
    last_seen_at: user.last_seen_at || null, profile_picture: user.profile_picture || '', admin_notes: user.admin_notes || '',
  };
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const admin = await base44.auth.me();
    if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (admin.role !== 'admin') return Response.json({ error: 'Administrator access required' }, { status: 403 });
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'overview');

    if (action === 'overview') {
      const [users, projects, invitations, audit] = await Promise.all([
        svc.entities.User.list('-created_date', 500),
        svc.entities.Project.list('-updated_date', 500),
        svc.entities.ProjectInvitation.list('-created_date', 500).catch(() => []),
        svc.entities.AdminAuditLog.list('-created_date', 30).catch(() => []),
      ]);
      const safeUsers = (users || []).map(publicUser);
      const safeProjects = (projects || []).map((project: Record<string, unknown>) => ({
        id: project.id, name: project.name || 'Untitled', owner_email: project.owner_email || '',
        collaborators: Array.isArray(project.collaborators) ? project.collaborators.length : 0,
        is_starred: Boolean(project.is_starred), created_date: project.created_date, updated_date: project.updated_date,
      }));
      const activeSince = Date.now() - 30 * 24 * 60 * 60 * 1000;
      return Response.json({
        users: safeUsers, projects: safeProjects, audit: audit || [],
        metrics: {
          users: safeUsers.length,
          active_30d: safeUsers.filter((user) => user.last_seen_at && Date.parse(String(user.last_seen_at)) >= activeSince).length,
          paid: safeUsers.filter((user) => user.subscription_plan !== 'free').length,
          suspended: safeUsers.filter((user) => user.account_status === 'suspended').length,
          projects: safeProjects.length,
          pending_invites: (invitations || []).filter((invite: Record<string, unknown>) => invite.status === 'pending').length,
        },
      });
    }

    if (action === 'updateUser') {
      const userId = String(body.user_id || '');
      if (!userId) return Response.json({ error: 'user_id required' }, { status: 400 });
      const targets = await svc.entities.User.filter({ id: userId });
      const target = targets?.[0];
      if (!target) return Response.json({ error: 'User not found' }, { status: 404 });
      const patch: Record<string, unknown> = {};
      for (const [key, raw] of Object.entries(body.patch || {})) {
        if (!USER_PATCH_FIELDS.has(key)) continue;
        if (key === 'admin_notes') patch[key] = String(raw || '').slice(0, 2000);
        else if (VALID_VALUES[key]?.has(String(raw))) patch[key] = raw;
      }
      if (!Object.keys(patch).length) return Response.json({ error: 'No valid changes supplied' }, { status: 400 });
      if (String(target.email).toLowerCase() === String(admin.email).toLowerCase()
        && (patch.role === 'user' || patch.account_status === 'suspended')) {
        return Response.json({ error: 'You cannot remove or suspend your own administrator access' }, { status: 400 });
      }
      const updated = await svc.entities.User.update(userId, patch);
      await svc.entities.AdminAuditLog.create({
        admin_email: admin.email, action: 'update_user', target_type: 'user', target_id: userId,
        target_email: target.email, details: JSON.stringify(patch),
      }).catch(() => {});
      return Response.json({ user: publicUser({ ...target, ...updated, ...patch }) });
    }

    if (action === 'deleteProject') {
      const projectId = String(body.project_id || '');
      const projects = await svc.entities.Project.filter({ id: projectId });
      const project = projects?.[0];
      if (!project) return Response.json({ error: 'Workspace not found' }, { status: 404 });
      await svc.entities.Project.delete(projectId);
      await svc.entities.AdminAuditLog.create({ admin_email: admin.email, action: 'delete_project', target_type: 'project', target_id: projectId, target_email: project.owner_email || '', details: JSON.stringify({ name: project.name || 'Untitled' }) }).catch(() => {});
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('adminActions error', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Admin request failed' }, { status: 500 });
  }
});
