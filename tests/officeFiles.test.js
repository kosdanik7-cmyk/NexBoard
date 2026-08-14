import assert from "node:assert/strict";
import test from "node:test";
import { createOfficeCanvasObject, detectOfficeKind, routeUploadedAsset } from "../src/lib/officeFileRegistry.js";

test("office formats route to native office canvas objects", () => {
  assert.equal(detectOfficeKind({ name: "budget.xlsx" }), "spreadsheet");
  assert.equal(detectOfficeKind({ name: "brief.docx" }), "document");
  assert.equal(detectOfficeKind({ name: "deck.pptx" }), "presentation");
  assert.deepEqual(routeUploadedAsset({}, { name: "budget.xlsx", type: "application/octet-stream" }), { kind: "office", officeKind: "spreadsheet" });
});

test("presentation imports preserve a source aspect ratio", () => {
  const object = createOfficeCanvasObject({ id: "asset-id", file_url: "https://assets.example/deck" }, { name: "deck.pptx", type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
  assert.equal(object.type, "office");
  assert.equal(object.officeKind, "presentation");
  assert.equal(object.aspectRatio, 16 / 9);
  assert.equal(object.assetId, "asset-id");
});
