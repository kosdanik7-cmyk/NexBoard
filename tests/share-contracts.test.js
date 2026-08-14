import test from "node:test";
import assert from "node:assert/strict";
import { shareDtoToEditableSettings, toShareConfigurationInput } from "../src/api/backend/shareContracts.js";

test("admin share DTO maps only editable settings", () => {
  const draft = shareDtoToEditableSettings({
    enabled: true,
    visibility: "public_link",
    id: "read-only-id",
    url: "https://www.nexboard.ca/share/read-only-token",
    permission: "comment",
    protected: true,
    code: "ABC123",
    accessVersion: "7",
    visitCount: 14,
    updatedAt: "2026-08-14T00:00:00.000Z",
    allowCopy: true,
  });
  assert.deepEqual(Object.keys(draft).sort(), [
    "allowCopy", "allowDownload", "allowPrint", "allowedEmailDomains", "contactOwnerMessage", "discloseTitleBeforeAuth",
    "expiresAt", "permission", "portalBranding", "presentationOnly", "protectWithCode", "requestGuestIdentity", "reviewSettings", "visitorLimit",
  ].sort());
  assert.equal(draft.permission, "comment");
  assert.equal(draft.protectWithCode, true);
  assert.equal(draft.allowCopy, true);
});

test("write serializer strips computed and read-only fields", () => {
  const input = toShareConfigurationInput({
    permission: "view",
    protectWithCode: false,
    enabled: true,
    visibility: "public_link",
    id: "read-only-id",
    url: "https://example.invalid",
    code: "SECRET",
  });
  for (const field of ["enabled", "visibility", "id", "url", "code", "protected", "accessVersion", "visitCount", "updatedAt"]) {
    assert.equal(Object.prototype.hasOwnProperty.call(input, field), false, field);
  }
});
