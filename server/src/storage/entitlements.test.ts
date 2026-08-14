import assert from "node:assert/strict";
import test from "node:test";
import { storageWouldExceed, uploadLimitForMime } from "./entitlementRules.js";

const limits = { max_file_bytes: 100, max_image_bytes: 50, max_pdf_bytes: 80 };

test("uses plan-specific MIME limits with a general fallback", () => {
  assert.equal(uploadLimitForMime(limits, "image/png"), 50);
  assert.equal(uploadLimitForMime(limits, "application/pdf"), 80);
  assert.equal(uploadLimitForMime(limits, "text/plain"), 100);
});

test("storage boundaries allow an exact fit and reject overflow", () => {
  assert.equal(storageWouldExceed(1000, 750, 250), false);
  assert.equal(storageWouldExceed(1000, 750, 251), true);
  assert.equal(storageWouldExceed(0, 10_000, 10_000), false);
});
