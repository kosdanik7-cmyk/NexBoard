const importBackendRequest = async () => (await import('@/api/backend/httpClient')).backendRequest;

function compatEntity(entityName) {
  return {
    async list(sort = '-updated_date', limit = 100) {
      const backendRequest = await importBackendRequest();
      const records = (await backendRequest(`/v1/compat/entities/${entityName}/query`, { method: 'POST', body: JSON.stringify({ filter: {}, sort, limit }) })).records;
      if (entityName === 'UserAsset') return (await import('@/api/backend/assetClient')).assetClient.hydrateUrls(records);
      return records;
    },
    async filter(filter = {}, sort = '-updated_date', limit = 100) {
      const backendRequest = await importBackendRequest();
      const records = (await backendRequest(`/v1/compat/entities/${entityName}/query`, { method: 'POST', body: JSON.stringify({ filter, sort, limit }) })).records;
      if (entityName === 'UserAsset') return (await import('@/api/backend/assetClient')).assetClient.hydrateUrls(records);
      return records;
    },
    async create(data) {
      const backendRequest = await importBackendRequest();
      return (await backendRequest(`/v1/compat/entities/${entityName}`, { method: 'POST', body: JSON.stringify(data) })).record;
    },
    async update(id, patch) {
      const backendRequest = await importBackendRequest();
      return (await backendRequest(`/v1/compat/entities/${entityName}/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })).record;
    },
    async delete(id) {
      const backendRequest = await importBackendRequest();
      return backendRequest(`/v1/compat/entities/${entityName}/${id}`, { method: 'DELETE' });
    },
    subscribe(callback) {
      let channel;
      let active = true;
      import('@/api/backend/supabaseClient').then(({ getSupabase }) => {
        if (!active) return;
        const supabase = getSupabase();
        channel = supabase.channel(`compat:${entityName}:${crypto.randomUUID()}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'app_records', filter: `entity_name=eq.${entityName}` }, (payload) => {
            const row = payload.new || payload.old || {};
            callback({ type: payload.eventType === 'INSERT' ? 'create' : payload.eventType === 'DELETE' ? 'delete' : 'update', id: row.id, data: { id: row.id, ...(row.data || {}) } });
          }).subscribe();
      });
      return () => {
        active = false;
        if (channel) import('@/api/backend/supabaseClient').then(({ getSupabase }) => getSupabase().removeChannel(channel));
      };
    },
  };
}

const parseJsonObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return {}; }
};

