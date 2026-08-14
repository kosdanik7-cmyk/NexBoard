import { ApiError } from "../utilities/errors.js";

export type CompatRole = "viewer" | "commenter" | "editor" | "admin";
export type CompatAction = "read" | "create" | "update" | "delete";
export type CompatPolicy = {
  read: CompatRole;
  create: CompatRole | null;
  update: CompatRole | null;
  delete: CompatRole | null;
  ownerOnly: boolean;
  mutableFields: ReadonlySet<string>;
  retention: "ephemeral" | "project" | "account" | "system";
};

const fields = (...names: string[]) => new Set(names);
const conversationFields = fields("title", "messages", "message", "last_message", "mode", "archived", "summary", "model", "updated_date");
const contentFields = fields("title", "name", "content", "body", "message", "description", "status", "type", "category", "tags", "metadata", "settings", "object_id", "position", "resolved", "replies", "mentions", "attachments");

export const COMPAT_ENTITY_POLICIES: Readonly<Record<string, CompatPolicy>> = Object.freeze({
  AIAction: { read: "viewer", create: "commenter", update: "commenter", delete: null, ownerOnly: true, mutableFields: fields("action_type", "status", "prompt", "response", "result", "tool", "detail", "affected_object_ids", "error", "conversation_id", "approval_state"), retention: "project" },
  AIConversation: { read: "viewer", create: "commenter", update: "commenter", delete: "commenter", ownerOnly: true, mutableFields: conversationFields, retention: "account" },
  AIMemory: { read: "viewer", create: "commenter", update: "commenter", delete: "commenter", ownerOnly: true, mutableFields: fields("title", "content", "category", "tags", "pinned", "source_object_ids"), retention: "account" },
  AIUsage: { read: "viewer", create: null, update: null, delete: null, ownerOnly: true, mutableFields: fields(), retention: "system" },
  AssetTemplate: { read: "viewer", create: "editor", update: "editor", delete: "editor", ownerOnly: true, mutableFields: fields("name", "description", "category", "thumbnail", "thumbnail_url", "canvas_data", "object_count", "is_public", "tags"), retention: "account" },
  CanvasVersion: { read: "viewer", create: null, update: null, delete: null, ownerOnly: false, mutableFields: fields(), retention: "project" },
  ChatMessage: { read: "viewer", create: "commenter", update: "commenter", delete: "commenter", ownerOnly: true, mutableFields: contentFields, retention: "project" },
  Meeting: { read: "viewer", create: "editor", update: "editor", delete: "editor", ownerOnly: true, mutableFields: fields("title", "status", "agenda", "notes", "started_at", "ended_at", "settings", "participants", "active_frame_id"), retention: "project" },
  MeetingMessage: { read: "viewer", create: "commenter", update: "commenter", delete: "commenter", ownerOnly: true, mutableFields: contentFields, retention: "project" },
  Milestone: { read: "viewer", create: "editor", update: "editor", delete: "editor", ownerOnly: false, mutableFields: fields("name", "title", "description", "status", "due_date", "start_date", "colour", "color", "progress", "owner", "task_ids", "sort_order"), retention: "project" },
  Notification: { read: "viewer", create: null, update: "viewer", delete: "viewer", ownerOnly: true, mutableFields: fields("read", "read_at", "dismissed"), retention: "account" },
  ObjectRelationship: { read: "viewer", create: "editor", update: "editor", delete: "editor", ownerOnly: false, mutableFields: fields("source_id", "target_id", "relationship_type", "label", "metadata"), retention: "project" },
  PdfAnnotation: { read: "viewer", create: "commenter", update: "commenter", delete: "commenter", ownerOnly: true, mutableFields: fields("asset_id", "page", "annotation_type", "data", "colour", "color", "content", "position", "resolved"), retention: "project" },
  PdfDocText: { read: "viewer", create: null, update: null, delete: null, ownerOnly: false, mutableFields: fields(), retention: "project" },
  PdfReadingState: { read: "viewer", create: "viewer", update: "viewer", delete: "viewer", ownerOnly: true, mutableFields: fields("asset_id", "page", "zoom", "state", "scroll_position"), retention: "account" },
  Presence: { read: "viewer", create: "viewer", update: "viewer", delete: "viewer", ownerOnly: true, mutableFields: fields("client_id", "cursor", "selection", "route", "device_category", "status", "last_activity_at", "profile_colour", "profile_color"), retention: "ephemeral" },
  ProjectInvitation: { read: "viewer", create: null, update: null, delete: null, ownerOnly: false, mutableFields: fields(), retention: "system" },
  UserAsset: { read: "viewer", create: "viewer", update: "viewer", delete: "viewer", ownerOnly: true, mutableFields: fields("asset_id", "name", "original_name", "kind", "mime_type", "size", "size_bytes", "url", "thumbnail_url", "status", "storage_category", "content_hash", "metadata"), retention: "account" },
  VoiceNote: { read: "viewer", create: "editor", update: "editor", delete: "editor", ownerOnly: true, mutableFields: fields("object_id", "asset_id", "duration", "duration_seconds", "waveform", "transcript", "transcription_status", "title"), retention: "project" },
});

const SCOPE_FIELDS = new Set(["project_id", "projectId", "workspace_id", "workspaceId"]);
const SERVER_FIELDS = new Set([
  "owner_id", "ownerId", "owner_user_id", "ownerUserId", "owner_email", "ownerEmail", "user_email", "userEmail",
  "creator_id", "creatorId", "created_by", "createdBy", "plan", "plan_id", "planId", "entitlements", "role",
  "guest_access_version", "guestAccessVersion", "access_version", "accessVersion", "share_token", "shareToken",
  "public_share_id", "publicShareId", "token_hash", "tokenHash",
]);

export function compatPolicy(entity: string) {
  const policy = COMPAT_ENTITY_POLICIES[entity];
  if (!policy) throw new ApiError(404, "ENTITY_NOT_SUPPORTED", "This migration entity is not supported.");
  return policy;
}

export function validateCompatMutation(policy: CompatPolicy, action: "create" | "update", data: Record<string, unknown>) {
  const required = policy[action];
  if (!required) throw new ApiError(410, "ENTITY_MUTATION_RETIRED", "This compatibility record is server-managed and can no longer be changed through the generic API.");
  for (const key of Object.keys(data)) {
    if (action === "create" && SCOPE_FIELDS.has(key)) continue;
    if (SERVER_FIELDS.has(key) || SCOPE_FIELDS.has(key)) throw new ApiError(400, "SERVER_FIELD_IMMUTABLE", `${key} is server-managed and cannot be changed.`);
    if (!policy.mutableFields.has(key)) throw new ApiError(400, "COMPAT_FIELD_NOT_ALLOWED", `${key} is not an allowed ${action} field for this record type.`);
  }
}
