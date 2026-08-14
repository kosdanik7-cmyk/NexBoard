import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const CONNECTOR_ID = '6a43f1d3dfc6faaecea9297b';

// Power-menu actions against the current app user's ClickUp account.
// action: "listTasks" | "members" | "startTimer" | "stopTimer" | "setStatus"
//         | "setPriority" | "assign" | "comment" | "attach"
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body;

    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);
    const jsonAuth = { Authorization: accessToken, 'Content-Type': 'application/json' };
    const getAuth = { headers: { Authorization: accessToken } };

    if (action === 'listTasks') {
      const { listId } = body;
      if (!listId) return Response.json({ error: 'Missing listId' }, { status: 400 });
      const res = await fetch(`https://api.clickup.com/api/v2/list/${listId}/task?subtasks=true&include_closed=true&order_by=updated`, getAuth);
      if (!res.ok) { console.error('listTasks', res.status, await res.text()); return Response.json({ error: 'Failed to load tasks' }, { status: 502 }); }
      const data = await res.json();
      const tasks = (data.tasks || []).map((t) => ({
        id: t.id, name: t.name, url: t.url,
        status: t.status?.status || 'open', statusColor: t.status?.color || '#9ca3af', statusType: t.status?.type,
        priority: t.priority?.priority || null,
        assignees: (t.assignees || []).map((a) => ({ id: a.id, name: a.username, color: a.color, initials: (a.initials || a.username?.[0] || '?') })),
        dueDate: t.due_date ? Number(t.due_date) : null,
        updated: t.date_updated ? Number(t.date_updated) : null,
      }));
      return Response.json({ tasks });
    }

    if (action === 'members') {
      const { teamId } = body;
      if (!teamId) return Response.json({ error: 'Missing teamId' }, { status: 400 });
      const res = await fetch(`https://api.clickup.com/api/v2/team/${teamId}`, getAuth);
      if (!res.ok) { console.error('members', res.status, await res.text()); return Response.json({ error: 'Failed to load members' }, { status: 502 }); }
      const data = await res.json();
      const members = (data.team?.members || []).map((m) => ({ id: m.user?.id, name: m.user?.username, email: m.user?.email, color: m.user?.color, initials: m.user?.initials }));
      return Response.json({ members });
    }

    if (action === 'startTimer') {
      const { teamId, taskId } = body;
      const res = await fetch(`https://api.clickup.com/api/v2/team/${teamId}/time_entries/start`, {
        method: 'POST', headers: jsonAuth, body: JSON.stringify({ tid: taskId }),
      });
      if (!res.ok) { console.error('startTimer', res.status, await res.text()); return Response.json({ error: 'Failed to start timer' }, { status: 502 }); }
      return Response.json({ started: true });
    }

    if (action === 'stopTimer') {
      const { teamId } = body;
      const res = await fetch(`https://api.clickup.com/api/v2/team/${teamId}/time_entries/stop`, { method: 'POST', headers: jsonAuth });
      if (!res.ok) { console.error('stopTimer', res.status, await res.text()); return Response.json({ error: 'No running timer / failed to stop' }, { status: 502 }); }
      const data = await res.json();
      return Response.json({ stopped: true, duration: data.data?.duration || null });
    }

    if (action === 'setStatus' || action === 'setPriority') {
      const { taskId, status, priority } = body;
      const payload = action === 'setStatus' ? { status } : { priority };
      const res = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, { method: 'PUT', headers: jsonAuth, body: JSON.stringify(payload) });
      if (!res.ok) { console.error(action, res.status, await res.text()); return Response.json({ error: 'Failed to update task' }, { status: 502 }); }
      return Response.json({ ok: true });
    }

    if (action === 'assign') {
      const { taskId, addAssignees, remAssignees } = body;
      const res = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, {
        method: 'PUT', headers: jsonAuth,
        body: JSON.stringify({ assignees: { add: addAssignees || [], rem: remAssignees || [] } }),
      });
      if (!res.ok) { console.error('assign', res.status, await res.text()); return Response.json({ error: 'Failed to assign' }, { status: 502 }); }
      return Response.json({ ok: true });
    }

    if (action === 'comment') {
      const { taskId, text } = body;
      const res = await fetch(`https://api.clickup.com/api/v2/task/${taskId}/comment`, {
        method: 'POST', headers: jsonAuth, body: JSON.stringify({ comment_text: text, notify_all: true }),
      });
      if (!res.ok) { console.error('comment', res.status, await res.text()); return Response.json({ error: 'Failed to post comment' }, { status: 502 }); }
      return Response.json({ ok: true });
    }

    if (action === 'attach') {
      // Attach a NexBoard export (public file URL) to a ClickUp task as a comment link.
      const { taskId, fileUrl, fileName } = body;
      const text = `📎 NexBoard export: [${fileName || 'canvas'}](${fileUrl})`;
      const res = await fetch(`https://api.clickup.com/api/v2/task/${taskId}/comment`, {
        method: 'POST', headers: jsonAuth, body: JSON.stringify({ comment_text: text, notify_all: true }),
      });
      if (!res.ok) { console.error('attach', res.status, await res.text()); return Response.json({ error: 'Failed to attach' }, { status: 502 }); }
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('clickupActions error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});