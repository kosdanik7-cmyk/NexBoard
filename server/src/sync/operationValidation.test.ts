import assert from "node:assert/strict";
import test from "node:test";
import { prepareOperationBatch } from "./operations.js";

const projectId = "e84ec8ec-0fd9-4f7e-9a8b-2c6cf27fca88";
const base = {
  projectId,
  clientId: "browser-a",
  baseRevision: 1,
  localTimestamp: "2026-08-09T12:00:00.000Z",
};

test("keeps unrelated valid operations when one operation is invalid", () => {
  const batch = prepareOperationBatch(projectId, { operations: [
    { ...base, operationId: "fefb5566-e0a4-43bd-babe-45fe3262c80f", clientSequence: 1, operationType: "object.create", objectId: "bad", payload: { object: { type: "sticky", x: 10 } } },
    { ...base, operationId: "009425e7-9989-4498-a573-bc74c9b23d22", clientSequence: 2, operationType: "object.move", objectId: "bad", payload: { x: 40 } },
    { ...base, operationId: "4999fd41-7673-4a0a-8648-583de2240a68", clientSequence: 3, operationType: "object.move", objectId: "good", payload: { x: 80 } },
  ] });
  assert.equal(batch.operations.length, 1);
  assert.equal(batch.operations[0]?.objectId, "good");
  assert.equal(batch.prepared[0]?.rejection?.code, "OPERATION_CONTRACT_INVALID");
  assert.equal(batch.prepared[1]?.rejection?.code, "DEPENDENCY_REJECTED");
});

test("returns a precise path for an unsafe nested property", () => {
  const unsafe = JSON.parse('{"object":{"type":"sticky","x":1,"y":1,"data":{"__proto__":{"polluted":true}}}}');
  const batch = prepareOperationBatch(projectId, { operations: [
    { ...base, operationId: "d5c2c93f-a8fe-44d7-a076-7f9e0b6bb201", clientSequence: 1, operationType: "object.create", objectId: "unsafe", payload: unsafe },
  ] });
  assert.equal(batch.prepared[0]?.rejection?.code, "OPERATION_CONTRACT_INVALID");
  assert.deepEqual(batch.prepared[0]?.rejection?.path?.slice(-3), ["object", "data", "__proto__"]);
});
