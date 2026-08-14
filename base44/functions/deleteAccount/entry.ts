import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import Stripe from 'npm:stripe@14.21.0';

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));

async function deleteWhere(base44, entityName, query) {
  const entity = base44.asServiceRole.entities[entityName];
  const records = await entity.filter(query).catch(() => []);
  for (const record of (records || [])) await entity.delete(record.id).catch(() => {});
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Cancel any active Stripe subscriptions first
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (customers.data.length) {
      const customer = customers.data[0];
      const subs = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 10 });
      for (const sub of subs.data) {
        if (sub.status === 'active' || sub.status === 'trialing') {
          await stripe.subscriptions.cancel(sub.id);
        }
      }
    }

    // Delete all projects owned by the user
    const projects = await base44.asServiceRole.entities.Project.filter({ owner_email: user.email });
    const projectEntities = [
      'AIAction', 'AIConversation', 'AIMemory', 'CanvasVersion', 'ChatMessage',
      'Meeting', 'MeetingMessage', 'Milestone', 'Notification', 'ObjectRelationship',
      'PdfAnnotation', 'PdfDocText', 'PdfReadingState', 'Presence', 'ProjectInvitation', 'VoiceNote',
    ];
    for (const project of (projects || [])) {
      for (const entityName of projectEntities) await deleteWhere(base44, entityName, { project_id: project.id });
      await base44.asServiceRole.entities.Project.delete(project.id);
    }

    // Remove the user's personal records even when they were created inside a
    // board owned by somebody else.
    const personalRecords = [
      ['AIAction', 'user_email'], ['AIConversation', 'user_email'], ['AIMemory', 'user_email'],
      ['AIUsage', 'user_email'], ['AssetTemplate', 'owner_email'], ['CanvasVersion', 'user_email'],
      ['ChatMessage', 'user_email'], ['Meeting', 'host_email'], ['MeetingMessage', 'user_email'],
      ['Milestone', 'owner_email'], ['Notification', 'user_email'], ['ObjectRelationship', 'created_by'],
      ['PdfAnnotation', 'author_email'], ['PdfReadingState', 'user_email'], ['Presence', 'user_email'],
      ['UserAsset', 'owner_email'], ['VoiceNote', 'recorded_by'],
    ];
    for (const [entityName, field] of personalRecords) {
      await deleteWhere(base44, entityName, { [field]: user.email });
    }

    // Remove outstanding invitations sent by or addressed to this account.
    await deleteWhere(base44, 'ProjectInvitation', { owner_email: user.email });
    await deleteWhere(base44, 'ProjectInvitation', { invited_email: user.email });

    // Remove the account from boards it previously collaborated on.
    const collaborated = await base44.asServiceRole.entities.Project.filter({ collaborators: { $in: [user.email] } }).catch(() => []);
    for (const project of (collaborated || [])) {
      let roles = {};
      try { roles = JSON.parse(project.collaborator_roles || '{}'); } catch {}
      delete roles[user.email];
      delete roles[user.email.toLowerCase()];
      await base44.asServiceRole.entities.Project.update(project.id, {
        collaborators: (project.collaborators || []).filter((email) => email.toLowerCase() !== user.email.toLowerCase()),
        invited_pending: (project.invited_pending || []).filter((email) => email.toLowerCase() !== user.email.toLowerCase()),
        collaborator_roles: JSON.stringify(roles),
      }).catch(() => {});
    }

    await base44.asServiceRole.entities.User.delete(user.id).catch(() => {});

    return Response.json({ success: true });
  } catch (error) {
    console.error('Delete account error:', error.message);
    return Response.json({ error: 'Account deletion failed' }, { status: 500 });
  }
});
