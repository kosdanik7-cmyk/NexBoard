import test from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, {
  APP_URL: "https://app.example.test",
  API_URL: "https://app.example.test/api",
  ADMIN_URL: "https://admin.example.test",
  CORS_ORIGINS: "https://app.example.test",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "publishable-test-key",
  SUPABASE_SECRET_KEY: "secret-test-key",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
});

const { localValentara } = await import("./valentara.js");

const request = (message: string, plan = "free") => localValentara({
  prompt: `Project: "Launch" | Objects: 2 (1 sticky, 1 task)\n\nCURRENTLY SELECTED: 1 object(s) — ids: selected-1.\n\nUSER: ${message}`,
  maxTokens: 1000,
}, plan) as Record<string, any>;

test("key-free Valentara creates useful board actions", () => {
  const result = request("create 3 tasks for research, design, launch");
  assert.equal(result.mode, "apply");
  assert.equal(result.objects.length, 3);
  assert.deepEqual(result.objects.map((object: Record<string, unknown>) => object.type), ["task", "task", "task"]);
});

test("key-free Valentara protects destructive selection changes with approval", () => {
  const result = request("delete the selected object");
  assert.equal(result.mode, "plan");
  assert.deepEqual(result.operations, [{ op: "delete", id: "selected-1" }]);
});

test("visual generation respects the server-derived plan", () => {
  assert.equal(request("create an image of launch", "free").objects.length, 0);
  const pro = request("create an image of launch", "pro");
  assert.equal(pro.objects[0].type, "image");
  assert.match(pro.objects[0].src, /^data:image\/svg\+xml/);
  const business = request("create an image of launch", "business");
  assert.equal(business.objects[0].type, "image");
  assert.match(business.objects[0].src, /^data:image\/svg\+xml/);
});
