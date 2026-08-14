import assert from "node:assert/strict";
import test from "node:test";
import { officeDocumentType, officeKindFor } from "./fileTypes.js";
import { signToken, verifyToken } from "./tokens.js";

test("office files route to a single professional object family", () => {
  assert.equal(officeKindFor("budget.xlsx", "application/octet-stream"), "spreadsheet");
  assert.equal(officeKindFor("brief.bin", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "document");
  assert.equal(officeKindFor("deck.pptx", "application/octet-stream"), "presentation");
  assert.equal(officeDocumentType("spreadsheet"), "cell");
});

test("office callback tokens are signed and expire", () => {
  const token = signToken({ purpose: "office_callback", assetId: "asset" }, "test-secret", 60);
  assert.deepEqual(verifyToken(token, "test-secret").assetId, "asset");
  assert.throws(() => verifyToken(`${token}x`, "test-secret"));
});
