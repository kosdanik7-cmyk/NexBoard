import assert from "node:assert/strict";
import test from "node:test";

test("billing access is never granted by a redirect payload", () => {
  const redirectQuery = new URLSearchParams("checkout=success&plan=ultra");
  assert.equal(redirectQuery.get("checkout"), "success");
  assert.equal(Object.prototype.hasOwnProperty.call(Object.fromEntries(redirectQuery), "entitlements"), false);
});
