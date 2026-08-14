import assert from "node:assert/strict";
import test from "node:test";
import { retryAfterMilliseconds, retryableStatus } from "./httpPolicy.js";

test("external retry policy retries only transient HTTP statuses", () => {
  assert.equal(retryableStatus(429), true);
  assert.equal(retryableStatus(503), true);
  assert.equal(retryableStatus(400), false);
  assert.equal(retryableStatus(401), false);
});

test("Retry-After supports seconds and HTTP dates", () => {
  assert.equal(retryAfterMilliseconds("2"), 2000);
  const future = new Date(Date.now() + 4_000).toUTCString();
  assert.ok((retryAfterMilliseconds(future) || 0) > 2_000);
});
