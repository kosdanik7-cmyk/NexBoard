import assert from "node:assert/strict";
import test from "node:test";
import { postgresConnectionString } from "./connection.js";

test("production database URLs let the explicit TLS policy control certificate handling", () => {
  const normalized = postgresConnectionString("postgresql://user:secret@example.test/postgres?sslmode=require&supa=base-pooler.x", true);
  const parsed = new URL(normalized);
  assert.equal(parsed.searchParams.has("sslmode"), false);
  assert.equal(parsed.searchParams.get("supa"), "base-pooler.x");
  assert.equal(parsed.password, "secret");
});

test("development database URLs stay untouched", () => {
  const raw = "postgresql://localhost/nexboard?sslmode=disable";
  assert.equal(postgresConnectionString(raw, false), raw);
});
