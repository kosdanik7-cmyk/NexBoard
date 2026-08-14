import test from "node:test";
import assert from "node:assert/strict";
import {
  boundingBoxForObjects,
  createSpatialIndex,
  constrainShapeDraft,
  eraseStroke,
  getObjectBounds,
  normalizeSelectionBox,
  objectsInSelection,
  simplifyStrokePoints,
} from "../src/components/canvas/canvasGeometry.js";

test("normalizes negative shape dimensions", () => {
  assert.deepEqual(getObjectBounds({ x: 20, y: 30, w: -10, h: -15 }), { x: 10, y: 15, w: 10, h: 15 });
});

test("spatial index finds nearby drawings and cards without duplicate results", () => {
  const objects = [
    { id: "near", x: 10, y: 10, w: 800, h: 20 },
    { id: "far", x: 5000, y: 5000, w: 20, h: 20 },
    { id: "stroke", type: "drawing", points: [[40, 40], [60, 60]] },
  ];
  const results = createSpatialIndex(objects, 100).search({ x: 0, y: 0, w: 100, h: 100 });
  assert.deepEqual(results.map((object) => object.id).sort(), ["near", "stroke"]);
});

test("selection bounds account for rotated objects", () => {
  const bounds = getObjectBounds({ x: 0, y: 0, w: 20, h: 10, rotation: 90 });
  assert.ok(Math.abs(bounds.x - 5) < 0.0001);
  assert.ok(Math.abs(bounds.y + 5) < 0.0001);
  assert.ok(Math.abs(bounds.w - 10) < 0.0001);
  assert.ok(Math.abs(bounds.h - 20) < 0.0001);
});

test("left-to-right selection contains while right-to-left selection intersects", () => {
  const objects = [
    { id: "inside", x: 10, y: 10, w: 10, h: 10 },
    { id: "touching", x: 18, y: 18, w: 20, h: 20 },
  ];
  const contain = normalizeSelectionBox({ x: 0, y: 0 }, { x: 25, y: 25 });
  assert.deepEqual(objectsInSelection(objects, contain), ["inside"]);
  const intersect = normalizeSelectionBox({ x: 25, y: 25 }, { x: 0, y: 0 });
  assert.deepEqual(objectsInSelection(objects, intersect), ["inside", "touching"]);
});

test("shift constrains regular shapes and directional lines", () => {
  assert.deepEqual(
    constrainShapeDraft({ x: 0, y: 0 }, { x: 20, y: 10 }, { shiftKey: true }),
    { x1: 0, y1: 0, x2: 20, y2: 20 },
  );
  const line = constrainShapeDraft({ x: 0, y: 0 }, { x: 10, y: 8 }, { shiftKey: true, directional: true });
  assert.ok(Math.abs(line.x2 - line.y2) < 0.0001);
});

test("builds a board bounding box across drawings and objects", () => {
  assert.deepEqual(boundingBoxForObjects([
    { x: 10, y: 20, w: 40, h: 30 },
    { type: "drawing", points: [[-5, 4], [5, 12]] },
  ]), { x: -5, y: 4, w: 55, h: 46 });
});

test("drawing movement uses a container offset without rewriting path points", () => {
  const points = [[0, 0], [10, 8], [20, 3]];
  const drawing = { type: "drawing", x: 125, y: -40, points };
  assert.deepEqual(getObjectBounds(drawing), { x: 125, y: -40, w: 20, h: 8 });
  assert.strictEqual(drawing.points, points);
});

test("simplifies dense strokes without losing corners or endpoints", () => {
  const points = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 2], [4, 4]];
  assert.deepEqual(simplifyStrokePoints(points, 0.25), [[0, 0], [4, 0], [4, 4]]);
});

test("brush erasing splits a stroke instead of reconnecting across the gap", () => {
  const result = eraseStroke([[0, 0], [4, 0]], [[2, 0]], 0.6);
  assert.equal(result.changed, true);
  assert.deepEqual(result.segments, [[[0, 0], [1, 0]], [[3, 0], [4, 0]]]);
});
