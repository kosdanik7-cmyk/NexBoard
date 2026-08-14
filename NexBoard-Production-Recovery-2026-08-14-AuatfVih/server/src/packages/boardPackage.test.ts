import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import JSZip from "jszip";
import { derivePackageKey, encryptPackage, parseBoardPackage } from "./boardPackage.js";

const sha = (value: Buffer) => createHash("sha256").update(value).digest("hex");

async function fixture(asset = Buffer.from("hello"), options: { assetMode?: "embedded" | "referenced" | "none"; objects?: Array<Record<string, unknown>> } = {}) {
  const assetMode = options.assetMode || "embedded";
  const path = "assets/7e69c5ca-2b2a-4978-af73-d50a13d9c799/readme.txt";
  const assets = assetMode === "none" ? [] : [{ id: "7e69c5ca-2b2a-4978-af73-d50a13d9c799", originalName: "readme.txt", mimeType: "text/plain", sizeBytes: asset.length, sha256: sha(asset), metadata: {}, ...(assetMode === "embedded" ? { contentPath: path } : {}) }];
  const data = {
    project: { name: "Portable board", description: "", boardTheme: {}, settings: {} },
    objects: options.objects || [{ id: "note-1", type: "sticky", x: 1, y: 2 }], records: [], comments: [], branches: [], snapshots: [], assets,
  };
  const board = Buffer.from(JSON.stringify(data));
  const manifest = {
    format: "nexboard", schemaVersion: 2, sourceProjectId: "e84ec8ec-0fd9-4f7e-9a8b-2c6cf27fca88", sourceWorkspaceId: "9c55185e-9d19-42c6-93d0-d0f65e6164df",
    exportedAt: "2026-08-09T00:00:00.000Z", mode: "board", assetMode, appVersion: "test", checksum: sha(board),
    counts: { objects: data.objects.length, records: 0, comments: 0, branches: 0, snapshots: 0, assets: assets.length },
    entries: { "board.json": { sha256: sha(board), sizeBytes: board.length }, ...(assetMode === "embedded" ? { [path]: { sha256: sha(asset), sizeBytes: asset.length } } : {}) },
  };
  const zip = new JSZip(); zip.file("manifest.json", JSON.stringify(manifest)); zip.file("board.json", board); if (assetMode === "embedded") zip.file(path, asset);
  return Buffer.from(await zip.generateAsync({ type: "uint8array" }));
}

test("v2 Board Packages are ZIP containers with verified binary assets", async () => {
  const parsed = await parseBoardPackage(await fixture());
  assert.equal(parsed.schemaVersion, 2);
  assert.equal(parsed.data.objects[0]?.id, "note-1");
  assert.equal(Buffer.from(parsed.data.assets[0]!.contentBase64!, "base64").toString(), "hello");
});

test("password-protected Board Packages use authenticated encryption", async () => {
  const password = "correct horse battery staple"; const salt = Buffer.alloc(16, 7); const plain = await fixture();
  const encrypted = encryptPackage(plain, derivePackageKey(password, salt), salt);
  assert.equal((await parseBoardPackage(encrypted, password)).schemaVersion, 2);
  await assert.rejects(() => parseBoardPackage(encrypted, "wrong password"), /incorrect|modified/i);
});

test("Board Package import rejects modified embedded assets", async () => {
  const zipBytes = await fixture(); const zip = await JSZip.loadAsync(zipBytes);
  zip.file("assets/7e69c5ca-2b2a-4978-af73-d50a13d9c799/readme.txt", "tampered");
  const modified = Buffer.from(await zip.generateAsync({ type: "uint8array" }));
  await assert.rejects(() => parseBoardPackage(modified), /failed verification/i);
});

test("Board Packages round-trip every canvas tool type and referenced assets", async () => {
  const types = ["sticky", "textbox", "doc", "sheet", "checklist", "image", "video", "widget", "timeline", "graph", "code", "task", "voicenote", "audio", "file", "pdf", "office", "presentation", "codepreview", "group", "drawing", "shape", "pincomment"];
  const objects = types.map((type, index) => ({ id: `${type}-${index}`, type, x: index * 10, y: index * 5, custom: { "cell:A1": "value", "src/main.ts": "export {}" } }));
  const parsed = await parseBoardPackage(await fixture(Buffer.from("referenced"), { assetMode: "referenced", objects }));
  assert.deepEqual(parsed.data.objects.map((object) => object.type), types);
  assert.equal(parsed.data.assets[0]?.contentBase64, undefined);
});
