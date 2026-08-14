import test from "node:test";
import assert from "node:assert/strict";
import { bytesToMegabytes, parseDecimalCount } from "../src/components/profile/usageNumbers.js";

test("decimal bigint storage values are parsed numerically, never concatenated", () => {
  assert.equal(bytesToMegabytes(String(10 * 1024 * 1024)), 10);
  assert.equal(parseDecimalCount("10485760"), 10485760);
  assert.equal(parseDecimalCount("10not-a-number"), 0);
});

test("oversized counters are bounded to a safe finite number", () => {
  const value = parseDecimalCount("999999999999999999999999999999999999999");
  assert.equal(value, Number.MAX_SAFE_INTEGER);
  assert.equal(Number.isFinite(value), true);
});
