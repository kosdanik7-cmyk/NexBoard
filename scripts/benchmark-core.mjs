import { mkdir, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { createSpatialIndex, objectsInSelection } from "../src/components/canvas/canvasGeometry.js";
import { compactOperations } from "../src/lib/canvasSync.js";

const root = new URL("..", import.meta.url);
const sizes = [1_000, 5_000, 10_000];
const thresholds = { indexBuildMs10k: 120, meanSpatialQueryMs10k: 1.5, meanSelectionMs10k: 8, heapDeltaMb10k: 32, compact1kMs: 25 };
const round = (value) => Math.round(value * 100) / 100;
const buildObjects = (count) => Array.from({ length: count }, (_, index) => ({
  id: `benchmark-${index}`,
  type: index % 13 === 0 ? "drawing" : index % 7 === 0 ? "sticky" : "text",
  x: (index % 125) * 180,
  y: Math.floor(index / 125) * 130,
  w: 150 + (index % 3) * 20,
  h: 92 + (index % 5) * 8,
  ...(index % 13 === 0 ? { points: [[0, 0], [65, 40], [140, 20]] } : {}),
}));

const boardResults = [];
for (const count of sizes) {
  global.gc?.();
  const beforeHeap = process.memoryUsage().heapUsed;
  const objects = buildObjects(count);
  const buildStart = performance.now();
  const index = createSpatialIndex(objects);
  const indexBuildMs = performance.now() - buildStart;
  const queryStart = performance.now();
  for (let query = 0; query < 250; query += 1) index.search({ x: (query % 60) * 250, y: (query % 40) * 180, w: 1_920, h: 1_080 });
  const meanSpatialQueryMs = (performance.now() - queryStart) / 250;
  const selectionStart = performance.now();
  for (let query = 0; query < 30; query += 1) objectsInSelection(objects, { x: query * 30, y: query * 20, w: 1_920, h: 1_080, mode: query % 2 ? "intersect" : "contain" });
  const meanSelectionMs = (performance.now() - selectionStart) / 30;
  boardResults.push({ count, indexBuildMs: round(indexBuildMs), meanSpatialQueryMs: round(meanSpatialQueryMs), meanSelectionMs: round(meanSelectionMs), heapDeltaMb: round((process.memoryUsage().heapUsed - beforeHeap) / 1_048_576) });
}

const operations = Array.from({ length: 1_000 }, (_, index) => ({ objectId: `benchmark-${index % 100}`, type: "update", version: `${String(index).padStart(5, "0")}:benchmark`, patch: { x: index, y: index * 2 }, fields: { x: `${String(index).padStart(5, "0")}:benchmark`, y: `${String(index).padStart(5, "0")}:benchmark` } }));
const compactStart = performance.now();
const compacted = compactOperations(operations);
const compact1kMs = performance.now() - compactStart;
const tenThousand = boardResults.at(-1);
const checks = {
  indexBuild: tenThousand.indexBuildMs <= thresholds.indexBuildMs10k,
  spatialQuery: tenThousand.meanSpatialQueryMs <= thresholds.meanSpatialQueryMs10k,
  selection: tenThousand.meanSelectionMs <= thresholds.meanSelectionMs10k,
  memory: tenThousand.heapDeltaMb <= thresholds.heapDeltaMb10k,
  operationCompaction: compact1kMs <= thresholds.compact1kMs,
};
const report = { generatedAt: new Date().toISOString(), runtime: { node: process.version, platform: process.platform, architecture: process.arch }, thresholds, boards: boardResults, operations: { input: operations.length, output: compacted.length, compact1kMs: round(compact1kMs) }, checks, passed: Object.values(checks).every(Boolean) };
await mkdir(new URL("../reports/", import.meta.url), { recursive: true });
await writeFile(new URL("../reports/core-performance.json", import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (!report.passed) process.exitCode = 1;
