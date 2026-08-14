import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const CONNECTOR_ID = '6a43f1d3dfc6faaecea9297b';

// Creates a ClickUp task in the chosen list from a NexBoard task/milestone.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { listId, name, description, dueDate } = body;
    if (!listId || !name) return Response.json({ error: 'Missing listId or name' }, { status: 400 });

    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);

    const payload = { name, description: description || '' };
    if (dueDate) payload.due_date = new Date(dueDate).getTime();

    const res = await fetch(`https://api.clickup.com/api/v2/list/${listId}/task`, {
      method: 'POST',
      headers: { Authorization: accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error('ClickUp create task error', res.status, await res.text());
      return Response.json({ error: 'Failed to create ClickUp task' }, { status: 502 });
    }
    const task = await res.json();
    return Response.json({ task: { id: task.id, url: task.url, name: task.name } });
  } catch (error) {
    console.error('clickupCreateTask error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});