import assert from "node:assert/strict";
import test from "node:test";
import { adminAllows } from "./capabilities.js";

test("administrative roles receive only their endpoint capabilities", () => {
  assert.equal(adminAllows("support", "users.manage"), true);
  assert.equal(adminAllows("support", "billing.manage"), false);
  assert.equal(adminAllows("billing", "billing.manage"), true);
  assert.equal(adminAllows("analyst", "users.manage"), false);
  assert.equal(adminAllows("owner", "security.audit"), true);
});
