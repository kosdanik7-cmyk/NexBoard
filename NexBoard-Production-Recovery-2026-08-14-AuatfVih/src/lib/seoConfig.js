// ─────────────────────────────────────────────────────────────────────────────
// Central SEO configuration for the public NexBoard website.
// Every public page's metadata lives here — no page hard-codes its own tags.
// Rendered by <SEOManager /> (route-driven) via <SEOHead /> (head writer).
// ─────────────────────────────────────────────────────────────────────────────
import {
  organizationSchema,
  webSiteSchema,
  softwareApplicationSchema,
  breadcrumbSchema,
  faqPageSchema,
} from "../components/seo/structuredData.js";
import { FEATURES } from "../components/marketing/featurePages.js";
import { SOLUTIONS } from "../components/marketing/solutionPages.js";
import { INTEGRATIONS } from "../components/marketing/integrationPages.js";
import { PUBLIC_FAQS, PUBLIC_GUIDE_META, PUBLIC_GUIDE_PATHS } from "../components/marketing/publicGuideMeta.js";

export const SITE = {
  name: "NexBoard",
  organization: "Valentara",
  domain: "https://www.nexboard.ca",
  defaultTitle: "NexBoard | Intelligent Infinite Canvas for Teams",
  defaultDescription:
    "Brainstorm, plan, collaborate, analyse data and present projects on one intelligent infinite canvas with NexBoard.",
  logo: "https://www.nexboard.ca/nexboard-logo-512.png",
  socialImage: "https://www.nexboard.ca/nexboard-social.png",
  socialImageAlt: "NexBoard — intelligent infinite canvas for teams",
  themeColor: "#1e3a5f",
  locale: "en_CA",
  lang: "en",
  lastModified: "2026-08-08",
  // Official social profiles — add real URLs only when they exist (never invent).
  sameAs: [],
  // Search engine verification tokens — paste the real values here once obtained
  // from Google Search Console (HTML tag method, property: the production host) and
  // Bing Webmaster Tools. Left empty, no tag is rendered.
  googleSiteVerification: "",
  bingSiteVerification: "",
};

// Production check: only the real domain gets index directives + canonical
// authority. Base44 previews / staging always resolve to noindex,nofollow.
export function isProductionHost() {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "nexboard-silk.vercel.app" || h === "nexboard.ca" || h === "www.nexboard.ca";
}

