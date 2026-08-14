import assert from "node:assert/strict";
import test from "node:test";
import { decryptToken, encryptToken } from "./tokenVault.js";

test("integration tokens are encrypted with authenticated encryption", () => {
  const encrypted = encryptToken("refresh-token", "development-secret");
  assert.ok(encrypted);
  assert.notEqual(encrypted?.toString("utf8"), "refresh-token");
  assert.equal(decryptToken(encrypted, "development-secret"), "refresh-token");
  assert.throws(() => decryptToken(encrypted, "wrong-secret"));
});
