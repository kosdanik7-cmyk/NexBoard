import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PAGE_SEO, SITEMAP_PATHS, SITE } from "../src/lib/seoConfig.js";
import { PUBLIC_FAQS, PUBLIC_GUIDE_PATHS } from "../src/components/marketing/publicGuideMeta.js";

const PRIVATE_PREFIXES = ["/auth", "/Dashboard", "/Canvas", "/Profile", "/Share", "/share", "/admin", "/api", "/seo-audit"];

test("public SEO routes have unique answer-ready metadata", () => {
  assert.equal(new Set(SITEMAP_PATHS).size, SITEMAP_PATHS.length);
  const titles = [];
  const descriptions = [];
  for (const path of SITEMAP_PATHS) {
    const meta = PAGE_SEO[path];
    assert.ok(meta, `missing metadata for ${path}`);
    assert.equal(Boolean(meta.noindex), false, `${path} must be indexable`);
    assert.ok(meta.title?.length >= 20 && meta.title.length <= 80, `invalid title for ${path}`);
    assert.ok(meta.description?.length >= 50 && meta.description.length <= 180, `invalid description for ${path}`);
    titles.push(meta.title);
    descriptions.push(meta.description);
  }
  assert.equal(new Set(titles).size, titles.length, "public titles must be unique");
  assert.equal(new Set(descriptions).size, descriptions.length, "public descriptions must be unique");
});

test("private application routes never enter the public sitemap", () => {
  for (const path of SITEMAP_PATHS) {
    assert.equal(PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)), false, `private route leaked: ${path}`);
  }
  assert.ok(PUBLIC_GUIDE_PATHS.every((path) => SITEMAP_PATHS.includes(path)));
});

test("robots and the generated sitemap expose only the canonical production host", async () => {
  const [robots, sitemap] = await Promise.all([
    readFile(new URL("../public/robots.txt", import.meta.url), "utf8"),
    readFile(new URL("../public/sitemap.xml", import.meta.url), "utf8"),
  ]);
  assert.match(robots, /Disallow: \/auth/);
  assert.match(robots, /Disallow: \/api/);
  assert.match(robots, new RegExp(`Sitemap: ${SITE.domain.replaceAll(".", "\\.")}\\/sitemap\\.xml`));
  assert.doesNotMatch(sitemap, /\/(Dashboard|Canvas|Profile|Share|auth|api)(<|\/)/);
  assert.match(sitemap, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  assert.equal((sitemap.match(/<url>/g) || []).length, SITEMAP_PATHS.length);
});

test("FAQ structured content is substantive and visible-source compatible", () => {
  assert.ok(PUBLIC_FAQS.length >= 8);
  for (const [question, answer] of PUBLIC_FAQS) {
    assert.match(question, /\?$/);
    assert.ok(answer.length >= 45);
  }
});
