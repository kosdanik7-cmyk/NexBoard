import assert from "node:assert/strict";
import test from "node:test";
import { validateProjectPlanData } from "./operations.js";

const item = (id: string, dependencyIds: string[] = []) => ({ id, type: "task", title: id, progress: 0, startDate: "2026-08-09", endDate: "2026-08-10", dependencyIds });

test("Project Plan validation accepts a valid finish-to-start graph", () => {
  assert.doesNotThrow(() => validateProjectPlanData({ projectPlanItems: [item("a"), item("b", ["a"])] }));
});

test("Project Plan validation rejects dependency cycles", () => {
  assert.throws(() => validateProjectPlanData({ projectPlanItems: [item("a", ["b"]), item("b", ["a"])] }), /cannot contain cycles/i);
});

test("Project Plan validation rejects missing dependencies and reversed dates", () => {
  assert.throws(() => validateProjectPlanData({ projectPlanItems: [item("a", ["missing"])] }), /dependency is missing/i);
  assert.throws(() => validateProjectPlanData({ projectPlanItems: [{ ...item("a"), startDate: "2026-08-12", endDate: "2026-08-10" }] }), /dates are invalid/i);
});
