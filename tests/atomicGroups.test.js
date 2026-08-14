import test from "node:test";
import assert from "node:assert/strict";
import { diffCanvasDrafts } from "../src/lib/canvasOperationDiff.js";

test("group creation is represented by one atomic membership operation", () => {
  const before = [
    { id: "a", type: "sticky", x: 0, y: 0 },
    { id: "b", type: "sticky", x: 200, y: 0 },
  ];
  const after = [
    { ...before[0], parentId: "g" },
    { ...before[1], parentId: "g" },
    { id: "g", type: "group", x: -10, y: -10, w: 320, h: 120, childIds: ["a", "b"] },
  ];
  const operations = diffCanvasDrafts(before, after);
  assert.deepEqual(operations.map((operation) => operation.operationType), ["object.create", "object.group"]);
  assert.deepEqual(operations[1].payload.childIds, ["a", "b"]);
});

test("ungroup clears membership before deleting the group", () => {
  const before = [
    { id: "a", type: "sticky", x: 0, y: 0, parentId: "g" },
    { id: "b", type: "sticky", x: 200, y: 0, parentId: "g" },
    { id: "g", type: "group", x: -10, y: -10, w: 320, h: 120, childIds: ["a", "b"] },
  ];
  const after = before.slice(0, 2).map((object) => ({ ...object, parentId: null }));
  const operations = diffCanvasDrafts(before, after);
  assert.deepEqual(operations.map((operation) => operation.operationType), ["object.ungroup", "object.delete"]);
});

test("moving a group and every child emits one atomic translation", () => {
  const before = [
    { id: "a", type: "sticky", x: 10, y: 20, parentId: "g" },
    { id: "b", type: "shape", x: 210, y: 60, parentId: "g" },
    { id: "g", type: "group", x: 0, y: 0, w: 360, h: 220, childIds: ["a", "b"] },
  ];
  const after = before.map((object) => ({ ...object, x: object.x + 75, y: object.y - 25 }));
  const operations = diffCanvasDrafts(before, after);
  assert.deepEqual(operations.map((operation) => operation.operationType), ["object.group.translate"]);
  assert.deepEqual(operations[0].payload, { childIds: ["a", "b"], dx: 75, dy: -25 });
});
