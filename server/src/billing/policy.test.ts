import assert from "node:assert/strict";
import test from "node:test";
import { checkoutIdempotencyKey, subscriptionHasAccess } from "./policy.js";

test("checkout idempotency is scoped to one explicit operation", () => {
  const workspace = "98059502-74ea-4b04-85a6-4b9c75df738c";
  assert.equal(checkoutIdempotencyKey(workspace, "attempt-a"), `checkout:${workspace}:attempt-a`);
  assert.notEqual(checkoutIdempotencyKey(workspace, "attempt-a"), checkoutIdempotencyKey(workspace, "attempt-b"));
});

test("past-due access ends at the catalogue grace boundary", () => {
  const now = new Date("2026-08-08T12:00:00Z");
  assert.equal(subscriptionHasAccess({ status: "active", now }), true);
  assert.equal(subscriptionHasAccess({ status: "trialing", now }), true);
  assert.equal(subscriptionHasAccess({ status: "past_due", periodEnd: new Date("2026-08-04T12:00:00Z"), gracePeriodDays: 7, now }), true);
  assert.equal(subscriptionHasAccess({ status: "past_due", periodEnd: new Date("2026-08-01T12:00:00Z"), gracePeriodDays: 7, now }), false);
  assert.equal(subscriptionHasAccess({ status: "canceled", now }), false);
});
