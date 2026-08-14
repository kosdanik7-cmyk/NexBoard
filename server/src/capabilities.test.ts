import assert from "node:assert/strict";
import test from "node:test";
import { publicCapabilities } from "./capabilities.js";

test("public capabilities never expose provider secrets", () => {
  const value = publicCapabilities();
  assert.equal(value.topology.api, "same-origin");
  assert.equal(value.core.sync, true);
  const serialized = JSON.stringify(value);
  for (const forbidden of ["secretKey", "clientSecret", "accessToken", "refreshToken", "apiKey"]) {
    assert.equal(serialized.includes(forbidden), false);
  }
});

test("provider capabilities fail closed when configuration is incomplete", () => {
  const value = publicCapabilities();
  assert.equal(value.providers.ai.available, true);
  assert.equal(value.providers.ai.state, "available");
  assert.equal(value.providers.ai.mode, "local");
  assert.equal(value.providers.objectStorage.available, true);
  assert.equal(value.providers.objectStorage.state, "available");
  assert.equal(value.providers.objectStorage.mode, "supabase");
  for (const [name, status] of Object.entries(value.providers)) {
    if (name === "ai" || name === "objectStorage") continue;
    assert.equal(status.available, false);
    assert.equal(status.state, "not_configured");
  }
});
