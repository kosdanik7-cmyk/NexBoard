import React from "react";
import { useLocation } from "react-router-dom";
import SEOHead from "./SEOHead";
import { PAGE_SEO, SITE } from "@/lib/seoConfig";

/**
 * Route-driven SEO: looks up the current path in the central PAGE_SEO map and
 * applies its metadata. Unknown routes (404s, tokens, typos) default to
 * noindex so invalid URLs are never indexed. Pages can still layer extra
 * metadata (e.g. article schema) by rendering their own <SEOHead /> after this.
 */
export default function SEOManager() {
  const { pathname } = useLocation();
  const normalized =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  const meta = PAGE_SEO[normalized];

  if (!meta) {
    return (
      <SEOHead
        title={`Page Not Found – ${SITE.name}`}
        description="The page you are looking for does not exist on NexBoard."
        path={normalized}
        noindex
        nofollow
      />
    );
  }

  return (
    <SEOHead
      title={meta.title}
      description={meta.description}
      path={meta.path || normalized}
      noindex={!!meta.noindex}
      nofollow={!!meta.nofollow}
      ogType={meta.ogType || "website"}
      image={meta.image}
      structuredData={meta.structuredData}
    />
  );
}