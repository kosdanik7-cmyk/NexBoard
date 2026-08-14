import type { PoolClient } from "pg";
import type { CanvasOperation } from "@nexboard/contracts";
import { canvasObjectTypeSchema, canvasOperationSchema, operationBatchEnvelopeSchema, uuidSchema } from "@nexboard/contracts";
import { transaction } from "../database/pool.js";
import { requireProjectRole } from "../middleware/permissions.js";
import { ApiError } from "../utilities/errors.js";
import { detectUnsafeConflict, type RecordedOperation } from "./conflicts.js";
import { broadcastCommittedOperations } from "./realtime.js";
import { referencedAssetIds } from "../storage/assetReferences.js";
import { recycleRetentionDays } from "../storage/retention.js";

export { referencedAssetIds } from "../storage/assetReferences.js";

const COMMON_KEYS: Record<string, string> = {
  type: "type", x: "x", y: "y", width: "width", w: "width", height: "height", h: "height",
  rotation: "rotation", zIndex: "z_index", z_index: "z_index", parentId: "parent_id", parent_id: "parent_id",
  locked: "locked", hidden: "hidden",
};
const CORE_FIELDS = new Set(["id", "type", "x", "y", "w", "h", "width", "height"]);

type PreparedOperation = {
  operationId: string;
  operation?: CanvasOperation;
  rejection?: { code: string; message: string; path?: Array<string | number> };
};

const preparedRejectionStatus = (item: PreparedOperation) => item.rejection?.code === "DEPENDENCY_REJECTED" ? "dependency_rejected" : "rejected";

export function prepareOperationBatch(projectId: string, rawBody: unknown) {
  const envelope = operationBatchEnvelopeSchema.parse(rawBody);
  const seenOperationIds = new Set<string>();
  const seenSequences = new Set<string>();
  const dependencyRejectedObjectIds = new Set<string>();
  const prepared: PreparedOperation[] = [];

  for (const [index, candidate] of envelope.operations.entries()) {
    const raw = candidate && typeof candidate === "object" ? candidate as Record<string, unknown> : {};
    const operationIdResult = uuidSchema.safeParse(raw.operationId);
    if (!operationIdResult.success) throw new ApiError(400, "OPERATION_ID_INVALID", `Operation ${index + 1} needs a valid operation ID.`);
    const operationId = operationIdResult.data;
    if (seenOperationIds.has(operationId)) throw new ApiError(400, "OPERATION_BATCH_DUPLICATE", "Operation IDs must be unique within a batch.");
    seenOperationIds.add(operationId);

    const parsed = canvasOperationSchema.safeParse(candidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      prepared.push({ operationId, rejection: { code: "OPERATION_CONTRACT_INVALID", message: issue?.message || "The operation payload is invalid.", path: ["operations", index, ...(issue?.path || [])] } });
      if (["object.create", "object.restore"].includes(String(raw.operationType)) && typeof raw.objectId === "string") dependencyRejectedObjectIds.add(raw.objectId);
      continue;
    }
    const operation = parsed.data;
    const sequenceKey = `${operation.clientId}:${operation.clientSequence}`;
    if (seenSequences.has(sequenceKey)) throw new ApiError(400, "OPERATION_BATCH_DUPLICATE", "Client sequences must be unique within a batch.");
    seenSequences.add(sequenceKey);
    if (operation.projectId !== projectId) {
      prepared.push({ operationId, rejection: { code: "OPERATION_PROJECT_MISMATCH", message: "The operation does not match the project in the request path.", path: ["operations", index, "projectId"] } });
      if (["object.create", "object.restore"].includes(operation.operationType) && operation.objectId) dependencyRejectedObjectIds.add(operation.objectId);
      continue;
    }
    if (operation.objectId && dependencyRejectedObjectIds.has(operation.objectId)) {
      prepared.push({ operationId, rejection: { code: "DEPENDENCY_REJECTED", message: "An earlier create or restore for this object was rejected.", path: ["operations", index, "objectId"] } });
      continue;
    }
    prepared.push({ operationId, operation });
  }

  return {
    prepared,
    operations: prepared.flatMap((item) => item.operation ? [item.operation] : []),
    minimumRole: prepared.every((item) => item.operation?.operationType.startsWith("comment.")) ? "commenter" as const : "editor" as const,
  };
}

type ObjectRow = {
  id: string; type: string; x: number; y: number; width: number; height: number; rotation: number; z_index: number;
  parent_id: string | null; locked: boolean; hidden: boolean; private_to_user_id: string | null; data: Record<string, unknown>; deleted_at: string | null; purge_after: string | null;
};

function payloadRecord(operation: CanvasOperation) {
  return operation.payload as Record<string, unknown>;
}

