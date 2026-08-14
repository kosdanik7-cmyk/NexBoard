import assert from "node:assert/strict";
import test from "node:test";
import { buildCanvasContext } from "../src/components/canvas/ai/aiContext.js";

test("Valentara context prioritizes selection, active tool, Planner, comments and joined meeting text", () => {
  const objects = Array.from({ length: 100 }, (_, index) => ({ id: `n${index}`, type: "sticky", text: `Note ${index}`, x: index * 20, y: 0, w: 100, h: 80 }));
  objects.push({ id: "selected-sheet", type: "sheet", title: "Budget", rows: [["Item", "Cost"], ["Hosting", "120"]], x: 5000, y: 5000, w: 760, h: 480 });
  objects.push({ id: "planner", type: "timeline", title: "Launch", projectPlanItems: [{ id: "p1", title: "Ship", status: "in_progress", startDate: "2026-08-14" }], x: 6000, y: 0, w: 960, h: 540 });
  const context = buildCanvasContext({
    project: { name: "Recovery" }, objects, selectedIds: ["selected-sheet"], activeTool: "highlighter",
    comments: [{ id: "c1", object_id: "selected-sheet", body: "Verify the August total", user_name: "A" }],
    meetingMessages: [{ kind: "chat", user_name: "B", text: "Launch on Friday" }], relationships: [],
  });
  assert.match(context, /Active canvas tool: highlighter/);
  assert.match(context, /id:selected-sheet[\s\S]*Hosting \| 120/);
  assert.match(context, /Planner "Launch"[\s\S]*Ship/);
  assert.match(context, /commentId:c1[\s\S]*Verify the August total/);
  assert.match(context, /Launch on Friday/);
});
