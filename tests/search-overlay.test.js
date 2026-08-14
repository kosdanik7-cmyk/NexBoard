import assert from "node:assert/strict";
import test from "node:test";
import { SEARCH_INDICATOR_GAP_PX, SEARCH_INDICATOR_MAX_SIZE_PX, SEARCH_PANEL_TOP_PX, edgeIndicatorPosition } from "../src/components/canvas/search/searchOverlayGeometry.js";

test("the search panel leaves a dedicated top indicator lane", () => {
  assert.ok(SEARCH_PANEL_TOP_PX > SEARCH_INDICATOR_GAP_PX + SEARCH_INDICATOR_MAX_SIZE_PX);
});

test("off-screen indicators are clamped inside every viewport edge and corner", () => {
  for (const [width, height] of [[320, 568], [768, 1024], [1280, 720], [1920, 1080]]) {
    for (const [cx, cy] of [[width / 2, -5000], [width / 2, 5000], [-5000, height / 2], [5000, height / 2], [-5000, -5000], [5000, -5000], [-5000, 5000], [5000, 5000]]) {
      const point = edgeIndicatorPosition({ cx, cy, width, height });
      const minimum = SEARCH_INDICATOR_GAP_PX + SEARCH_INDICATOR_MAX_SIZE_PX / 2;
      assert.ok(point.x >= minimum && point.x <= width - minimum);
      assert.ok(point.y >= minimum && point.y <= height - minimum);
    }
  }
});
