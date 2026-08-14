import assert from "node:assert/strict";
import test from "node:test";
import { PLAN_CATALOGUE, PLAN_CATALOGUE_VERSION, getPlan, planEntitlements } from "./plans.js";

test("the versioned plan catalogue contains every production plan", () => {
  assert.equal(PLAN_CATALOGUE_VERSION, 4);
  assert.deepEqual(Object.keys(PLAN_CATALOGUE), ["free", "pro", "ultra", "business", "enterprise"]);
  assert.equal(getPlan("unknown").id, "free");
});

test("ordinary uploads are available on every plan while AI file ingestion is paid", () => {
  for (const plan of Object.values(PLAN_CATALOGUE)) assert.ok(plan.maxFilesPerUpload > 0);
  assert.equal(PLAN_CATALOGUE.free.aiFileIngestion, false);
  assert.equal(PLAN_CATALOGUE.pro.aiFileIngestion, true);
  assert.equal(PLAN_CATALOGUE.ultra.aiFileIngestion, true);
  assert.equal(PLAN_CATALOGUE.business.aiFileIngestion, true);
});

test("database entitlements are derived from the same catalogue", () => {
  const free = planEntitlements("free");
  assert.equal(free.storage_bytes, 256 * 1024 * 1024);
  assert.equal(free.ai_monthly_requests, 20);
  assert.equal(free.ai_file_ingestion, false);
  assert.equal(free.project_limit, 10);
});

test("business plan keeps seat-pooled allowances and platform features explicit", () => {
  const plan = PLAN_CATALOGUE.business;
  const entitlements = planEntitlements("business");
  assert.equal(plan.monthlyPriceCad, 36);
  assert.equal(plan.annualMonthlyPriceCad, 29);
  assert.equal(plan.minimumPaidSeats, 2);
  assert.equal(entitlements.storage_bytes_per_seat, 50 * 1024 ** 3);
  assert.equal(entitlements.ai_monthly_requests_per_seat, 1000);
  assert.equal(entitlements.api_platform, true);
  assert.equal(entitlements.branded_exports, true);
  assert.equal(planEntitlements("ultra").api_platform, false);
});

test("public pricing promises match server entitlements", () => {
  assert.equal(PLAN_CATALOGUE.free.collaboratorLimit, 3);
  assert.equal(PLAN_CATALOGUE.ultra.projectLimit, null);
  assert.notEqual(PLAN_CATALOGUE.free.aiModelLabel, PLAN_CATALOGUE.pro.aiModelLabel);
  assert.equal(planEntitlements("free").watermark_branding, false);
  assert.equal(planEntitlements("ultra").watermark_branding, false);
  assert.equal(planEntitlements("business").watermark_branding, true);
  assert.equal(planEntitlements("enterprise").api_platform, true);
});
