import test from "node:test";
import assert from "node:assert/strict";
import { isEditableInputTarget, shouldCanvasHandleWheel } from "../src/components/canvas/inputOwnership.js";

test("active tool editors keep wheel ownership", () => {
  const owner = {};
  const target = { closest: () => owner };
  const canvas = { contains: (value) => value === owner };
  assert.equal(shouldCanvasHandleWheel({ target }, canvas), false);
});

test("the canvas handles wheel events outside tool editors", () => {
  const target = { closest: () => null };
  assert.equal(shouldCanvasHandleWheel({ target }, { contains: () => false }), true);
});

test("editable targets suppress canvas keyboard shortcuts", () => {
  assert.equal(isEditableInputTarget({ closest: () => ({}) }), true);
  assert.equal(isEditableInputTarget({ closest: () => null }), false);
});
