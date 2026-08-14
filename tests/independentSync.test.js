import test from "node:test";
import assert from "node:assert/strict";
import { applyCanvasOperations } from "../src/lib/operationSync.js";

const op = (operationType, objectId, payload, revision) => ({ operationType, objectId, payload, resultRevision: revision });

test("two clients converge while merging separate object fields", () => {
  let desktop = [];
  let mobile = [];
  const createDocument = op("object.create", "doc-1", { object: { type: "document", x: 20, y: 20, title: "Draft", color: "white" } }, 1);
  desktop = applyCanvasOperations(desktop, [createDocument]);
  mobile = applyCanvasOperations(mobile, [createDocument]);

  const mobileMove = op("object.move", "doc-1", { x: 180, y: 220 }, 2);
  desktop = applyCanvasOperations(desktop, [mobileMove]);
  mobile = applyCanvasOperations(mobile, [mobileMove]);

  const desktopTitle = op("object.update", "doc-1", { patch: { title: "Launch brief" } }, 3);
  const mobileColour = op("object.update", "doc-1", { patch: { color: "lavender" } }, 4);
  desktop = applyCanvasOperations(desktop, [desktopTitle, mobileColour]);
  mobile = applyCanvasOperations(mobile, [desktopTitle, mobileColour]);

  const offlineMove = op("object.move", "doc-1", { x: 300, y: 340 }, 5);
  const offlineSticky = op("object.create", "sticky-1", { object: { type: "sticky", x: 80, y: 90, text: "Offline" } }, 6);
  const remoteShape = op("object.create", "shape-1", { object: { type: "shape", x: 500, y: 120, shapeType: "rectangle" } }, 7);
  mobile = applyCanvasOperations(mobile, [offlineMove, offlineSticky]);
  desktop = applyCanvasOperations(desktop, [remoteShape, offlineMove, offlineSticky]);
  mobile = applyCanvasOperations(mobile, [remoteShape]);

  assert.deepEqual(mobile, desktop);
  assert.equal(new Set(desktop.map((object) => object.id)).size, 3);
  assert.deepEqual(desktop.find((object) => object.id === "doc-1"), { id: "doc-1", type: "document", x: 300, y: 340, title: "Launch brief", color: "lavender" });
});