export function absoluteUrl(path = "/") {
  return `${SITE.domain}${path.startsWith("/") ? path : `/${path}`}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Route → metadata map. Keys are canonical lowercase paths.
// noindex routes are private / low-value; they still require authentication —
// noindex is not a security mechanism.
// ─────────────────────────────────────────────────────────────────────────────
export const PAGE_SEO = {
  "/": {
    title: "NexBoard | Intelligent Infinite Canvas for Teams",
    description: SITE.defaultDescription,
    structuredData: [organizationSchema(), webSiteSchema(), softwareApplicationSchema()],
  },
  "/pricing": {
    title: "NexBoard Pricing | Free, Pro, Ultra and Enterprise Plans",
    description:
      "Compare NexBoard Free, Pro, Ultra and Enterprise plans for AI tools, collaboration, storage, presentations, graphs and large project workspaces.",
    structuredData: [softwareApplicationSchema()],
  },
  "/templates": {
    title: "NexBoard Templates | Smart Workspaces for Any Project",
    description:
      "Start faster with NexBoard templates for project planning, research, meetings, software development, presentations and team collaboration.",
  },
  "/valentara-ai": {
    title: "Valentara AI | Intelligent Canvas Assistant by NexBoard",
    description:
      "Meet Valentara AI, the intelligent NexBoard assistant that can understand, organise and transform content directly on your canvas.",
  },
  "/about": {
    title: "About NexBoard | The Visual Workspace by Valentara",
    description:
      "Learn about NexBoard, the all-in-one visual collaboration platform by Valentara, and the team behind the intelligent infinite canvas.",
    structuredData: [organizationSchema()],
  },
  "/contact": {
    title: "Contact NexBoard | Sales, Support and General Enquiries",
    description:
      "Get in touch with the NexBoard team for sales questions, product support, partnership opportunities and general enquiries.",
  },
  "/help": {
    title: "NexBoard Help Centre | Guides, Tutorials and Support",
    description:
      "Browse NexBoard guides and tutorials covering canvas tools, Valentara AI, graphs, presenter mode, sharing, integrations and more.",
  },
  "/blog": {
    title: "NexBoard Blog | Visual Collaboration, AI and Productivity",
    description:
      "Articles from the NexBoard team on visual collaboration, AI-assisted work, productivity techniques and getting more from your infinite canvas.",
  },
  "/changelog": {
    title: "NexBoard Changelog | Product Updates and New Features",
    description:
      "Follow every NexBoard product update: new canvas tools, Valentara AI improvements, collaboration features, integrations and fixes.",
  },
  "/status": {
    title: "NexBoard Status | Platform and Service Availability",
    description:
      "Check the current availability of NexBoard services, including the canvas platform, collaboration, AI features and integrations.",
  },
  "/careers": {
    title: "NexBoard Careers | Join Valentara",
    description:
      "Explore careers at Valentara and help build NexBoard, the intelligent infinite canvas used by teams, students and creators.",
  },
  "/press": {
    title: "NexBoard Press | News, Media and Brand Resources",
    description:
      "Press information for NexBoard by Valentara: product descriptions, brand assets, media resources and press contact details.",
  },
  "/privacy": {
    title: "NexBoard Privacy Policy",
    description:
      "Read how NexBoard collects, uses and protects your information, including account data, workspace content and cookies.",
  },
  "/terms": {
    title: "NexBoard Terms of Service",
    description:
      "The terms and conditions that govern your use of NexBoard, including accounts, subscriptions, acceptable use and content ownership.",
  },
  "/cookies": {
    title: "NexBoard Cookie Policy",
    description:
      "Learn which cookies NexBoard uses, why they are needed and how you can manage your cookie preferences.",
  },
  "/features": {
    title: "NexBoard Features | Visual Collaboration, AI, Graphs and More",
    description:
      "Explore every NexBoard feature: the infinite canvas, Valentara AI, real-time collaboration, graphs, tasks, presentations, meetings, PDFs and more.",
    structuredData: [breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Features", path: "/features" }])],
  },
  "/enterprise": {
    title: "NexBoard Enterprise | Visual Collaboration at Scale",
    description:
      "NexBoard Enterprise includes every Ultra feature plus team management, organisation-wide branding, access controls, priority support and custom arrangements.",
    structuredData: [breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Enterprise", path: "/enterprise" }])],
  },
  "/seo-audit": { title: "SEO Audit – NexBoard Admin", noindex: true, nofollow: true },
  "/auth": { title: "Sign In or Create an Account – NexBoard", description: "Sign in to NexBoard or create a new workspace account.", noindex: true, nofollow: true },
  "/admin": { title: "Control Center – NexBoard", description: "NexBoard administration console.", noindex: true, nofollow: true },

  // ── Private / low-value routes: always noindex (auth still protects them) ──
  "/Dashboard": { title: "Dashboard – NexBoard", noindex: true },
  "/Canvas": { title: "Workspace – NexBoard", noindex: true },
  "/Profile": { title: "Account Settings – NexBoard", noindex: true },
  "/Share": { title: "Shared Board – NexBoard", noindex: true },
  "/share": { title: "Shared Board – NexBoard", noindex: true },
  "/share/": { title: "Shared Board – NexBoard", noindex: true },
  "/UpgradeProSuccess": { title: "Upgrade Complete – NexBoard", noindex: true },
  "/UpgradeUltraSuccess": { title: "Upgrade Complete – NexBoard", noindex: true },
};

// Legacy capitalised URLs → canonical lowercase equivalents (client-side
// permanent redirects; no chains — every old path maps straight to final URL).
// ─────────────────────────────────────────────────────────────────────────────
// Auto-generated metadata for feature / solution / integration pages — driven
// by the same data files that render the pages, so titles, descriptions and
// breadcrumb schema always match visible content.
// ─────────────────────────────────────────────────────────────────────────────
FEATURES.forEach((f) => {
  PAGE_SEO[`/features/${f.slug}`] = {
    title: f.seoTitle,
    description: f.seoDescription,
    structuredData: [breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: f.name, path: `/features/${f.slug}` },
    ])],
  };
});
SOLUTIONS.forEach((s) => {
  PAGE_SEO[`/solutions/${s.slug}`] = {
    title: s.seoTitle,
    description: s.seoDescription,
    structuredData: [breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Solutions", path: "/" },
      { name: s.name, path: `/solutions/${s.slug}` },
    ])],
  };
});
INTEGRATIONS.forEach((i) => {
  PAGE_SEO[`/integrations/${i.slug}`] = {
    title: i.seoTitle,
    description: i.seoDescription,
    structuredData: [breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Integrations", path: "/" },
      { name: i.name, path: `/integrations/${i.slug}` },
    ])],
  };
});
PUBLIC_GUIDE_META.forEach(([path, eyebrow, title, description]) => {
  PAGE_SEO[path] = {
    title: `${title} | NexBoard`,
    description,
    structuredData: [
      breadcrumbSchema([{ name: "Home", path: "/" }, { name: eyebrow, path }]),
      ...(path === "/faq" ? [faqPageSchema(PUBLIC_FAQS)] : []),
    ],
  };
});

// Canonical public URL inventory — mirrors public/sitemap.xml and powers the
// admin SEO audit + IndexNow submissions. Update sitemap.xml when this changes.
export const SITEMAP_PATHS = [
  "/", "/pricing", "/enterprise", "/templates", "/valentara-ai", "/about", "/contact",
  "/help", "/blog", "/changelog", "/status", "/careers", "/press", "/privacy", "/terms", "/cookies",
  "/features",
  ...FEATURES.map((f) => `/features/${f.slug}`),
  ...SOLUTIONS.map((s) => `/solutions/${s.slug}`),
  ...INTEGRATIONS.map((i) => `/integrations/${i.slug}`),
  ...PUBLIC_GUIDE_PATHS,
];

export const LEGACY_REDIRECTS = [
  ["/Pricing", "/pricing"],
  ["/ValentaraAI", "/valentara-ai"],
  ["/About", "/about"],
  ["/Blog", "/blog"],
  ["/Careers", "/careers"],
  ["/Press", "/press"],
  ["/HelpCenter", "/help"],
  ["/Contact", "/contact"],
  ["/Status", "/status"],
  ["/Templates", "/templates"],
  ["/Changelog", "/changelog"],
  ["/PrivacyPolicy", "/privacy"],
  ["/TermsOfService", "/terms"],
  ["/CookiePolicy", "/cookies"],
  ["/Home", "/"],
];
