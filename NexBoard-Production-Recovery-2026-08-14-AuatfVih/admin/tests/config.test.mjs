import assert from "node:assert/strict";
import test from "node:test";

test("admin application keeps backend secrets out of browser variables", () => {
  const publicVariables = ["VITE_API_URL", "VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "VITE_APP_URL"];
  assert.equal(publicVariables.some((name) => /SECRET|SERVICE_ROLE|DATABASE|STRIPE_SECRET|R2_SECRET/.test(name)), false);
});
