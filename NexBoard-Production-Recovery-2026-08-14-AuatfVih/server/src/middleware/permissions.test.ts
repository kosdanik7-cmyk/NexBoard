import assert from "node:assert/strict";
import test from "node:test";
import { roleAllows } from "./roleRules.js";

test("project roles only inherit capabilities downward", () => {
  assert.equal(roleAllows("owner", "admin"), true);
  assert.equal(roleAllows("admin", "editor"), true);
  assert.equal(roleAllows("editor", "commenter"), true);
  assert.equal(roleAllows("commenter", "editor"), false);
  assert.equal(roleAllows("viewer", "commenter"), false);
  assert.equal(roleAllows(null, "viewer"), false);
});
