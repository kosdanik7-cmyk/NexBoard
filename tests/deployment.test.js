import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("retired service worker clears old application caches", async () => {
  const worker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(worker, /registration\.unregister\(\)/);
  assert.match(worker, /key\.startsWith\("nexboard-"\)/);
  assert.doesNotMatch(worker, /addEventListener\("fetch"/);
});

test("Vercel release keeps stable entry assets and legacy recovery routes", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const entryHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.deepEqual(config.rewrites.at(-1), { source: "/(.*)", destination: "/index" });
  assert.ok(config.rewrites.some(({ source, destination }) => source === "/assets/index-CvW9_W7_.js" && destination === "/assets/app.js"));
  assert.ok(config.headers.some(({ source, headers }) => source === "/sw.js" && headers.some(({ key, value }) => key === "Cache-Control" && value.includes("no-store"))));
  assert.match(entryHtml, /<h1>NexBoard<\/h1>/);
  assert.match(entryHtml, /intelligent infinite canvas/);
  assert.match(entryHtml, /https:\/\/www\.nexboard\.ca/);
});

test("Google authentication callback is owned by the Vercel application", async () => {
  const authClient = await readFile(new URL("../src/api/backend/authClient.js", import.meta.url), "utf8");
  const entrypoint = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
  assert.match(authClient, /window\.location\.origin/);
  assert.match(authClient, /\/auth\/callback/);
  assert.doesNotMatch(authClient, /app\.base44\.com\/api\/apps\/auth/);
  assert.doesNotMatch(authClient, /from_url/);
  assert.match(authClient, /auth\/v1\/settings/);
  assert.match(authClient, /external\?\.google/);
  assert.doesNotMatch(authClient, /Base44/);
  assert.doesNotMatch(authClient, /from "\.\.\/base44Client"/);
  assert.match(entrypoint, /window\.location\.pathname === '\/'/);
  assert.match(entrypoint, /authQuery\.has\('code'\)/);
  assert.match(entrypoint, /window\.location\.replace\(`\/auth\/callback/);
  assert.doesNotMatch(entrypoint, /localhost/);
});

test("Vercel release includes the independent same-origin API", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const apiHandler = await readFile(new URL("../api/index.ts", import.meta.url), "utf8");
  const backendConfig = await readFile(new URL("../src/api/backend/config.js", import.meta.url), "utf8");
  assert.match(config.buildCommand, /@nexboard\/server/);
  assert.match(apiHandler, /buildApp/);
  assert.match(apiHandler, /searchParams\.get\("path"\)/);
  assert.ok(config.rewrites.some(({ source, destination }) => source === "/api/:path*" && destination === "/api?path=:path*"));
  assert.match(backendConfig, /window\.location\.origin}\/api/);
  assert.match(backendConfig, /VITE_SUPABASE_ANON_KEY/);
});
