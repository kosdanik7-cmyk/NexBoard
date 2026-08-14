import assert from "node:assert/strict";
import test from "node:test";
import type { CanvasOperation } from "@nexboard/contracts";
import { compactOperationBatch, detectUnsafeConflict } from "./conflicts.js";

const operation = (overrides: Record<string, unknown> = {}): CanvasOperation => ({
  operationId: crypto.randomUUID(), projectId: crypto.randomUUID(), clientId: "client-a", clientSequence: 1, baseRevision: 1,
  operationType: "object.update", objectId: "legacy-object-1", payload: { patch: { color: "red" } },
  localTimestamp: new Date().toISOString(), ...overrides,
} as CanvasOperation);

test("different fields on one object merge safely", () => {
  const conflict = detectUnsafeConflict(operation(), [{ operation_type: "object.move", object_id: "legacy-object-1", payload: { x: 20, y: 30 }, result_revision: 2 }]);
  assert.equal(conflict, null);
});

test("a remote deletion produces a recoverable conflict", () => {
  const conflict = detectUnsafeConflict(operation(), [{ operation_type: "object.delete", object_id: "legacy-object-1", payload: {}, result_revision: 2 }]);
  assert.equal(conflict?.code, "OBJECT_EXISTENCE_CONFLICT");
});

test("compaction keeps the final move while preserving its idempotency key", () => {
  const first = operation({ operationType: "object.move", payload: { x: 1, y: 2 } });
  const second = operation({ operationId: crypto.randomUUID(), clientSequence: 2, operationType: "object.move", payload: { x: 9 } });
  const compacted = compactOperationBatch([first, second]);
  assert.equal(compacted.length, 1);
  assert.deepEqual(compacted[0]?.payload, { x: 9, y: 2 });
  assert.equal(compacted[0]?.operationId, second.operationId);
});

test("compaction merges independent fields inside object update patches", () => {
  const first = operation({ payload: { patch: { title: "Launch plan", color: "white" } } });
  const second = operation({ operationId: crypto.randomUUID(), clientSequence: 2, payload: { patch: { color: "lavender" } } });
  const compacted = compactOperationBatch([first, second]);
  assert.equal(compacted.length, 1);
  assert.deepEqual(compacted[0]?.payload, { patch: { title: "Launch plan", color: "lavender" } });
});
