import assert from "node:assert/strict";
import test from "node:test";
import { OBJECT_SIZE_REGISTRY, defaultSizeFor, minSizeFor } from "../src/components/canvas/objectSizeRegistry.js";

const required = ["sticky", "textbox", "drawing", "shape", "doc", "sheet", "presentation", "pdf", "image", "video", "audio", "voicenote", "task", "checklist", "planner", "graph", "table", "timer", "poll", "frame", "group", "code"];

test("every release-gated canvas tool has a central usable size contract", () => {
  for (const type of required) {
    assert.ok(OBJECT_SIZE_REGISTRY[type], `${type} registry entry`);
    const size = defaultSizeFor(type);
    const minimum = minSizeFor(type);
    assert.ok(size.w >= minimum.w && size.h >= minimum.h, `${type} default contains minimum chrome`);
    assert.ok(size.w > 0 && size.h > 0, `${type} has visible dimensions`);
  }
  assert.ok(defaultSizeFor("widget", "timer").h >= 240);
  assert.ok(defaultSizeFor("widget", "poll").h >= 300);
});