function objectPatch(operation: CanvasOperation) {
  const payload = payloadRecord(operation);
  const raw = (payload.patch || payload.object || payload) as Record<string, unknown>;
  const common: Record<string, unknown> = {};
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (["id", "projectId", "project_id", "_sync", "objectVersion"].includes(key)) continue;
    const column = COMMON_KEYS[key];
    if (column) common[column] = value;
    else data[key] = value;
  }
  if (operation.operationType === "object.lock") common.locked = true;
  if (operation.operationType === "object.unlock") common.locked = false;
  return { common, data, raw, remove: Array.isArray(payload.remove) ? payload.remove as string[] : [] };
}

function frontendState(row: ObjectRow) {
  return { id: row.id, type: row.type, x: Number(row.x), y: Number(row.y), w: Number(row.width), h: Number(row.height), rotation: Number(row.rotation), zIndex: Number(row.z_index), parentId: row.parent_id, locked: row.locked, hidden: row.hidden, hiddenFromOthers: Boolean(row.private_to_user_id), ...row.data };
}

function sameValue(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function assertCanvasObjectType(value: unknown) {
  const parsed = canvasObjectTypeSchema.safeParse(value);
  if (!parsed.success) throw new ApiError(400, "OBJECT_TYPE_INVALID", "The canvas object type is not supported.");
  return parsed.data;
}

export function validateProjectPlanData(value: Record<string, unknown>) {
  const raw = Array.isArray(value.projectPlanItems) ? value.projectPlanItems : Array.isArray(value.roadmapItems) ? value.roadmapItems : null;
  if (!raw) return;
  if (raw.length > 5000) throw new ApiError(400, "PROJECT_PLAN_TOO_LARGE", "A Project Plan can contain at most 5,000 items.");
  const items = raw.map((candidate, index) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) throw new ApiError(400, "PROJECT_PLAN_ITEM_INVALID", `Project Plan item ${index + 1} is invalid.`);
    const item = candidate as Record<string, unknown>;
    const id = String(item.id || "");
    if (!id || id.length > 200) throw new ApiError(400, "PROJECT_PLAN_ITEM_ID_INVALID", `Project Plan item ${index + 1} needs a valid ID.`);
    if (!["phase", "task", "milestone"].includes(String(item.type || "task"))) throw new ApiError(400, "PROJECT_PLAN_ITEM_TYPE_INVALID", "Project Plan item type is invalid.");
    const progress = Number(item.progress || 0);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) throw new ApiError(400, "PROJECT_PLAN_PROGRESS_INVALID", "Project Plan progress must be between 0 and 100.");
    const dependencyIds = Array.isArray(item.dependencyIds) ? item.dependencyIds.map(String) : [];
    if (dependencyIds.length > 500 || dependencyIds.includes(id)) throw new ApiError(409, "PROJECT_PLAN_DEPENDENCY_INVALID", "A Project Plan item cannot depend on itself or more than 500 items.");
    const start = String(item.startDate || item.milestoneDate || ""); const end = String(item.endDate || item.milestoneDate || "");
    if ((start && Number.isNaN(Date.parse(start))) || (end && Number.isNaN(Date.parse(end))) || (start && end && Date.parse(start) > Date.parse(end))) throw new ApiError(409, "PROJECT_PLAN_DATE_INVALID", "Project Plan dates are invalid or reversed.");
    return { id, parentId: item.parentId == null ? null : String(item.parentId), dependencyIds };
  });
  const ids = new Set(items.map((item) => item.id));
  if (ids.size !== items.length) throw new ApiError(409, "PROJECT_PLAN_DUPLICATE_ID", "Project Plan item IDs must be unique.");
  for (const item of items) {
    if (item.parentId && !ids.has(item.parentId)) throw new ApiError(409, "PROJECT_PLAN_PARENT_MISSING", "A Project Plan parent is missing.");
    if (item.dependencyIds.some((id) => !ids.has(id))) throw new ApiError(409, "PROJECT_PLAN_DEPENDENCY_MISSING", "A Project Plan dependency is missing.");
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  const assertAcyclic = (edges: (item: typeof items[number]) => string[], code: string) => {
    const visiting = new Set<string>(); const visited = new Set<string>();
    const visit = (id: string) => { if (visiting.has(id)) throw new ApiError(409, code, "Project Plan relationships cannot contain cycles."); if (visited.has(id)) return; visiting.add(id); for (const next of edges(byId.get(id)!)) visit(next); visiting.delete(id); visited.add(id); };
    items.forEach((item) => visit(item.id));
  };
  assertAcyclic((item) => item.parentId ? [item.parentId] : [], "PROJECT_PLAN_PARENT_CYCLE");
  assertAcyclic((item) => item.dependencyIds, "PROJECT_PLAN_DEPENDENCY_CYCLE");
}

