import { backendRequest } from './httpClient';

export const invitationClient = {
  preview: (token) => backendRequest(`/v1/public/invitations/${encodeURIComponent(token)}`),
  list: (projectId) => backendRequest(`/v1/invitations${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`).then((result) => result.invitations || []),
  members: (projectId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/members`),
  invite: (projectId, email, role, message = '') => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/invitations`, { method: 'POST', body: JSON.stringify({ email, role: String(role).toLowerCase(), message }) }).then((result) => ({ ...result.invitation, invite_url: result.inviteUrl || null, email_delivery_available: result.emailDeliveryAvailable !== false })),
  resend: (projectId, invitationId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/invitations/${encodeURIComponent(invitationId)}/resend`, { method: 'POST' }),
  accept: (invitationId) => backendRequest(`/v1/invitations/${encodeURIComponent(invitationId)}/accept`, { method: 'POST' }),
  acceptToken: (token) => backendRequest('/v1/invitations/accept', { method: 'POST', body: JSON.stringify({ token }) }),
  decline: (invitationId) => backendRequest(`/v1/invitations/${encodeURIComponent(invitationId)}/decline`, { method: 'POST' }),
  revokeById: (invitationId) => backendRequest(`/v1/invitations/${encodeURIComponent(invitationId)}/revoke`, { method: 'POST' }),
  revoke: (projectId, invitationId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/invitations/${encodeURIComponent(invitationId)}`, { method: 'DELETE' }),
  changeRole: (projectId, userId, role) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, { method: 'PATCH', body: JSON.stringify({ role: String(role).toLowerCase() }) }),
  remove: (projectId, userId) => backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
};
