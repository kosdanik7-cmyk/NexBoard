const SYNC_KEY = "_sync";
const CLIENT_STORAGE_KEY = "nexboard_canvas_client_id";

export function createId(prefix = "op") {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`;
}

export function getCanvasClientId() {
  if (typeof window === "undefined") return "server";
  let value = window.sessionStorage.getItem(CLIENT_STORAGE_KEY);
  if (!value) {
    value = createId("client");
    window.sessionStorage.setItem(CLIENT_STORAGE_KEY, value);
  }
  return value;
}

export function versionStamp(clientId = getCanvasClientId(), at = Date.now()) {
  return `${String(Math.max(0, Number(at) || 0)).padStart(13, "0")}:${clientId}`;
}

function compareVersions(left = "", right = "") {
  return String(left).localeCompare(String(right));
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== "object") return value;
  return Object.keys(value).sort().reduce((result, key) => {
    if (key !== SYNC_KEY) result[key] = canonicalize(value[key]);
    return result;
  }, {});
}

export function canvasChecksum(objects = [], tombstones = {}) {
  const input = JSON.stringify({ objects: canonicalize(objects), tombstones: canonicalize(tombstones) });
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function stampNewObject(object, clientId = getCanvasClientId(), at = Date.now()) {
  const stamp = versionStamp(clientId, at);
  const fields = {};
  Object.keys(object || {}).forEach((key) => { if (key !== SYNC_KEY) fields[key] = stamp; });
  return { ...object, [SYNC_KEY]: { fields, modified: stamp } };
}

export function stampObjectPatch(object, patch, clientId = getCanvasClientId(), at = Date.now()) {
  const stamp = versionStamp(clientId, at);
  const previousFields = object?.[SYNC_KEY]?.fields || {};
  const fields = { ...previousFields };
  Object.keys(patch || {}).forEach((key) => { if (key !== SYNC_KEY) fields[key] = stamp; });
  return { ...object, ...patch, [SYNC_KEY]: { fields, modified: stamp } };
}

export function ensureStampedObjects(objects = [], clientId = getCanvasClientId(), at = Date.now()) {
  return objects.map((object) => object?.[SYNC_KEY]?.fields ? object : stampNewObject(object, clientId, at));
}

export function reconcileStampedObjects(previous = [], next = [], clientId = getCanvasClientId(), at = Date.now()) {
  const previousById = new Map(previous.map((object) => [object.id, object]));
  return next.map((object) => {
    const before = previousById.get(object.id);
    if (!before) return stampNewObject(object, clientId, at);
    const patch = {};
    const keys = new Set([...Object.keys(before), ...Object.keys(object)]);
    keys.delete(SYNC_KEY);
    keys.forEach((key) => {
      if (JSON.stringify(canonicalize(before[key])) !== JSON.stringify(canonicalize(object[key]))) patch[key] = object[key];
    });
    return Object.keys(patch).length ? stampObjectPatch(before, patch, clientId, at) : before;
  });
}

function objectVersion(object) {
  return object?.[SYNC_KEY]?.modified || Object.values(object?.[SYNC_KEY]?.fields || {}).sort().at(-1) || "";
}

function mergeObject(left, right) {
  if (!left) return right;
  if (!right) return left;
  const leftFields = left[SYNC_KEY]?.fields || {};
  const rightFields = right[SYNC_KEY]?.fields || {};
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  keys.delete(SYNC_KEY);
  const merged = {};
  const fields = {};
  keys.forEach((key) => {
    const comparison = compareVersions(leftFields[key], rightFields[key]);
    if (comparison > 0) merged[key] = left[key];
    else if (comparison < 0) merged[key] = right[key];
    else {
      const leftValue = JSON.stringify(canonicalize(left[key]));
      const rightValue = JSON.stringify(canonicalize(right[key]));
      merged[key] = leftValue >= rightValue ? left[key] : right[key];
    }
    fields[key] = comparison >= 0 ? (leftFields[key] || rightFields[key] || "") : (rightFields[key] || leftFields[key] || "");
  });
  const modified = compareVersions(objectVersion(left), objectVersion(right)) >= 0 ? objectVersion(left) : objectVersion(right);
  return { ...merged, [SYNC_KEY]: { fields, modified } };
}

export function makeCanvasEnvelope({ objects = [], tombstones = {}, revision = 0, clientId = getCanvasClientId(), operationId = createId(), savedAt = Date.now() } = {}) {
  const stamped = ensureStampedObjects(objects, clientId, savedAt);
  return {
    version: 2,
    revision: Math.max(0, Number(revision) || 0),
    clientId,
    operationId,
    savedAt,
    tombstones: { ...tombstones },
    objects: stamped,
    checksum: canvasChecksum(stamped, tombstones),
  };
}

export function parseCanvasEnvelope(value, project = {}) {
  let parsed = value;
  if (typeof parsed === "string" && !parsed.startsWith("http")) {
    try { parsed = JSON.parse(parsed); } catch { parsed = {}; }
  }
  if (!parsed || typeof parsed !== "object") parsed = {};
  const revision = Number(parsed.revision ?? project.canvas_revision ?? 0) || 0;
  const envelope = makeCanvasEnvelope({
    objects: Array.isArray(parsed.objects) ? parsed.objects : [],
    tombstones: parsed.tombstones && typeof parsed.tombstones === "object" ? parsed.tombstones : {},
    revision,
    clientId: parsed.clientId || project.canvas_last_client_id || "legacy",
    operationId: parsed.operationId || project.canvas_last_operation_id || "legacy",
    savedAt: parsed.savedAt || Date.parse(project.canvas_last_modified_at || "") || 0,
  });
  envelope.checksum = parsed.checksum || project.canvas_checksum || envelope.checksum;
  return envelope;
}

export function mergeCanvasEnvelopes(local, remote, clientId = getCanvasClientId()) {
  const left = parseCanvasEnvelope(local || {});
  const right = parseCanvasEnvelope(remote || {});
  const leftById = new Map(left.objects.map((object) => [object.id, object]));
  const rightById = new Map(right.objects.map((object) => [object.id, object]));
  const tombstones = { ...right.tombstones };
  Object.entries(left.tombstones).forEach(([id, version]) => {
    if (compareVersions(version, tombstones[id]) > 0) tombstones[id] = version;
  });
  const order = [...left.objects.map((object) => object.id), ...right.objects.map((object) => object.id)]
    .filter((id, index, ids) => id != null && ids.indexOf(id) === index);
  const objects = order.flatMap((id) => {
    const merged = mergeObject(leftById.get(id), rightById.get(id));
    if (!merged) return [];
    const deletedAt = tombstones[id] || "";
    return compareVersions(deletedAt, objectVersion(merged)) >= 0 ? [] : [merged];
  });
  return makeCanvasEnvelope({
    objects,
    tombstones,
    revision: Math.max(left.revision, right.revision),
    clientId,
    operationId: createId(),
  });
}

export function compactOperations(operations = []) {
  const byObject = new Map();
  operations.forEach((operation) => {
    if (!operation?.objectId) return;
    const current = byObject.get(operation.objectId) || { objectId: operation.objectId, patch: {}, fields: {}, deletedAt: "" };
    if (operation.type === "delete") {
      if (compareVersions(operation.version, current.deletedAt) > 0) current.deletedAt = operation.version;
    } else {
      Object.entries(operation.patch || {}).forEach(([key, value]) => {
        const version = operation.fields?.[key] || operation.version || "";
        if (compareVersions(version, current.fields[key]) >= 0) {
          current.patch[key] = value;
          current.fields[key] = version;
        }
      });
    }
    byObject.set(operation.objectId, current);
  });
  return Array.from(byObject.values());
}
