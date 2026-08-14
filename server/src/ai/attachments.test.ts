import assert from "node:assert/strict";
import test from "node:test";
import { assertAiAttachmentPolicy } from "./attachments.js";

const capture = { id: "a", mime_type: "image/png", verified_mime_type: "image/png", metadata: { purpose: "ai_board_capture" } };

test("verified board screenshots are available without paid file ingestion", () => {
  assert.deepEqual(assertAiAttachmentPolicy({ assetIds: ["a"], fileKinds: ["screenshot"], assets: [capture], aiFileIngestion: false }), ["screenshot"]);
});

test("a client label cannot disguise an ordinary asset as a board screenshot", () => {
  assert.throws(
    () => assertAiAttachmentPolicy({ assetIds: ["a"], fileKinds: ["screenshot"], assets: [{ ...capture, metadata: {} }], aiFileIngestion: false }),
    (error: unknown) => (error as { code?: string })?.code === "AI_SCREENSHOT_PROVENANCE_INVALID",
  );
});

test("ordinary AI file analysis remains paid and asset order is exact", () => {
  assert.throws(
    () => assertAiAttachmentPolicy({ assetIds: ["a"], fileKinds: ["file"], assets: [capture], aiFileIngestion: false }),
    (error: unknown) => (error as { code?: string })?.code === "AI_FILE_ENTITLEMENT_REQUIRED",
  );
  assert.throws(
    () => assertAiAttachmentPolicy({ assetIds: ["b", "a"], fileKinds: ["screenshot", "screenshot"], assets: [capture], aiFileIngestion: true }),
    (error: unknown) => (error as { code?: string })?.code === "AI_ASSET_ACCESS_DENIED",
  );
});
