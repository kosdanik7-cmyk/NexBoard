import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const CONNECTOR_ID = '6a43f1d3dfc6faaecea9297b';

// Map NexBoard status <-> ClickUp status group (ClickUp statuses vary per list,
// so we map onto its "type" buckets: open / custom / closed).
const STATUS_TO_CLICKUP = { todo: 'to do', in_progress: 'in progress', review: 'review', done: 'complete' };
const PRIORITY_TO_CLICKUP = { urgent: 1, high: 2, normal: 3, low: 4 };
const CLICKUP_PRIORITY_TO_NB = { 1: 'urgent', 2: 'high', 3: 'normal', 4: 'low' };

function clickUpStatusToNB(status, type) {
  const s = (status || '').toLowerCase();
  if (type === 'closed' || s.includes('complete') || s.includes('done') || s.includes('closed')) return 'done';
  if (s.includes('review') || s.includes('qa')) return 'review';
  if (s.includes('progress') || s.includes('doing') || s.includes('active')) return 'in_progress';
  return 'todo';
}

// Two-way sync between a NexBoard Milestone and a ClickUp task.
// actions: "push" (create task from milestone), "update" (push milestone edits to
// the mapped task), "pull" (apply remote ClickUp changes to the milestone),
// "pullAll" (poll every synced milestone owned by the user — used by automation).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action, milestoneId, listId } = body;

    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);
    const auth = { headers: { Authorization: accessToken, 'Content-Type': 'application/json' } };

    if (action === 'push') {
      const m = await base44.entities.Milestone.get(milestoneId);
      if (!m) return Response.json({ error: 'Milestone not found' }, { status: 404 });
      const targetList = listId || m.clickup_list_id;
      if (!targetList) return Response.json({ error: 'Missing listId' }, { status: 400 });

      const payload = { name: m.name, description: m.description || '' };
      if (m.due_date) payload.due_date = new Date(m.due_date).getTime();
      if (m.priority) payload.priority = PRIORITY_TO_CLICKUP[m.priority];
      if (m.status) payload.status = STATUS_TO_CLICKUP[m.status];

      const res = await fetch(`https://api.clickup.com/api/v2/list/${targetList}/task`, {
        method: 'POST', headers: auth.headers, body: JSON.stringify(payload),
      });
      if (!res.ok) { console.error('push error', res.status, await res.text()); return Response.json({ error: 'Failed to create ClickUp task' }, { status: 502 }); }
      const task = await res.json();
      const updated = await base44.entities.Milestone.update(milestoneId, {
        clickup_task_id: task.id, clickup_task_url: task.url, clickup_list_id: targetList,
        sync_enabled: true, last_synced_at: new Date().toISOString(), clickup_updated_ms: Number(task.date_updated) || Date.now(),
      });
      return Response.json({ milestone: updated, task: { id: task.id, url: task.url } });
    }

    if (action === 'update') {
      const m = await base44.entities.Milestone.get(milestoneId);
      if (!m?.clickup_task_id) return Response.json({ error: 'Milestone not linked to ClickUp' }, { status: 400 });
      const payload = { name: m.name, description: m.description || '' };
      if (m.due_date) payload.due_date = new Date(m.due_date).getTime();
      if (m.priority) payload.priority = PRIORITY_TO_CLICKUP[m.priority];
      if (m.status) payload.status = STATUS_TO_CLICKUP[m.status];

      const res = await fetch(`https://api.clickup.com/api/v2/task/${m.clickup_task_id}`, {
        method: 'PUT', headers: auth.headers, body: JSON.stringify(payload),
      });
      if (!res.ok) { console.error('update error', res.status, await res.text()); return Response.json({ error: 'Failed to update ClickUp task' }, { status: 502 }); }
      const task = await res.json();
      const updated = await base44.entities.Milestone.update(milestoneId, {
        last_synced_at: new Date().toISOString(), clickup_updated_ms: Number(task.date_updated) || Date.now(),
      });
      return Response.json({ milestone: updated });
    }

    if (action === 'pull' || action === 'pullAll') {
      const milestones = action === 'pull'
        ? [await base44.entities.Milestone.get(milestoneId)].filter(Boolean)
        : await base44.entities.Milestone.filter({ owner_email: user.email, sync_enabled: true });

      const changed = [];
      for (const m of milestones) {
        if (!m.clickup_task_id) continue;
        const res = await fetch(`https://api.clickup.com/api/v2/task/${m.clickup_task_id}`, auth);
        if (!res.ok) { console.error('pull fetch error', m.clickup_task_id, res.status); continue; }
        const task = await res.json();
        const remoteMs = Number(task.date_updated) || 0;
        // Only apply if ClickUp is newer than what we last recorded.
        if (remoteMs <= (m.clickup_updated_ms || 0)) continue;

        const patch = {
          name: task.name,
          description: task.description || m.description,
          status: clickUpStatusToNB(task.status?.status, task.status?.type),
          priority: task.priority ? (CLICKUP_PRIORITY_TO_NB[Number(task.priority.id)] || m.priority) : m.priority,
          due_date: task.due_date ? new Date(Number(task.due_date)).toISOString().slice(0, 10) : m.due_date,
          last_synced_at: new Date().toISOString(),
          clickup_updated_ms: remoteMs,
        };
        const updated = await base44.entities.Milestone.update(m.id, patch);
        changed.push(updated);
      }
      return Response.json({ updated: changed.length, milestones: changed });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('clickupSync error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});