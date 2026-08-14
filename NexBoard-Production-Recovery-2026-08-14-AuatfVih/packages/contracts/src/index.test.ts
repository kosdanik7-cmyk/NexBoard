import assert from "node:assert/strict";
import test from "node:test";
import { canvasOperationSchema, checkoutSchema, operationBatchSchema, uploadInitiateSchema } from "./index.js";

const operation = {
  operationId: "fefb5566-e0a4-43bd-babe-45fe3262c80f",
  projectId: "e84ec8ec-0fd9-4f7e-9a8b-2c6cf27fca88",
  clientId: "mobile-client",
  clientSequence: 4,
  baseRevision: 12,
  operationType: "object.move",
  objectId: "migrated-base44-object-id",
  payload: { x: 120, y: 240 },
  localTimestamp: "2026-07-31T16:00:00.000Z",
};

test("validates a stable, migrated object operation", () => {
  assert.equal(canvasOperationSchema.parse(operation).objectId, operation.objectId);
});

test("rejects invalid revisions and oversized batches", () => {
  assert.equal(canvasOperationSchema.safeParse({ ...operation, baseRevision: -1 }).success, false);
  assert.equal(operationBatchSchema.safeParse({ operations: Array.from({ length: 251 }, () => operation) }).success, false);
});

test("operation payloads are strict, bounded and protect server-owned scope", () => {
  assert.equal(canvasOperationSchema.safeParse({ ...operation, payload: { x: Number.NaN } }).success, false);
  assert.equal(canvasOperationSchema.safeParse({ ...operation, payload: { x: 1, surprise: true } }).success, false);
  assert.equal(canvasOperationSchema.safeParse({ ...operation, operationType: "object.update", payload: { patch: { projectId: operation.projectId } } }).success, false);
  assert.equal(canvasOperationSchema.safeParse({ ...operation, operationType: "object.update", payload: { patch: {}, remove: ["text"] } }).success, true);
});

test("accepts dynamic canvas keys while blocking prototype pollution and root server fields", () => {
  const dynamic = {
    ...operation,
    operationType: "object.update",
    payload: {
      patch: {
        cells: { "A1:B4": { formula: "=SUM(A1:A4)", "custom-field/name": "Revenue" } },
        files: { "src/components/Workout Plan.tsx": { content: "export default {}" } },
        customFields: { "owner.email": "person@example.com", projectId: "nested-user-data" },
      },
      remove: ["legacy-field/name"],
    },
  };
  assert.equal(canvasOperationSchema.safeParse(dynamic).success, true);
  assert.equal(canvasOperationSchema.safeParse({ ...dynamic, payload: { patch: { projectId: operation.projectId }, remove: [] } }).success, false);
  assert.equal(canvasOperationSchema.safeParse({ ...dynamic, payload: { patch: JSON.parse('{"nested":{"__proto__":{"polluted":true}}}'), remove: [] } }).success, false);
});

test("accepts point-based drawings without card coordinates and requires UUID comment IDs", () => {
  const drawing = {
    ...operation,
    operationType: "object.create",
    payload: { object: { id: operation.objectId, type: "drawing", points: [[10, 20], [30, 40]] } },
  };
  assert.equal(canvasOperationSchema.safeParse(drawing).success, true);
  assert.equal(canvasOperationSchema.safeParse({ ...drawing, payload: { object: { type: "sticky" } } }).success, false);
  assert.equal(canvasOperationSchema.safeParse({
    ...operation,
    operationType: "comment.create",
    payload: { body: "Hello" },
  }).success, false);
  assert.equal(canvasOperationSchema.safeParse({
    ...operation,
    objectId: operation.operationId,
    operationType: "comment.create",
    payload: { body: "Hello" },
  }).success, true);
});

test("upload contracts reject empty and non-positive files", () => {
  assert.equal(uploadInitiateSchema.safeParse({ workspaceId: operation.operationId, originalName: "", mimeType: "image/png", sizeBytes: 0 }).success, false);
  assert.equal(uploadInitiateSchema.safeParse({ workspaceId: operation.operationId, originalName: "board.png", mimeType: "image/png", sizeBytes: 10, purpose: "ai_board_capture" }).success, true);
  assert.equal(uploadInitiateSchema.safeParse({ workspaceId: operation.operationId, originalName: "board.png", mimeType: "image/png", sizeBytes: 10, purpose: "pretend_screenshot" }).success, false);
});

test("atomic group translation has a bounded explicit contract", () => {
  const translated = { ...operation, operationType: "object.group.translate", objectId: "group-1", payload: { childIds: ["a", "b"], dx: 125.5, dy: -40 } };
  assert.equal(canvasOperationSchema.safeParse(translated).success, true);
  assert.equal(canvasOperationSchema.safeParse({ ...translated, payload: { ...translated.payload, dx: 20_000_000 } }).success, false);
});

test("business checkout enforces its two-seat minimum", () => {
  const workspaceId = "9c55185e-9d19-42c6-93d0-d0f65e6164df";
  const operationId = "9b6a2444-735a-4b84-9a07-927775cebece";
  assert.equal(checkoutSchema.safeParse({ workspaceId, operationId, planId: "business", interval: "monthly", seatCount: 1 }).success, false);
  assert.equal(checkoutSchema.parse({ workspaceId, operationId, planId: "business", interval: "yearly", seatCount: 2 }).seatCount, 2);
});
