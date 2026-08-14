import assert from "node:assert/strict";
import test from "node:test";
import { applyHistoryEntry, createHistoryEntry } from "../src/lib/operationHistory.js";

test("history records only changed objects and reverses create, update and delete", () => {
  const before = [
    { id: "a", x: 1, text: "same" },
    { id: "b", x: 2 },
    { id: "deleted", x: 3 },
  ];
  const after = [
    { id: "a", x: 1, text: "same" },
    { id: "b", x: 20 },
    { id: "created", x: 4 },
  ];
  const entry = createHistoryEntry(before, after);
  assert.deepEqual(entry.changes.map(({ id }) => id).sort(), ["b", "created", "deleted"]);
  assert.deepEqual(applyHistoryEntry(after, entry, "undo"), before);
  assert.deepEqual(applyHistoryEntry(before, entry, "redo"), after);
});

test("history skips no-op actions and clones recorded values", () => {
  const board = [{ id: "a", nested: { value: 1 } }];
  assert.equal(createHistoryEntry(board, board), null);
  const entry = createHistoryEntry(board, [{ id: "a", nested: { value: 2 } }]);
  board[0].nested.value = 99;
  assert.equal(entry.changes[0].before.nested.value, 1);
});
