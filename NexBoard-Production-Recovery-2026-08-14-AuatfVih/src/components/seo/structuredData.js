// JSON-LD structured data builders for the public NexBoard site.
// Only verifiable, visible information — no fake ratings, reviews or awards.
import { PLAN_CATALOGUE } from "@nexboard/contracts";

const DOMAIN = "https://www.nexboard.ca";
const LOGO = "https://www.nexboard.ca/nexboard-logo-512.png";

export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Valentara",
    url: DOMAIN,
    logo: LOGO,
    brand: { "@type": "Brand", name: "NexBoard", logo: LOGO },
  };
}

export function webSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "NexBoard",
    url: `${DOMAIN}/`,
    publisher: { "@type": "Organization", name: "Valentara", logo: { "@type": "ImageObject", url: LOGO } },
  };
}

// Offers mirror the visible Canadian-dollar pricing catalogue.
export function softwareApplicationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "NexBoard",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web browser",
    url: `${DOMAIN}/`,
    description:
      "NexBoard is an all-in-one visual collaboration and productivity platform where individuals and teams brainstorm, organise, analyse, collaborate and present work on an intelligent infinite canvas with Valentara AI.",
    image: LOGO,
    publisher: { "@type": "Organization", name: "Valentara", logo: { "@type": "ImageObject", url: LOGO } },
    offers: [
      ...[PLAN_CATALOGUE.free, PLAN_CATALOGUE.pro, PLAN_CATALOGUE.ultra].map((plan) => ({
        "@type": "Offer", name: plan.displayName, price: String(plan.monthlyPriceCad), priceCurrency: "CAD", url: `${DOMAIN}/pricing`,
      })),
    ],
  };
}

// items: [{ name, path }] — last item is the current page.
export function breadcrumbSchema(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${DOMAIN}${it.path}`,
    })),
  };
}

// For blog posts / long-form articles (used from Chunk 5 onward).
export function articleSchema({ headline, description, image, authorName, datePublished, dateModified, path }) {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline,
    description,
    image: image || LOGO,
    author: { "@type": "Person", name: authorName || "NexBoard Team" },
    publisher: { "@type": "Organization", name: "Valentara", logo: { "@type": "ImageObject", url: LOGO } },
    datePublished,
    dateModified: dateModified || datePublished,
    mainEntityOfPage: `${DOMAIN}${path}`,
    url: `${DOMAIN}${path}`,
  };
}

export function faqPageSchema(items) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}