async function assertValidParent(client: PoolClient, projectId: string, objectId: string, parentId: unknown) {
  if (parentId == null) return;
  if (typeof parentId !== "string" || parentId === objectId) throw new ApiError(409, "OBJECT_PARENT_INVALID", "An object cannot be its own parent.");
  const parent = await client.query<{ id: string }>(`select id from canvas_objects where project_id=$1 and id=$2 and deleted_at is null`, [projectId, parentId]);
  if (!parent.rowCount) throw new ApiError(409, "OBJECT_PARENT_MISSING", "The selected parent object is unavailable.");
  const cycle = await client.query(
    `with recursive ancestors as (
       select id,parent_id from canvas_objects where project_id=$1 and id=$2 and deleted_at is null
       union all select o.id,o.parent_id from canvas_objects o join ancestors a on o.id=a.parent_id where o.project_id=$1 and o.deleted_at is null
     ) select 1 from ancestors where id=$3 limit 1`, [projectId, parentId, objectId],
  );
  if (cycle.rowCount) throw new ApiError(409, "OBJECT_GROUP_CYCLE", "That parent relationship would create a grouping cycle.");
}

async function assertAssetAccess(client: PoolClient, projectId: string, value: unknown) {
  const assetIds = [...referencedAssetIds(value)];
  if (!assetIds.length) return;
  const valid = await client.query<{ id: string }>(
    `select a.id from assets a join projects p on p.id=$1 where a.id=any($2::uuid[]) and a.workspace_id=p.workspace_id and a.deleted_at is null and a.status='ready'`,
    [projectId, assetIds],
  );
  if (valid.rowCount !== assetIds.length) throw new ApiError(403, "OBJECT_ASSET_ACCESS_DENIED", "One or more object files are unavailable in this workspace.");
}

async function refreshAssetReferences(client: PoolClient, projectId: string, objectId: string) {
  const object = await client.query<{ data: Record<string, unknown> }>(`select data from canvas_objects where project_id=$1 and id=$2 and deleted_at is null`, [projectId, objectId]);
  const assetIds = [...referencedAssetIds(object.rows[0]?.data || {})];
  if (!assetIds.length) {
    await client.query(`delete from asset_references where project_id=$1 and object_id=$2`, [projectId, objectId]);
    return;
  }
  await client.query(`delete from asset_references where project_id=$1 and object_id=$2 and not(asset_id=any($3::uuid[]))`, [projectId, objectId, assetIds]);
  await client.query(
    `insert into asset_references(asset_id,project_id,object_id,reference_type)
     select a.id,$1,$2,'canvas_object' from assets a join projects p on p.id=$1
     where a.id=any($3::uuid[]) and a.workspace_id=p.workspace_id and a.deleted_at is null
     on conflict do nothing`, [projectId, objectId, assetIds],
  );
}

async function currentObject(client: PoolClient, projectId: string, objectId: string) {
  const result = await client.query<ObjectRow>(
    `select id,type,x,y,width,height,rotation,z_index,parent_id,locked,hidden,private_to_user_id,data,deleted_at,purge_after from canvas_objects where project_id=$1 and id=$2 for update`,
    [projectId, objectId],
  );
  return result.rows[0] || null;
}

async function tagOperationVisibility(client: PoolClient, operationId: string, projectId: string, objectId: string | null | undefined, operationType = "") {
  if (!objectId) return null;
  const result = operationType.startsWith("comment.")
    ? await client.query<{ private_to_user_id: string | null }>(`select visibility_user_id private_to_user_id from project_comments where project_id=$1 and id=$2::uuid`, [projectId, objectId])
    : await client.query<{ private_to_user_id: string | null }>(`select private_to_user_id from canvas_objects where project_id=$1 and id=$2`, [projectId, objectId]);
  const visibilityUserId = result.rows[0]?.private_to_user_id || null;
  await client.query(`update project_operations set visibility_user_id=$2 where operation_id=$1`, [operationId, visibilityUserId]);
  return visibilityUserId;
}

async function applyCommentOperation(client: PoolClient, projectId: string, actorId: string, operation: CanvasOperation): Promise<"applied" | "no_op"> {
  const payload = payloadRecord(operation);
  if (operation.operationType === "comment.create") {
    const result = await client.query(
      `insert into project_comments(id,project_id,author_id,object_id,body,position,resolved,visibility_user_id)
       select $1::uuid,$2,$3,$4,$5,$6::jsonb,false,o.private_to_user_id
       from (select null::uuid private_to_user_id where $4::text is null union all select private_to_user_id from canvas_objects where project_id=$2 and id=$4 and deleted_at is null and (private_to_user_id is null or private_to_user_id=$3)) o
       on conflict(id) do nothing returning id`,
      [operation.objectId, projectId, actorId, payload.objectId || null, String(payload.body || "").slice(0, 10_000), JSON.stringify(payload.position || {})],
    );
    return result.rowCount ? "applied" : "no_op";
  }
  if (operation.operationType === "comment.update") {
    const result = await client.query(
      `update project_comments set body=coalesce($4,body),resolved=coalesce($5,resolved),updated_at=now()
       where id=$1::uuid and project_id=$2 and author_id=$3 and deleted_at is null and (visibility_user_id is null or visibility_user_id=$3)
       and (body is distinct from coalesce($4,body) or resolved is distinct from coalesce($5,resolved)) returning id`,
      [operation.objectId, projectId, actorId, payload.body == null ? null : String(payload.body).slice(0, 10_000), payload.resolved ?? null],
    );
    return result.rowCount ? "applied" : "no_op";
  }
  const result = await client.query(`update project_comments set deleted_at=now(),updated_at=now() where id=$1::uuid and project_id=$2 and author_id=$3 and deleted_at is null and (visibility_user_id is null or visibility_user_id=$3) returning id`, [operation.objectId, projectId, actorId]);
  return result.rowCount ? "applied" : "no_op";
}

