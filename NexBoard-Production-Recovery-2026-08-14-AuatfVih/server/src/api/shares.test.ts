import assert from "node:assert/strict";
import test from "node:test";

Object.assign(process.env, {
  NODE_ENV: "test",
  APP_URL: "https://app.example.test",
  API_URL: "https://api.example.test",
  ADMIN_URL: "https://admin.example.test",
  CORS_ORIGINS: "https://app.example.test",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
  SUPABASE_SECRET_KEY: "test-secret-key",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:6543/test",
});

test("public share status uses a strict metadata whitelist", async () => {
  const { publicShareStatusDto } = await import("./shares.js");
  const dto = publicShareStatusDto({
    id: "share-secret-id",
    project_id: "project-secret-id",
    workspace_id: "workspace-secret-id",
    project_name: "Client review",
    project_revision: "91",
    board_theme: { internal: true },
    token_hash: "secret-token-hash",
    token_ciphertext: "secret-token",
    enabled: true,
    permission: "review",
    access_version: "5",
    code_hash: "secret-code-hash",
    code_salt: "secret-salt",
    code_ciphertext: "secret-code",
    code_regenerated_at: new Date().toISOString(),
    expires_at: null,
    visitor_limit: null,
    visit_count: 4,
    allowed_email_domains: ["private.example"],
    request_guest_identity: true,
    disclose_title_before_auth: false,
    allow_download: false,
    allow_copy: false,
    allow_print: false,
    presentation_only: false,
    contact_owner_message: "Ask the project owner for help.",
    portal_branding: { accentColor: "#6633CC", unsafeHtml: "<script>" },
    review_settings: { privateChecklist: true },
    updated_at: new Date().toISOString(),
    revoked_at: null,
  });
  assert.deepEqual(Object.keys(dto).sort(), ["collaborationMessage", "contactOwnerMessage", "expiresAt", "permission", "portalBranding", "requestGuestIdentity", "requiresCode", "state", "title"].sort());
  assert.equal(dto.title, null);
  assert.deepEqual(dto.portalBranding, { accentColor: "#6633CC" });
  const serialized = JSON.stringify(dto);
  for (const secret of ["share-secret-id", "project-secret-id", "workspace-secret-id", "secret-token", "secret-code", "private.example", "privateChecklist"]) {
    assert.equal(serialized.includes(secret), false);
  }
});
