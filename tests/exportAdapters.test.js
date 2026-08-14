import assert from "node:assert/strict";
import test from "node:test";
import { EXPORT_ADAPTER_REGISTRY, exportAdapterFor } from "../src/components/canvas/exportAdapters.js";

const productionTypes = ["sticky","textbox","doc","sheet","checklist","image","video","widget","timeline","graph","code","task","voicenote","audio","file","pdf","office","presentation","codepreview","group","drawing","shape"];

test("every production canvas object has an explicit export adapter", () => {
  assert.deepEqual(Object.keys(EXPORT_ADAPTER_REGISTRY).sort(), [...productionTypes].sort());
  for (const type of productionTypes) assert.ok(Object.hasOwn(EXPORT_ADAPTER_REGISTRY, type), `${type} unexpectedly fell through`);
});

test("unknown future objects receive a labelled preview instead of disappearing", () => {
  assert.equal(exportAdapterFor({ type: "future-object" }), "source-preview");
});
