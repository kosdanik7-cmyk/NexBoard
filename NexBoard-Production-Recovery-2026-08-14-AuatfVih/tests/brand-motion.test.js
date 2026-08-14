import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("NexBoard brand marks remain stationary on every breakpoint", async () => {
  const [html, css, canvas] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../src/index.css", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/Canvas.jsx", import.meta.url), "utf8"),
  ]);
  assert.match(html, /\.nexboard-boot__logo\{[^}]*animation:none;transform:none/);
  assert.doesNotMatch(css, /\.marketing-page nav img\s*\{[^}]*animation:/);
  assert.match(css, /img\[src\*="nexboard-logo"\][\s\S]*animation-name:\s*none\s*!important;[\s\S]*transform:\s*none\s*!important;/);
  assert.doesNotMatch(canvas, /nexboard-logo-192\.png[^>]*animate-pulse/);
});