async function applyObjectOperation(client: PoolClient, projectId: string, actorId: string, revision: number, operation: CanvasOperation): Promise<"applied" | "no_op"> {
  if (operation.operationType.startsWith("comment.")) return applyCommentOperation(client, projectId, actorId, operation);
  if (operation.operationType === "project.settings.update") {
    const payload = payloadRecord(operation);
    const project = await client.query<{ settings: Record<string, unknown> }>(`select settings from projects where id=$1 for update`, [projectId]);
    const current = project.rows[0]?.settings || {};
    if (Object.entries(payload).every(([key, value]) => sameValue(current[key], value))) return "no_op";
    await client.query(`update projects set settings=settings||$2::jsonb,updated_at=now() where id=$1`, [projectId, JSON.stringify(payload)]);
    return "applied";
  }

  const objectId = operation.objectId as string;
  const existing = await currentObject(client, projectId, objectId);
  if (operation.operationType === "object.create") {
    if (existing) throw new ApiError(409, "OBJECT_ALREADY_EXISTS", "Create cannot replace an existing or recycled object. Use restore explicitly.");
    const { common, data, raw } = objectPatch(operation);
    if (raw.id != null && raw.id !== objectId) throw new ApiError(409, "OBJECT_ID_MISMATCH", "The payload object ID does not match the operation object ID.");
    assertCanvasObjectType(common.type || raw.type);
    if ((common.type || raw.type) === "timeline") validateProjectPlanData(data);
    await assertValidParent(client, projectId, objectId, common.parent_id);
    await assertAssetAccess(client, projectId, raw);
    await client.query(
      `insert into canvas_objects(id,project_id,type,x,y,width,height,rotation,z_index,parent_id,locked,hidden,data,object_version,created_by,updated_by,private_to_user_id)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$15,$16)`,
      [objectId, projectId, common.type, common.x ?? 0, common.y ?? 0, common.width ?? 100, common.height ?? 100, common.rotation ?? 0, common.z_index ?? 0, common.parent_id ?? null, common.locked ?? false, common.hidden ?? false, JSON.stringify(Object.fromEntries(Object.entries(data).filter(([key]) => key !== "hiddenFromOthers"))), revision, actorId, raw.hiddenFromOthers === true ? actorId : null],
    );
    await refreshAssetReferences(client, projectId, objectId);
    return "applied";
  }
  if (operation.operationType === "object.restore") {
    if (!existing?.deleted_at) throw new ApiError(409, "OBJECT_NOT_RECYCLED", "Only a recycled object can be restored.");
    if (existing.purge_after && new Date(existing.purge_after).getTime() <= Date.now()) throw new ApiError(410, "OBJECT_RETENTION_EXPIRED", "This object's recycle retention window has expired.");
    const { common, data, raw } = objectPatch(operation);
    if (raw.id != null && raw.id !== objectId) throw new ApiError(409, "OBJECT_ID_MISMATCH", "The payload object ID does not match the operation object ID.");
    assertCanvasObjectType(common.type || raw.type);
    if ((common.type || raw.type) === "timeline") validateProjectPlanData(data);
    await assertValidParent(client, projectId, objectId, common.parent_id);
    await assertAssetAccess(client, projectId, raw);
    await client.query(
      `update canvas_objects set type=$3,x=$4,y=$5,width=$6,height=$7,rotation=$8,z_index=$9,parent_id=$10,locked=$11,hidden=$12,data=$13::jsonb,
       object_version=$14,updated_by=$15,updated_at=now(),deleted_at=null,deleted_by=null,purge_after=null,private_to_user_id=$16 where project_id=$1 and id=$2`,
      [projectId, objectId, common.type, common.x ?? 0, common.y ?? 0, common.width ?? 100, common.height ?? 100, common.rotation ?? 0, common.z_index ?? 0, common.parent_id ?? null, common.locked ?? false, common.hidden ?? false, JSON.stringify(Object.fromEntries(Object.entries(data).filter(([key]) => key !== "hiddenFromOthers"))), revision, actorId, raw.hiddenFromOthers === true ? actorId : null],
    );
    await refreshAssetReferences(client, projectId, objectId);
    return "applied";
  }
  if (!existing || existing.deleted_at) throw new ApiError(409, "OBJECT_NOT_AVAILABLE", "The object was deleted or is no longer available.", { objectId });
  if (existing.locked && operation.operationType !== "object.unlock") throw new ApiError(423, "OBJECT_LOCKED", "Unlock this object before changing it.", { objectId });

  if (operation.operationType === "object.delete") {
    const workspace = await client.query<{ workspace_id: string }>(`select workspace_id from projects where id=$1`, [projectId]);
    const retentionDays = await recycleRetentionDays(workspace.rows[0]!.workspace_id, client);
    await client.query(
      `update canvas_objects set deleted_at=now(),deleted_by=$4,purge_after=now()+($5::text||' days')::interval,object_version=$3,updated_by=$4,updated_at=now() where project_id=$1 and id=$2`,
      [projectId, objectId, revision, actorId, retentionDays],
    );
    await client.query(`delete from asset_references where project_id=$1 and object_id=$2`, [projectId, objectId]);
    return "applied";
  }

  if (operation.operationType === "object.group" || operation.operationType === "object.ungroup") {
    if (existing.type !== "group") throw new ApiError(409, "GROUP_OBJECT_REQUIRED", "Grouping operations require a group object.");
    const requested = payloadRecord(operation).childIds;
    const childIds = Array.isArray(requested) ? requested.map(String) : Array.isArray(existing.data.childIds) ? existing.data.childIds.map(String) : [];
    if (childIds.includes(objectId)) throw new ApiError(409, "OBJECT_GROUP_CYCLE", "A group cannot contain itself.");
    const children = childIds.length ? await client.query<{ id: string; locked: boolean; private_to_user_id: string | null }>(`select id,locked,private_to_user_id from canvas_objects where project_id=$1 and id=any($2::text[]) and deleted_at is null for update`, [projectId, childIds]) : { rows: [], rowCount: 0 };
    if (children.rows.length !== childIds.length) throw new ApiError(409, "GROUP_CHILD_MISSING", "One or more grouped objects are unavailable.");
    if (children.rows.some((child) => child.locked)) throw new ApiError(423, "OBJECT_LOCKED", "Unlock every selected object before grouping it.");
    if (children.rows.some((child) => child.private_to_user_id !== existing.private_to_user_id)) throw new ApiError(409, "GROUP_VISIBILITY_MISMATCH", "Public and private objects cannot be mixed in one group.");
    if (operation.operationType === "object.group") {
      for (const childId of childIds) await assertValidParent(client, projectId, childId, objectId);
      await client.query(`update canvas_objects set parent_id=$3,object_version=$4,updated_by=$5,updated_at=now() where project_id=$1 and id=any($2::text[])`, [projectId, childIds, objectId, revision, actorId]);
      await client.query(`update canvas_objects set data=jsonb_set(data,'{childIds}',$3::jsonb,true),object_version=$4,updated_by=$5,updated_at=now() where project_id=$1 and id=$2`, [projectId, objectId, JSON.stringify(childIds), revision, actorId]);
    } else {
      await client.query(`update canvas_objects set parent_id=null,object_version=$4,updated_by=$5,updated_at=now() where project_id=$1 and id=any($2::text[]) and parent_id=$3`, [projectId, childIds, objectId, revision, actorId]);
      await client.query(`update canvas_objects set data=data-'childIds',object_version=$3,updated_by=$4,updated_at=now() where project_id=$1 and id=$2`, [projectId, objectId, revision, actorId]);
    }
    return childIds.length ? "applied" : "no_op";
  }

  if (operation.operationType === "object.group.translate") {
    if (existing.type !== "group") throw new ApiError(409, "GROUP_OBJECT_REQUIRED", "Group translation requires a group object.");
    const payload = payloadRecord(operation);
    const childIds = Array.isArray(payload.childIds) ? [...new Set(payload.childIds.map(String))] : [];
    const canonicalChildIds = Array.isArray(existing.data.childIds) ? [...new Set(existing.data.childIds.map(String))] : [];
    if (!sameValue([...childIds].sort(), [...canonicalChildIds].sort())) throw new ApiError(409, "GROUP_MEMBERSHIP_CHANGED", "The group membership changed before the move could be applied.");
    const dx = Number(payload.dx); const dy = Number(payload.dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) throw new ApiError(400, "GROUP_TRANSLATION_INVALID", "The group translation is invalid.");
    const children = await client.query<{ id: string; locked: boolean; parent_id: string | null; private_to_user_id: string | null }>(
      `select id,locked,parent_id,private_to_user_id from canvas_objects where project_id=$1 and id=any($2::text[]) and deleted_at is null for update`,
      [projectId, childIds],
    );
    if (children.rows.length !== childIds.length || children.rows.some((child) => child.parent_id !== objectId)) throw new ApiError(409, "GROUP_MEMBERSHIP_CHANGED", "One or more objects are no longer in this group.");
    if (children.rows.some((child) => child.locked)) throw new ApiError(423, "OBJECT_LOCKED", "Unlock every object in the group before moving it.");
    if (children.rows.some((child) => child.private_to_user_id !== existing.private_to_user_id)) throw new ApiError(409, "GROUP_VISIBILITY_MISMATCH", "The group contains objects with incompatible visibility.");
    await client.query(
      `update canvas_objects set x=x+$3,y=y+$4,object_version=$5,updated_by=$6,updated_at=now()
       where project_id=$1 and (id=$2 or id=any($7::text[]))`,
      [projectId, objectId, dx, dy, revision, actorId, childIds],
    );
    return "applied";
  }

  const { common, data, remove } = objectPatch(operation);
  const privacyChange = Object.prototype.hasOwnProperty.call(data, "hiddenFromOthers") ? Boolean(data.hiddenFromOthers) : undefined;
  delete data.hiddenFromOthers;
  if (privacyChange === false && existing.private_to_user_id && existing.private_to_user_id !== actorId) throw new ApiError(403, "PRIVATE_OBJECT_OWNER_REQUIRED", "Only the person who hid this object can show it to collaborators.");
  if (common.type != null) assertCanvasObjectType(common.type);
  if (common.parent_id !== undefined) await assertValidParent(client, projectId, objectId, common.parent_id);
  if (remove.some((field) => CORE_FIELDS.has(field) || COMMON_KEYS[field])) throw new ApiError(400, "OBJECT_CORE_FIELD_REMOVAL", "Core object fields cannot be removed.");
  const nextData = { ...existing.data, ...data };
  remove.forEach((field) => { delete nextData[field]; });
  if ((common.type || existing.type) === "timeline") validateProjectPlanData(nextData);
  await assertAssetAccess(client, projectId, nextData);
  const current = frontendState(existing) as Record<string, unknown>;
  const prospective: Record<string, unknown> = { ...current, ...Object.fromEntries(Object.entries(common).map(([column, value]) => [column === "z_index" ? "zIndex" : column === "parent_id" ? "parentId" : column === "width" ? "w" : column === "height" ? "h" : column, value])), ...data };
  if (privacyChange !== undefined) prospective.hiddenFromOthers = privacyChange;
  remove.forEach((field) => { delete prospective[field]; });
  if (sameValue(current, prospective)) return "no_op";

  const sets: string[] = [];
  const values: unknown[] = [projectId, objectId];
  for (const [column, value] of Object.entries(common)) { values.push(value); sets.push(`${column}=$${values.length}`); }
  if (Object.keys(data).length) { values.push(JSON.stringify(data)); sets.push(`data=data||$${values.length}::jsonb`); }
  if (remove.length) { values.push(remove); sets.push(`data=data-$${values.length}::text[]`); }
  if (privacyChange !== undefined) { values.push(privacyChange ? actorId : null); sets.push(`private_to_user_id=$${values.length}`); }
  values.push(revision, actorId);
  sets.push(`object_version=$${values.length - 1}`, `updated_by=$${values.length}`, "updated_at=now()");
  await client.query(`update canvas_objects set ${sets.join(",")} where project_id=$1 and id=$2`, values);
  if (privacyChange !== undefined) await client.query(`update project_comments set visibility_user_id=$3,updated_at=now() where project_id=$1 and object_id=$2 and deleted_at is null`, [projectId, objectId, privacyChange ? actorId : null]);
  await refreshAssetReferences(client, projectId, objectId);
  return "applied";
}

