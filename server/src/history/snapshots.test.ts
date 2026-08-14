import assert from "node:assert/strict";
import test from "node:test";
import { compareSnapshots, parseSnapshot } from "./snapshots.js";

const base = { id: "note-1", type: "sticky", x: 10, y: 20, w: 200, h: 150, rotation: 0, zIndex: 1, locked: false, hidden: false, text: "Before" };

test("empty snapshots are always represented as an array", () => {
  assert.deepEqual(parseSnapshot(null), []);
});

test("snapshot comparison separates added, removed, geometry, text and layer changes", () => {
  const result = compareSnapshots([base, { ...base, id: "gone" }], [{ ...base, x: 25, text: "After", zIndex: 4 }, { ...base, id: "new" }]);
  assert.deepEqual(result.added, ["new"]);
  assert.deepEqual(result.removed, ["gone"]);
  assert.equal(result.changed[0]?.geometryChanged, true);
  assert.equal(result.changed[0]?.textChanged, true);
  assert.equal(result.changed[0]?.layerChanged, true);
});
