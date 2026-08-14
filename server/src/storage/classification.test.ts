import assert from "node:assert/strict";
import test from "node:test";
import { classifyStorageAsset, normalizeMimeType } from "./classification.js";

const zip = Buffer.from("504b030414000000", "hex");

test("normalizes common MIME aliases", () => {
  assert.equal(normalizeMimeType("image/jpg"), "image/jpeg");
  assert.equal(normalizeMimeType("audio/x-m4a"), "audio/mp4");
});

test("classifies supported assets without falling into Other", () => {
  const fixtures = [
    [{ originalName: "photo.jpg", mimeType: "image/jpg" }, "images"],
    [{ originalName: "movie.mov", mimeType: "video/quicktime" }, "video"],
    [{ originalName: "voice.m4a", mimeType: "audio/x-m4a" }, "audio"],
    [{ originalName: "paper.pdf", mimeType: "application/octet-stream", signature: Buffer.from("%PDF-1.7") }, "pdfs"],
    [{ originalName: "brief.docx", mimeType: "application/zip", signature: zip }, "office_documents"],
    [{ originalName: "budget.xlsx", mimeType: "application/zip", signature: zip }, "spreadsheets"],
    [{ originalName: "data.csv", mimeType: "text/csv" }, "spreadsheets"],
    [{ originalName: "main.ts", mimeType: "text/plain" }, "code_text"],
    [{ originalName: "portable-board.nexboard", mimeType: "application/x-nexboard" }, "code_text"],
  ] as const;
  for (const [input, expected] of fixtures) assert.equal(classifyStorageAsset(input).category, expected);
});

test("generated previews are tracked separately and not billed twice", () => {
  const result = classifyStorageAsset({ originalName: "thumb.webp", mimeType: "image/webp", purpose: "thumbnail" });
  assert.equal(result.category, "derivatives");
  assert.equal(result.countsTowardQuota, false);
});
