import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const CONNECTOR_ID = '6a43f1d3dfc6faaecea9297b';

// Returns the user's ClickUp workspaces, their spaces, and the lists inside
// each space, so the frontend can let the user pick a destination list.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);
    const auth = { headers: { Authorization: accessToken } };

    const teamsRes = await fetch('https://api.clickup.com/api/v2/team', auth);
    if (!teamsRes.ok) {
      console.error('ClickUp team error', teamsRes.status, await teamsRes.text());
      return Response.json({ error: 'Failed to load ClickUp workspaces' }, { status: 502 });
    }
    const teamsData = await teamsRes.json();
    const teams = teamsData.teams || [];

    const workspaces = [];
    for (const team of teams) {
      const spacesRes = await fetch(`https://api.clickup.com/api/v2/team/${team.id}/space?archived=false`, auth);
      const spacesData = spacesRes.ok ? await spacesRes.json() : { spaces: [] };
      const spaces = [];
      for (const space of (spacesData.spaces || [])) {
        // Folderless lists in the space.
        const listsRes = await fetch(`https://api.clickup.com/api/v2/space/${space.id}/list?archived=false`, auth);
        const listsData = listsRes.ok ? await listsRes.json() : { lists: [] };
        const lists = (listsData.lists || []).map((l) => ({ id: l.id, name: l.name }));
        spaces.push({ id: space.id, name: space.name, lists });
      }
      workspaces.push({ id: team.id, name: team.name, spaces });
    }

    return Response.json({ workspaces });
  } catch (error) {
    console.error('clickupTargets error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});