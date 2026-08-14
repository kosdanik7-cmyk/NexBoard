import type { CanvasOperation } from "@nexboard/contracts";

const POSITION_FIELDS = new Set(["x", "y"]);
const SIZE_FIELDS = new Set(["width", "height", "w", "h"]);

export function changedFields(operation: CanvasOperation): Set<string> {
  if (operation.operationType === "object.move") return POSITION_FIELDS;
  if (operation.operationType === "object.resize") return SIZE_FIELDS;
  if (operation.operationType === "object.rotate") return new Set(["rotation"]);
  if (operation.operationType === "object.lock" || operation.operationType === "object.unlock") return new Set(["locked"]);
  if (operation.operationType === "object.reorder") return new Set(["zIndex", "z_index"]);
  if (operation.operationType === "object.group.translate") return new Set(["__group_translation"]);
  if (operation.operationType === "object.delete" || operation.operationType === "object.restore") return new Set(["__existence"]);
  if (operation.operationType === "project.settings.update") return new Set(Object.keys(operation.payload));
  const patch = (operation.payload.patch || operation.payload.object || operation.payload) as Record<string, unknown>;
  return new Set(Object.keys(patch).filter((key) => key !== "id" && key !== "type" && key !== "_sync"));
}

export type RecordedOperation = {
  operation_type: CanvasOperation["operationType"];
  object_id: string | null;
  payload: Record<string, unknown>;
  result_revision: number;
};

export function detectUnsafeConflict(operation: CanvasOperation, remote: RecordedOperation[]) {
  const related = remote.filter((item) => item.object_id && item.object_id === operation.objectId);
  if (!related.length) return null;
  const localFields = changedFields(operation);
  for (const item of related) {
    const remoteOperation = {
      ...operation,
      operationType: item.operation_type,
      payload: item.payload,
    } as CanvasOperation;
    const remoteFields = changedFields(remoteOperation);
    if (remoteFields.has("__existence") && operation.operationType !== "object.restore") {
      return { code: "OBJECT_EXISTENCE_CONFLICT", remoteRevision: item.result_revision, remoteOperation: item };
    }
    // Different fields on the same object are intentionally merge-safe.
    if ([...localFields].some((field) => remoteFields.has(field))) {
      // Server commit order deterministically resolves normal scalar clashes.
      // Destructive structure mutations require explicit recovery instead.
      if (["object.group", "object.ungroup", "object.group.translate", "object.delete"].includes(operation.operationType)
        || ["object.group", "object.ungroup", "object.group.translate", "object.delete"].includes(item.operation_type)) {
        return { code: "STRUCTURAL_CONFLICT", remoteRevision: item.result_revision, remoteOperation: item };
      }
    }
  }
  return null;
}

export function compactOperationBatch(operations: CanvasOperation[]) {
  const output: CanvasOperation[] = [];
  const latestPatchByObject = new Map<string, CanvasOperation>();
  for (const operation of operations) {
    const compactable = operation.objectId && ["object.update", "object.move", "object.resize", "object.rotate"].includes(operation.operationType);
    if (!compactable) {
      output.push(operation);
      continue;
    }
    const key = `${operation.objectId}:${operation.operationType}`;
    const current = latestPatchByObject.get(key);
    if (!current) {
      latestPatchByObject.set(key, operation);
      output.push(operation);
      continue;
    }
    const index = output.indexOf(current);
    const payload = operation.operationType === "object.update"
      ? { ...current.payload, ...operation.payload, patch: { ...((current.payload.patch || {}) as Record<string, unknown>), ...((operation.payload.patch || {}) as Record<string, unknown>) } }
      : { ...current.payload, ...operation.payload };
    const merged = { ...operation, payload };
    latestPatchByObject.set(key, merged);
    output[index] = merged;
  }
  return output;
}
