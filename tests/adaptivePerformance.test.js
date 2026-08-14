import assert from "node:assert/strict";
import test from "node:test";
import { choosePerformanceMode } from "../src/hooks/useAdaptivePerformance.js";

test("adaptive performance keeps ordinary desktop boards at full quality", () => {
  assert.equal(choosePerformanceMode({ objectCount: 120, complexCount: 4, deviceMemory: 8, observedFps: 60 }), "full");
});

test("adaptive performance protects large, weak and reduced-motion devices", () => {
  assert.equal(choosePerformanceMode({ objectCount: 5000, complexCount: 100, deviceMemory: 4, observedFps: 35 }), "reduced");
  assert.equal(choosePerformanceMode({ objectCount: 10, reducedMotion: true, deviceMemory: 4, observedFps: 60 }), "reduced");
  assert.equal(choosePerformanceMode({ preference: "full", objectCount: 20_000, deviceMemory: 2, observedFps: 20 }), "full");
});
