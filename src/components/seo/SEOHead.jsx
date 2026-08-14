import { useEffect } from "react";
import { SITE, absoluteUrl, isProductionHost } from "@/lib/seoConfig";

// ── Idempotent head writers ──────────────────────────────────────────────────
function upsertMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (content == null || content === "") {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"][data-seo="true"]`);
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    el.setAttribute("data-seo", "true");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function setJsonLd(schemas) {
  document.head.querySelectorAll('script[data-seo-jsonld="true"]').forEach((s) => s.remove());
  (schemas || []).forEach((schema) => {
    if (!schema) return;
    const s = document.createElement("script");
    s.type = "application/ld+json";
    s.setAttribute("data-seo-jsonld", "true");
    s.textContent = JSON.stringify(schema);
    document.head.appendChild(s);
  });
}

/**
 * Central metadata writer for the public NexBoard site.
 * Renders nothing — applies title, description, robots, canonical, Open Graph,
 * Twitter, verification tags and JSON-LD to the document head, and keeps them
 * correct across client-side navigation.
 *
 * Non-production hosts (including Vercel previews and staging) are always noindex,nofollow
 * so preview deployments never compete with the configured production host.
 */
export default function SEOHead({
  title,
  description,
  path = "/",
  noindex = false,
  nofollow = false,
  ogType = "website",
  image,
  imageAlt,
  structuredData,
  publishedTime,
  modifiedTime,
}) {
  useEffect(() => {
    const finalTitle = title || SITE.defaultTitle;
    const finalDesc = description || SITE.defaultDescription;
    const canonical = absoluteUrl(path);
    const img = image || SITE.socialImage;
    const imgAlt = imageAlt || SITE.socialImageAlt;

    document.title = finalTitle;
    document.documentElement.setAttribute("lang", SITE.lang);

    // Robots — previews/staging are always noindex
    const prod = isProductionHost();
    const robots = !prod || noindex
      ? `noindex, ${!prod || nofollow ? "nofollow" : "follow"}`
      : "index, follow, max-image-preview:large, max-snippet:-1";
    upsertMeta("name", "robots", robots);

    upsertMeta("name", "description", finalDesc);
    upsertLink("canonical", noindex ? null : canonical);

    // Open Graph
    upsertMeta("property", "og:site_name", SITE.name);
    upsertMeta("property", "og:locale", SITE.locale);
    upsertMeta("property", "og:type", ogType);
    upsertMeta("property", "og:title", finalTitle);
    upsertMeta("property", "og:description", finalDesc);
    upsertMeta("property", "og:url", canonical);
    upsertMeta("property", "og:image", img);
    upsertMeta("property", "og:image:width", img === SITE.socialImage ? "1200" : null);
    upsertMeta("property", "og:image:height", img === SITE.socialImage ? "630" : null);
    upsertMeta("property", "og:image:alt", imgAlt);
    upsertMeta("property", "article:published_time", ogType === "article" ? publishedTime : null);
    upsertMeta("property", "article:modified_time", ogType === "article" ? (modifiedTime || publishedTime) : null);

    // Twitter / X
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", finalTitle);
    upsertMeta("name", "twitter:description", finalDesc);
    upsertMeta("name", "twitter:image", img);
    upsertMeta("name", "twitter:image:alt", imgAlt);

    // Search engine verification (rendered only when real tokens are configured)
    upsertMeta("name", "google-site-verification", SITE.googleSiteVerification || null);
    upsertMeta("name", "msvalidate.01", SITE.bingSiteVerification || null);

    setJsonLd(structuredData);
  }, [title, description, path, noindex, nofollow, ogType, image, imageAlt, structuredData, publishedTime, modifiedTime]);

  return null;
}
