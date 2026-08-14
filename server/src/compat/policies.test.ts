import assert from "node:assert/strict";
import test from "node:test";
import { compatPolicy, validateCompatMutation } from "./policies.js";

test("compatibility policies reject ownership and scope changes", () => {
  const policy = compatPolicy("ChatMessage");
  assert.throws(() => validateCompatMutation(policy, "update", { project_id: "changed" }), /server-managed/);
  assert.throws(() => validateCompatMutation(policy, "update", { owner_id: "changed" }), /server-managed/);
  assert.doesNotThrow(() => validateCompatMutation(policy, "update", { body: "Edited safely" }));
});

test("server-managed compatibility concepts cannot be forged", () => {
  const policy = compatPolicy("AIUsage");
  assert.throws(() => validateCompatMutation(policy, "create", { content: "fake usage" }), /server-managed/);
});