export async function commitOperations(projectId: string, actorId: string, rawBody: unknown) {
  const pending = prepareOperationBatch(projectId, rawBody);
  const batch = { operations: pending.operations };
  if (!batch.operations.length) {
    const revision = await transaction(async (client) => {
      await requireProjectRole(projectId, actorId, pending.minimumRole, client);
      const project = await client.query<{ revision: number }>(`select revision from projects where id=$1 and deleted_at is null`, [projectId]);
      if (!project.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
      return Number(project.rows[0].revision);
    });
    return {
      projectId,
      revision,
      acknowledgements: pending.prepared.map((item) => ({ operationId: item.operationId, status: preparedRejectionStatus(item), resultRevision: revision, rejection: item.rejection })),
      applied: [],
      remoteOperations: [],
    };
  }
  const committed = await transaction(async (client) => {
    await requireProjectRole(projectId, actorId, pending.minimumRole, client);
    const locked = await client.query<{ revision: number }>(`select revision from projects where id=$1 and deleted_at is null for update`, [projectId]);
    if (!locked.rows[0]) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    let revision = Number(locked.rows[0].revision);
    const startingRevision = revision;
    const acknowledgements: Array<Record<string, unknown>> = [];
    const applied: Array<Record<string, unknown>> = [];
    const atomicGroupIds = new Set(batch.operations.filter((operation) => ["object.group", "object.ungroup", "object.group.translate"].includes(operation.operationType)).map((operation) => operation.objectId));
    const minimumBase = Math.min(...batch.operations.map((operation) => operation.baseRevision));
    const objectIds = [...new Set(batch.operations.flatMap((operation) => [
      operation.objectId,
      ...(operation.operationType === "object.group.translate" && Array.isArray(operation.payload.childIds) ? operation.payload.childIds.map(String) : []),
    ]).filter((id): id is string => Boolean(id)))];
    const includesProjectSettings = batch.operations.some((operation) => operation.operationType === "project.settings.update");
    const remoteResult = await client.query<RecordedOperation & { operation_id: string; actor_id: string; client_id: string; client_sequence: number; created_at: string; visibility_user_id: string | null }>(
      `select operation_id,actor_id,client_id,client_sequence,operation_type,object_id,payload,result_revision,created_at,visibility_user_id
       from project_operations where project_id=$1 and result_revision>$2 and status='applied'
       and (visibility_user_id is null or visibility_user_id=$5)
       and (object_id=any($3::text[]) or ($4::boolean and object_id is null and operation_type='project.settings.update')) order by result_revision`,
      [projectId, minimumBase, objectIds, includesProjectSettings, actorId],
    );
    const duplicateResult = await client.query<{ operation_id: string; project_id: string; actor_id: string; client_id: string; client_sequence: number; result_revision: number; status: string; payload: Record<string, unknown> }>(
      `select operation_id,project_id,actor_id,client_id,client_sequence,result_revision,status,payload from project_operations
       where operation_id=any($1::uuid[]) or (project_id=$2 and (client_id,client_sequence) in
         (select client_id,client_sequence from jsonb_to_recordset($3::jsonb) as incoming(client_id text,client_sequence bigint)))`,
      [batch.operations.map((operation) => operation.operationId), projectId, JSON.stringify(batch.operations.map((operation) => ({ client_id: operation.clientId, client_sequence: operation.clientSequence })))],
    );
    const duplicateById = new Map(duplicateResult.rows.map((row) => [row.operation_id, row]));
    const duplicateBySequence = new Map(duplicateResult.rows.map((row) => [`${row.client_id}:${row.client_sequence}`, row]));
    for (const operation of [...batch.operations].sort((left, right) => left.clientSequence - right.clientSequence)) {
      const duplicate = duplicateById.get(operation.operationId) || duplicateBySequence.get(`${operation.clientId}:${operation.clientSequence}`);
      if (duplicate) {
        const row = duplicate;
        const sameOperation = row.operation_id === operation.operationId && row.project_id === projectId && row.actor_id === actorId && row.client_id === operation.clientId && Number(row.client_sequence) === operation.clientSequence;
        if (!sameOperation) throw new ApiError(409, "OPERATION_ID_REUSED", "An operation ID or client sequence was already used for a different operation.");
        acknowledgements.push({ operationId: operation.operationId, status: row.status === "applied" ? "duplicate" : row.status, resultRevision: Number(row.result_revision), ...(row.payload?.conflict ? { conflict: row.payload.conflict } : {}), ...(row.payload?.rejection ? { rejection: row.payload.rejection } : {}) });
        continue;
      }
      if (operation.baseRevision > revision) throw new ApiError(409, "REVISION_AHEAD", "The client revision is ahead of the server revision.");
      const remote = remoteResult.rows.filter((item) => item.result_revision > operation.baseRevision);
      if (operation.operationType === "object.group.translate") {
        const translatedIds = new Set([operation.objectId, ...operation.payload.childIds.map(String)]);
        const related = remote.find((item) => item.object_id && translatedIds.has(item.object_id));
        if (related) throw new ApiError(409, "ATOMIC_GROUP_CONFLICT", "The group or one of its objects changed on another device. Refresh and try again.", { remoteRevision: related.result_revision, remoteOperation: related });
      }
      const conflict = detectUnsafeConflict(operation, remote);
      if (conflict) {
        if (operation.objectId && atomicGroupIds.has(operation.objectId)) throw new ApiError(409, "ATOMIC_GROUP_CONFLICT", "The group changed on another device. Refresh and try again.", conflict);
        await client.query(
          `insert into project_operations(operation_id,project_id,actor_id,client_id,client_sequence,base_revision,result_revision,operation_type,object_id,payload,status,applied_at)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'conflict',now())`,
          [operation.operationId, projectId, actorId, operation.clientId, operation.clientSequence, operation.baseRevision, revision, operation.operationType, operation.objectId || null, JSON.stringify({ ...payloadRecord(operation), conflict })],
        );
        await tagOperationVisibility(client, operation.operationId, projectId, operation.objectId, operation.operationType);
        acknowledgements.push({ operationId: operation.operationId, status: "conflict", resultRevision: revision, conflict });
        continue;
      }
      await client.query("savepoint canvas_operation");
      try {
        const result = await applyObjectOperation(client, projectId, actorId, revision + 1, operation);
        if (result === "no_op") {
          await client.query(`insert into project_operations(operation_id,project_id,actor_id,client_id,client_sequence,base_revision,result_revision,operation_type,object_id,payload,status,applied_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'no_op',now())`, [operation.operationId, projectId, actorId, operation.clientId, operation.clientSequence, operation.baseRevision, revision, operation.operationType, operation.objectId || null, JSON.stringify(payloadRecord(operation))]);
          await tagOperationVisibility(client, operation.operationId, projectId, operation.objectId, operation.operationType);
          acknowledgements.push({ operationId: operation.operationId, status: "no_op", resultRevision: revision });
        } else {
          revision += 1;
          await client.query(`insert into project_operations(operation_id,project_id,actor_id,client_id,client_sequence,base_revision,result_revision,operation_type,object_id,payload,status,applied_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'applied',now())`, [operation.operationId, projectId, actorId, operation.clientId, operation.clientSequence, operation.baseRevision, revision, operation.operationType, operation.objectId || null, JSON.stringify(payloadRecord(operation))]);
          const visibilityUserId = await tagOperationVisibility(client, operation.operationId, projectId, operation.objectId, operation.operationType);
          acknowledgements.push({ operationId: operation.operationId, status: "applied", resultRevision: revision });
          let broadcastOperation: Record<string, unknown> = { ...operation, actorId, resultRevision: revision, visibilityUserId };
          const patch = payloadRecord(operation).patch as Record<string, unknown> | undefined;
          if (!visibilityUserId && operation.operationType === "object.update" && patch?.hiddenFromOthers === false && operation.objectId) {
            const revealed = await currentObject(client, projectId, operation.objectId);
            if (revealed) {
              const payload = { object: frontendState(revealed) };
              await client.query(`update project_operations set operation_type='object.restore',payload=$2::jsonb where operation_id=$1`, [operation.operationId, JSON.stringify(payload)]);
              broadcastOperation = { ...broadcastOperation, operationType: "object.restore", payload };
            }
          }
          applied.push(broadcastOperation);
        }
        await client.query("release savepoint canvas_operation");
      } catch (error) {
        await client.query("rollback to savepoint canvas_operation");
        if (!(error instanceof ApiError) || error.statusCode >= 500) throw error;
        if (operation.objectId && atomicGroupIds.has(operation.objectId)) throw error;
        const rejection = { code: error.code, message: error.message, details: error.details };
        await client.query(`insert into project_operations(operation_id,project_id,actor_id,client_id,client_sequence,base_revision,result_revision,operation_type,object_id,payload,status,applied_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'rejected',now())`, [operation.operationId, projectId, actorId, operation.clientId, operation.clientSequence, operation.baseRevision, revision, operation.operationType, operation.objectId || null, JSON.stringify({ ...payloadRecord(operation), rejection })]);
        await tagOperationVisibility(client, operation.operationId, projectId, operation.objectId, operation.operationType);
        acknowledgements.push({ operationId: operation.operationId, status: "rejected", resultRevision: revision, rejection });
      }
    }
    if (revision !== startingRevision) await client.query(`update projects set revision=$2,updated_at=now() where id=$1`, [projectId, revision]);
    if (Math.floor(revision / 500) > Math.floor(startingRevision / 500)) await client.query(
      `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('snapshot.compact','snapshot',$1::jsonb,'queued',now(),$2)
       on conflict(idempotency_key) where idempotency_key is not null do nothing`, [JSON.stringify({ projectId, beforeRevision: revision }), `snapshot:${projectId}:${Math.floor(revision / 500)}`],
    );
    return { projectId, revision, acknowledgements, applied, remoteOperations: remoteResult.rows.map(({ visibility_user_id: _visibilityUserId, ...operation }) => operation) };
  });
  const acknowledgementById = new Map(committed.acknowledgements.map((item) => [String(item.operationId), item]));
  committed.acknowledgements = pending.prepared.map((item) => item.rejection
    ? { operationId: item.operationId, status: preparedRejectionStatus(item), resultRevision: committed.revision, rejection: item.rejection }
    : acknowledgementById.get(item.operationId)!).filter(Boolean);
  const publicApplied = committed.applied.filter((operation) => !operation.visibilityUserId);
  if (publicApplied.length) void broadcastCommittedOperations(projectId, publicApplied, committed.revision);
  return committed;
}
