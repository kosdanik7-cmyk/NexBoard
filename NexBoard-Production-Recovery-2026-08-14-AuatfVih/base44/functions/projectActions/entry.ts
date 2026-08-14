import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

const EDIT_ROLES = new Set(['Owner', 'Admin', 'Editor']);
const MANAGE_ROLES = new Set(['Owner', 'Admin']);
const MAX_INLINE_CANVAS_BYTES = 20 * 1024 * 1024;
const MAX_RECENT_OPERATIONS = 100;

function isTrustedStorageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.hostname.toLowerCase().endsWith('.supabase.co')
      && url.pathname.startsWith('/storage/');
  } catch { return false; }
}

function rolesFor(project: Record<string, unknown>): Record<string, string> {
  try { return JSON.parse(String(project.collaborator_roles || '{}')); } catch { return {}; }
}

function userRole(project: Record<string, unknown>, email: string): string | null {
  if (String(project.owner_email || '').toLowerCase() === email.toLowerCase()) return 'Owner';
  const roles = rolesFor(project);
  return roles[email] || roles[email.toLowerCase()] || null;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action, project_id } = body;
    if (!project_id || typeof project_id !== 'string') return Response.json({ error: 'project_id required' }, { status: 400 });

    const projects = await base44.asServiceRole.entities.Project.filter({ id: project_id });
    const project = projects?.[0];
    if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });
    const role = userRole(project, user.email);

    if (action === 'saveCanvas') {
      if (!role || !EDIT_ROLES.has(role)) return Response.json({ error: 'You do not have edit access' }, { status: 403 });
      const canvasData = body.canvas_data;
      const thumbnail = body.thumbnail_json;
      if (typeof canvasData !== 'string' || typeof thumbnail !== 'string') {
        return Response.json({ error: 'Invalid canvas payload' }, { status: 400 });
      }
      if (canvasData.startsWith('http') && !isTrustedStorageUrl(canvasData)) {
        return Response.json({ error: 'Invalid canvas storage URL' }, { status: 400 });
      }
      if (!canvasData.startsWith('https://') && new TextEncoder().encode(canvasData).byteLength > MAX_INLINE_CANVAS_BYTES) {
        return Response.json({ error: 'Canvas payload is too large' }, { status: 413 });
      }
      if (thumbnail.length > 100_000) return Response.json({ error: 'Thumbnail payload is too large' }, { status: 413 });
      const baseRevision = Math.max(0, Number(body.base_revision) || 0);
      const currentRevision = Math.max(0, Number(project.canvas_revision) || 0);
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.slice(0, 160) : '';
      const clientId = typeof body.client_id === 'string' ? body.client_id.slice(0, 160) : '';
      const checksum = typeof body.checksum === 'string' ? body.checksum.slice(0, 160) : '';
      if (!operationId || !clientId || !checksum) {
        return Response.json({ error: 'Sync metadata is required' }, { status: 400 });
      }
      let recentOperations: string[] = [];
      try {
        const parsed = JSON.parse(String(project.canvas_recent_operation_ids || '[]'));
        if (Array.isArray(parsed)) recentOperations = parsed.filter((value) => typeof value === 'string');
      } catch { recentOperations = []; }
      if (recentOperations.includes(operationId) || project.canvas_last_operation_id === operationId) {
        return Response.json({
          ok: true,
          duplicate: true,
          acknowledged_operation_id: operationId,
          revision: currentRevision,
          checksum: project.canvas_checksum || checksum,
        });
      }
      if (baseRevision !== currentRevision) {
        return Response.json({
          error: 'Canvas revision conflict',
          code: 'CANVAS_REVISION_CONFLICT',
          revision: currentRevision,
          checksum: project.canvas_checksum || '',
          canvas_data: project.canvas_data || '{"objects":[]}',
        }, { status: 409 });
      }
      const nextRevision = currentRevision + 1;
      recentOperations.push(operationId);
      recentOperations = recentOperations.slice(-MAX_RECENT_OPERATIONS);
      const modifiedAt = new Date().toISOString();
      await base44.asServiceRole.entities.Project.update(project.id, {
        canvas_data: canvasData,
        thumbnail_json: thumbnail,
        canvas_revision: nextRevision,
        canvas_checksum: checksum,
        canvas_last_operation_id: operationId,
        canvas_last_client_id: clientId,
        canvas_last_modified_at: modifiedAt,
        canvas_recent_operation_ids: JSON.stringify(recentOperations),
      });
      return Response.json({
        ok: true,
        acknowledged_operation_id: operationId,
        revision: nextRevision,
        checksum,
        modified_at: modifiedAt,
      });
    }

    if (action === 'updateTheme') {
      if (!role || !EDIT_ROLES.has(role)) return Response.json({ error: 'You do not have edit access' }, { status: 403 });
      const patch: Record<string, string> = {};
      if (typeof body.board_theme === 'string' && body.board_theme.length <= 20_000) patch.board_theme = body.board_theme;
      if (typeof body.board_watermark === 'string' && body.board_watermark.length <= 20_000) patch.board_watermark = body.board_watermark;
      if (!Object.keys(patch).length) return Response.json({ error: 'No valid theme settings' }, { status: 400 });
      await base44.asServiceRole.entities.Project.update(project.id, patch);
      return Response.json({ ok: true });
    }

    if (!role || !MANAGE_ROLES.has(role)) return Response.json({ error: 'Only owners and admins can manage this project' }, { status: 403 });
    if (action === 'updatePublicShare') {
      const enabled = body.public_share_enabled === true;
      const shareId = typeof body.public_share_id === 'string' ? body.public_share_id : '';
      if (enabled && !/^[a-f0-9]{24,64}$/i.test(shareId)) return Response.json({ error: 'Invalid share token' }, { status: 400 });
      await base44.asServiceRole.entities.Project.update(project.id, {
        public_share_enabled: enabled,
        ...(shareId ? { public_share_id: shareId } : {}),
      });
      return Response.json({ ok: true, public_share_enabled: enabled, public_share_id: shareId || project.public_share_id || '' });
    }
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('projectActions error', error);
    return Response.json({ error: 'Project action failed' }, { status: 500 });
  }
});