function createProjectAdapter() {
  return {
    async list() {
      const [{ projectClient }, { authClient }] = await Promise.all([import('@/api/backend/projectClient'), import('@/api/backend/authClient')]);
      const [result, user] = await Promise.all([projectClient.list(), authClient.getUser()]);
      return (result.projects || []).map((project) => ({
        ...project,
        owner_email: project.owner_id === user?.id ? user.email : '',
        updated_date: project.updated_at,
        created_date: project.created_at,
        is_starred: Boolean(project.settings?.isStarred),
      }));
    },
    async filter(filter = {}) {
      if (filter.id) {
        const { projectClient } = await import('@/api/backend/projectClient');
        try {
          const result = await projectClient.getProject(filter.id);
          return [{ ...result.project, canvas_revision: result.revision, canvas_objects: result.objects }];
        } catch { return []; }
      }
      const projects = await this.list();
      return projects.filter((project) => Object.entries(filter).every(([key, value]) => project[key] === value));
    },
    async create(data) {
      const [{ projectClient }, { authClient }, { syncClient }] = await Promise.all([import('@/api/backend/projectClient'), import('@/api/backend/authClient'), import('@/api/backend/syncClient')]);
      const user = await authClient.getUser();
      const result = await projectClient.createProject({ workspaceId: data.workspace_id || user.default_workspace_id, name: data.name || 'Untitled', description: data.description || '' });
      const objects = parseJsonObject(data.canvas_data)?.objects || [];
      if (objects.length) {
        await syncClient.queueCanvas(result.project.id, [], objects, 0);
        await syncClient.flush(result.project.id);
      }
      return { ...result.project, owner_email: user.email, updated_date: result.project.updated_at, created_date: result.project.created_at };
    },
    async update(id, patch) {
      const { projectClient } = await import('@/api/backend/projectClient');
      if (patch.public_share_enabled != null) {
        const { shareClient } = await import('@/api/backend/shareClient');
        if (patch.public_share_enabled) await shareClient.configure(id, { permission: 'view', protectWithCode: false, expiresAt: null, visitorLimit: null, allowedEmailDomains: [], requestGuestIdentity: false, discloseTitleBeforeAuth: false, allowDownload: false, allowCopy: false, allowPrint: false, presentationOnly: false, contactOwnerMessage: '', portalBranding: {}, reviewSettings: {} });
        else await shareClient.revoke(id);
      }
      const mapped = {
        ...(patch.name ? { name: patch.name } : {}),
        ...(patch.is_starred == null ? {} : { isStarred: patch.is_starred }),
        ...(patch.board_theme ? { boardTheme: parseJsonObject(patch.board_theme) } : {}),
      };
      return Object.keys(mapped).length ? (await projectClient.updateProject(id, mapped)).project : { id, ...patch };
    },
    async delete(id) {
      const { projectClient } = await import('@/api/backend/projectClient');
      return projectClient.deleteProject(id);
    },
    subscribe(callback) {
      let channel;
      let active = true;
      import('@/api/backend/supabaseClient').then(({ getSupabase }) => {
        if (!active) return;
        const supabase = getSupabase();
        channel = supabase.channel(`projects:${crypto.randomUUID()}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => callback({
            type: payload.eventType === 'INSERT' ? 'create' : payload.eventType === 'DELETE' ? 'delete' : 'update',
            id: (payload.new || payload.old)?.id,
            data: payload.new || payload.old,
          })).subscribe();
      });
      return () => {
        active = false;
        if (channel) import('@/api/backend/supabaseClient').then(({ getSupabase }) => getSupabase().removeChannel(channel));
      };
    },
  };
}

function createInvitationAdapter() {
  return {
    async list() {
      const { invitationClient } = await import('@/api/backend/invitationClient');
      return invitationClient.list();
    },
    async filter(filter = {}) {
      const { invitationClient } = await import('@/api/backend/invitationClient');
      const invitations = await invitationClient.list(filter.project_id);
      return invitations.filter((invitation) => Object.entries(filter).every(([key, value]) => invitation[key] === value));
    },
    async create(data) {
      const { invitationClient } = await import('@/api/backend/invitationClient');
      return invitationClient.invite(data.project_id, data.invited_email, data.role || 'Editor', data.message || '');
    },
    async update(id, patch) {
      const { invitationClient } = await import('@/api/backend/invitationClient');
      if (patch.status === 'accepted') return invitationClient.accept(id);
      if (patch.status === 'declined') return invitationClient.decline(id);
      if (patch.status === 'revoked') return invitationClient.revokeById(id);
      return { id, ...patch };
    },
    async delete(id) {
      const { invitationClient } = await import('@/api/backend/invitationClient');
      return invitationClient.revokeById(id);
    },
    subscribe(callback) {
      let channel;
      let active = true;
      import('@/api/backend/supabaseClient').then(({ getSupabase }) => {
        if (!active) return;
        const supabase = getSupabase();
        channel = supabase.channel(`invitations:${crypto.randomUUID()}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'invitations' }, (payload) => callback({
            type: payload.eventType === 'INSERT' ? 'create' : payload.eventType === 'DELETE' ? 'delete' : 'update',
            id: (payload.new || payload.old)?.id,
            data: payload.new || payload.old,
          })).subscribe();
      });
      return () => {
        active = false;
        if (channel) import('@/api/backend/supabaseClient').then(({ getSupabase }) => getSupabase().removeChannel(channel));
      };
    },
  };
}

