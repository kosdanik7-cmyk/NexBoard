import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGE_SEO, SITEMAP_PATHS, SITE } from "../src/lib/seoConfig.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const shell = await readFile(join(dist, "index.html"), "utf8");
const escape = (value = "") => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const safeJson = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

function render(path) {
  const meta = PAGE_SEO[path];
  if (!meta || meta.noindex) throw new Error(`Cannot pre-render unregistered or private route: ${path}`);
  const title = meta.title || SITE.defaultTitle; const description = meta.description || SITE.defaultDescription;
  const canonical = `${SITE.domain}${path === "/" ? "/" : path}`;
  const jsonLd = (meta.structuredData || []).map((schema) => `<script type="application/ld+json">${safeJson(schema)}</script>`).join("");
  const content = `<main id="nexboard-boot" class="nexboard-boot"><article><img class="nexboard-boot__logo" src="/nexboard-logo-192.png" alt="NexBoard" width="56" height="56"><h1>${escape(title.replace(/\s*[|–-]\s*NexBoard.*$/i, ""))}</h1><p>${escape(description)}</p><nav aria-label="NexBoard"><a href="/features">Features</a> · <a href="/templates">Templates</a> · <a href="/pricing">Pricing</a> · <a href="/auth">Sign in</a></nav><span class="nexboard-boot__status">Opening NexBoard…</span></article></main>`;
  return shell
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${escape(description)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${escape(title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${escape(description)}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${escape(canonical)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${escape(title)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${escape(description)}" />`)
    .replace("</head>", `<link rel="canonical" href="${escape(canonical)}" /><meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />${jsonLd}</head>`)
    .replace(/<main id="nexboard-boot"[\s\S]*?<\/main>/, content);
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${SITEMAP_PATHS.map((path) => `  <url><loc>${SITE.domain}${path === "/" ? "/" : path}</loc><lastmod>${SITE.lastModified}</lastmod></url>`).join("\n")}\n</urlset>\n`;
await writeFile(join(dist, "sitemap.xml"), sitemap, "utf8");
await writeFile(join(root, "public", "sitemap.xml"), sitemap, "utf8");

for (const path of SITEMAP_PATHS) {
  const html = render(path);
  const destination = path === "/" ? join(dist, "index.html") : join(dist, `${path.slice(1)}.html`);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, html, "utf8");
}

console.log(`Pre-rendered ${SITEMAP_PATHS.length} public NexBoard routes.`);
