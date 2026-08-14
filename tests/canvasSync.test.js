import test from "node:test";
import assert from "node:assert/strict";
import {
  canvasChecksum,
  compactOperations,
  makeCanvasEnvelope,
  mergeCanvasEnvelopes,
  parseCanvasEnvelope,
  stampNewObject,
  stampObjectPatch,
  versionStamp,
} from "../src/lib/canvasSync.js";

test("checksum is stable across sync metadata and object key order", () => {
  const first = stampNewObject({ id: "one", type: "sticky", x: 10, text: "Hi" }, "a", 10);
  const second = stampNewObject({ text: "Hi", x: 10, type: "sticky", id: "one" }, "b", 20);
  assert.equal(canvasChecksum([first]), canvasChecksum([second]));
});

test("concurrent edits to separate fields on one object merge without loss", () => {
  const original = stampNewObject({ id: "one", x: 0, y: 0, text: "Start" }, "seed", 1);
  const local = stampObjectPatch(original, { x: 50 }, "local", 20);
  const remote = stampObjectPatch(original, { text: "Remote" }, "remote", 30);
  const merged = mergeCanvasEnvelopes(
    makeCanvasEnvelope({ objects: [local], revision: 2, clientId: "local" }),
    makeCanvasEnvelope({ objects: [remote], revision: 3, clientId: "remote" }),
    "merge",
  );
  assert.equal(merged.objects[0].x, 50);
  assert.equal(merged.objects[0].text, "Remote");
  assert.equal(merged.revision, 3);
});

test("a newer tombstone prevents a stale object from reappearing", () => {
  const object = stampNewObject({ id: "gone", x: 0, y: 0 }, "old", 10);
  const merged = mergeCanvasEnvelopes(
    makeCanvasEnvelope({ objects: [], tombstones: { gone: versionStamp("delete", 30) }, revision: 4 }),
    makeCanvasEnvelope({ objects: [object], revision: 3 }),
  );
  assert.deepEqual(merged.objects, []);
});

test("a newer restore beats an older deletion tombstone", () => {
  const restored = stampNewObject({ id: "restored", x: 5, y: 8 }, "restore", 40);
  const merged = mergeCanvasEnvelopes(
    makeCanvasEnvelope({ objects: [restored], revision: 5 }),
    makeCanvasEnvelope({ objects: [], tombstones: { restored: versionStamp("delete", 30) }, revision: 4 }),
  );
  assert.equal(merged.objects[0].id, "restored");
});

test("operation compaction keeps the latest field and deletion versions", () => {
  const compacted = compactOperations([
    { objectId: "one", patch: { x: 1 }, fields: { x: versionStamp("a", 10) } },
    { objectId: "one", patch: { x: 2, y: 4 }, fields: { x: versionStamp("b", 20), y: versionStamp("b", 20) } },
    { objectId: "one", type: "delete", version: versionStamp("c", 30) },
  ]);
  assert.deepEqual(compacted[0].patch, { x: 2, y: 4 });
  assert.equal(compacted[0].deletedAt, versionStamp("c", 30));
});

test("legacy payloads hydrate with project revision metadata", () => {
  const envelope = parseCanvasEnvelope('{"objects":[{"id":"legacy","x":1,"y":2}]}', { canvas_revision: 7, canvas_checksum: "server-checksum" });
  assert.equal(envelope.revision, 7);
  assert.equal(envelope.checksum, "server-checksum");
  assert.equal(envelope.objects[0].id, "legacy");
});