function createAssetAdapter() {
  const normalize = async (rows) => {
    const { assetClient } = await import('@/api/backend/assetClient');
    return assetClient.hydrateUrls(rows.map((asset) => ({
      ...asset,
      asset_id: asset.id,
      file_name: asset.original_name,
      file_type: asset.mime_type,
      content_hash: asset.sha256,
      file_url: '',
    })));
  };
  return {
    async list(_sort = '-updated_date', limit = 100) {
      const backendRequest = await importBackendRequest();
      return (await normalize((await backendRequest('/v1/assets')).assets || [])).slice(0, limit);
    },
    async filter(filter = {}, sort = '-updated_date', limit = 100) {
      const records = await this.list(sort, 500);
      return records.filter((record) => Object.entries(filter).every(([key, value]) => key === 'owner_email' || record[key] === value)).slice(0, limit);
    },
    async create(data) {
      if (!data.asset_id) throw new Error('A completed NexBoard asset is required.');
      const backendRequest = await importBackendRequest();
      return (await normalize([(await backendRequest(`/v1/assets/${encodeURIComponent(data.asset_id)}`)).asset]))[0];
    },
    async update(id, patch) { return { id, ...patch }; },
    async delete(id) { const backendRequest = await importBackendRequest(); return backendRequest(`/v1/assets/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    subscribe(callback) {
      let channel; let active = true;
      import('@/api/backend/supabaseClient').then(({ getSupabase }) => {
        if (!active) return;
        const supabase = getSupabase();
        channel = supabase.channel(`assets:${crypto.randomUUID()}`).on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, (payload) => callback({ type: payload.eventType.toLowerCase(), id: (payload.new || payload.old)?.id, data: payload.new || payload.old })).subscribe();
      });
      return () => { active = false; if (channel) import('@/api/backend/supabaseClient').then(({ getSupabase }) => getSupabase().removeChannel(channel)); };
    },
  };
}

function createAIUsageAdapter() {
  let lastRecord = null;
  const load = async () => {
    const backendRequest = await importBackendRequest();
    const { usage } = await backendRequest('/v1/ai/usage');
    lastRecord = {
      id: `server:${usage.workspaceId}:${usage.periodStart}`,
      month_key: usage.periodStart.slice(0, 7),
      requests_used: usage.requests,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      reserved_tokens: usage.reservedTokens,
      request_limit: usage.requestLimit,
      token_limit: usage.tokenLimit,
      server_authoritative: true,
    };
    return lastRecord;
  };
  return {
    list: async () => [await load()],
    filter: async (filter = {}) => {
      const record = await load();
      return filter.month_key && filter.month_key !== record.month_key ? [] : [record];
    },
    // Legacy callers used create/update as a client-side counter. The server
    // now reserves and reconciles usage atomically during the AI request, so
    // these adapters intentionally refresh instead of double-counting.
    create: load,
    update: load,
    delete: async () => ({ ok: false, server_authoritative: true }),
    subscribe: () => () => {},
  };
}

async function invokeIndependentFunction(name, payload = {}) {
  const [{ backendRequest, BackendError }, { authClient }] = await Promise.all([import('@/api/backend/httpClient'), import('@/api/backend/authClient')]);
  const user = await authClient.getUser().catch(() => null);
  const workspaceId = payload.workspace_id || payload.workspaceId || user?.default_workspace_id;
  if (name === 'createCheckoutSession') {
    const result = await backendRequest('/v1/billing/checkout', { method: 'POST', body: JSON.stringify({ workspaceId, planId: payload.plan, interval: payload.billingCycle === 'annual' ? 'yearly' : 'monthly', operationId: crypto.randomUUID() }) });
    return { data: result };
  }
  if (name === 'createPortalSession') return { data: await backendRequest('/v1/billing/portal', { method: 'POST', body: JSON.stringify({ workspaceId }) }) };
  if (name === 'cancelSubscription') return { data: await backendRequest('/v1/billing/cancel', { method: 'POST', body: JSON.stringify({ workspaceId }) }) };
  if (name === 'getSubscriptionInfo') {
    const result = await backendRequest(`/v1/billing/subscription?workspaceId=${encodeURIComponent(workspaceId)}`);
    return { data: { ...result, plan: result.plan_id, current_period_end: result.period_end ? Math.floor(Date.parse(result.period_end) / 1000) : null } };
  }
  if (name === 'deleteAccount') return { data: await backendRequest('/v1/account/delete', { method: 'POST', body: JSON.stringify({ confirmation: 'DELETE MY ACCOUNT' }) }) };
  if (name === 'getSharedBoard') return { data: await backendRequest(`/v1/public/shares/${encodeURIComponent(payload.share_id || payload.shareId || '')}`) };
  if (name === 'projectActions') {
    if (payload.action === 'updateTheme') {
      return { data: await backendRequest(`/v1/projects/${encodeURIComponent(payload.project_id)}`, { method: 'PATCH', body: JSON.stringify({ boardTheme: parseJsonObject(payload.board_theme) }) }) };
    }
    if (payload.action === 'updatePublicShare') {
      const { shareClient } = await import('@/api/backend/shareClient');
      return { data: payload.public_share_enabled
        ? await shareClient.configure(payload.project_id, { permission: 'view', protectWithCode: false, expiresAt: null, visitorLimit: null, allowedEmailDomains: [], requestGuestIdentity: false, discloseTitleBeforeAuth: false, allowDownload: false, allowCopy: false, allowPrint: false, presentationOnly: false, contactOwnerMessage: '', portalBranding: {}, reviewSettings: {} })
        : await shareClient.revoke(payload.project_id) };
    }
  }
  const provider = ['driveConfig', 'driveImportFile', 'driveUploadFile'].includes(name) ? 'google_drive' : name === 'executeCode' ? 'code_runner' : name === 'transcribeVoiceNote' ? 'transcription' : null;
  if (provider) throw new BackendError(`${provider.replace('_', ' ')} requires its NexBoard integration provider to be configured.`, { status: 503, code: 'PROVIDER_NOT_CONFIGURED' });
  throw new BackendError(`The migration function '${name}' has no independent backend adapter.`, { status: 501, code: 'FUNCTION_NOT_MIGRATED' });
}

function createIndependentClient() {
  const unavailableConnector = async () => {
    const { BackendError } = await import('@/api/backend/httpClient');
    throw new BackendError('This external connector has not been configured for the independent backend.', { status: 503, code: 'PROVIDER_NOT_CONFIGURED' });
  };
  return {
    entities: new Proxy({}, { get: (_target, name) => name === 'Project' ? createProjectAdapter() : name === 'ProjectInvitation' ? createInvitationAdapter() : name === 'UserAsset' ? createAssetAdapter() : name === 'AIUsage' ? createAIUsageAdapter() : compatEntity(String(name)) }),
    auth: {
      me: async () => (await importBackendRequest())('/v1/me').then((result) => result.user),
      updateMe: async (patch) => (await importBackendRequest())('/v1/me', { method: 'PATCH', body: JSON.stringify({ fullName: patch.full_name || patch.fullName, profileColour: patch.profile_color || patch.profileColour, onboardingCompleted: patch.onboarding_dismissed ?? patch.onboardingCompleted, avatarAssetId: patch.avatar_asset_id ?? patch.avatarAssetId }) }).then((result) => result.user),
      logout: async () => (await import('@/api/backend/supabaseClient')).getSupabase().auth.signOut(),
      isAuthenticated: async () => Boolean((await (await import('@/api/backend/supabaseClient')).getSupabase().auth.getSession()).data.session),
      redirectToLogin: (destination = window.location.href) => { window.location.assign(`/Auth?from=${encodeURIComponent(destination)}`); },
    },
    integrations: {
      Core: {
        UploadFile: async ({ file, purpose }) => {
          const [{ assetClient }, backendRequest] = await Promise.all([import('@/api/backend/assetClient'), importBackendRequest()]);
          const { user } = await backendRequest('/v1/me');
          const projectId = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('id') || '';
          let workspaceId = user.default_workspace_id;
          if (projectId) {
            const project = await backendRequest(`/v1/projects/${encodeURIComponent(projectId)}`).catch(() => null);
            workspaceId = project?.project?.workspace_id || workspaceId;
          }
          const asset = await assetClient.upload(file, { workspaceId, ...(projectId ? { projectId } : {}), ...(purpose ? { purpose } : {}) });
          const access = await assetClient.access(asset.id);
          return { file_url: access.url, asset_id: asset.id, storage_provider: asset.storage_provider || 'supabase' };
        },
        InvokeLLM: async (input = {}) => {
          const backendRequest = await importBackendRequest();
          const result = await backendRequest('/v1/ai/complete', { method: 'POST', body: JSON.stringify({
            prompt: input.prompt,
            responseJsonSchema: input.response_json_schema,
            maxTokens: input.max_tokens || 4096,
            workspaceId: input.workspace_id || input.workspaceId,
            projectId: input.project_id || input.projectId,
            assetIds: input.asset_ids || input.assetIds,
            fileKinds: input.file_kinds || input.fileKinds,
            mode: input.mode || 'act',
          }) });
          return result.response;
        },
        SendEmail: async (input = {}) => {
          const backendRequest = await importBackendRequest();
          return backendRequest('/v1/email/send', { method: 'POST', body: JSON.stringify({ to: input.to, template: input.template || 'admin_alert', variables: input.variables || { subject: input.subject || '', body: input.body || '' }, idempotencyKey: input.idempotency_key }) });
        },
      },
    },
    functions: { invoke: invokeIndependentFunction },
    connectors: { connectAppUser: unavailableConnector },
  };
}

// Historical call sites use this compatibility-shaped object, but every method
// is implemented by NexBoard's own API. No Base44 runtime or network fallback
// exists in production.
/** @type {any} */
export const base44 = createIndependentClient();
