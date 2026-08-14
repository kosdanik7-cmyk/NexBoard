// ─────────────────────────────────────────────────────────────────────────────
// Privacy-conscious Google Analytics 4 for the public NexBoard site.
// • Loads ONLY on the production domain AND only after analytics consent.
// • Sends page paths and named events — never canvas content, AI chats,
//   document text, meeting notes or any private project data.
// • Set the real GA4 Measurement ID below (G-XXXXXXXXXX) to activate.
// ─────────────────────────────────────────────────────────────────────────────
import { isProductionHost } from "@/lib/seoConfig";
import { track as trackVercelEvent } from "@vercel/analytics/react";

export const GA_MEASUREMENT_ID = "G-VHBQCWC7C1";
export const ANALYTICS_CONSENT_EVENT = "nexboard-analytics-consent-changed";

const CONSENT_KEY = "nexboard-cookie-consent";
let gaLoaded = false;
const browserWindow = /** @type {any} */ (window);
const SAFE_PROPERTY = /^[a-z][a-z0-9_]{0,39}$/;

function analyticsAllowed() {
  return Boolean(getConsent()?.analytics && isProductionHost());
}

function safeParams(params = {}) {
  return Object.fromEntries(Object.entries(params)
    .filter(([key, value]) => SAFE_PROPERTY.test(key) && ["string", "number", "boolean"].includes(typeof value))
    .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 100) : value]));
}

export function getConsent() {
  try {
    return JSON.parse(localStorage.getItem(CONSENT_KEY));
  } catch {
    return null;
  }
}

export function saveConsent(choices) {
  const consent = { necessary: true, analytics: Boolean(choices.analytics), date: new Date().toISOString(), version: 2 };
  localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
  if (typeof browserWindow.gtag === "function") {
    browserWindow.gtag("consent", "update", {
      analytics_storage: consent.analytics ? "granted" : "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
  }
  if (consent.analytics) initAnalytics();
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: consent }));
}

// Idempotent GA4 loader — consent-aware, production-only, no duplicate pageviews.
export function initAnalytics() {
  if (gaLoaded || !GA_MEASUREMENT_ID || !isProductionHost()) return;
  const consent = getConsent();
  if (!consent?.analytics) return;

  gaLoaded = true;
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(s);

  browserWindow.dataLayer = browserWindow.dataLayer || [];
  browserWindow.gtag = function gtag() {
    browserWindow.dataLayer.push(arguments);
  };
  browserWindow.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    wait_for_update: 500,
  });
  browserWindow.gtag("js", new Date());
  // send_page_view:false — page views are tracked manually per SPA route change
  browserWindow.gtag("config", GA_MEASUREMENT_ID, { send_page_view: false, anonymize_ip: true });
}

// SPA route tracking — path only, never query strings (no tokens/ids leak).
export function trackPageView(pathname) {
  if (!analyticsAllowed()) return;
  if (!gaLoaded) initAnalytics();
  if (typeof browserWindow.gtag !== "function") return;
  const safePath = String(pathname || "/").split(/[?#]/, 1)[0] || "/";
  browserWindow.gtag("event", "page_view", {
    page_path: safePath,
    page_location: `https://www.nexboard.ca${safePath}`,
    page_title: document.title,
  });
}

// Named events with safe, non-sensitive params only.
export function trackEvent(name, params = {}) {
  if (!analyticsAllowed() || !SAFE_PROPERTY.test(String(name))) return;
  const properties = safeParams(params);
  if (!gaLoaded) initAnalytics();
  if (typeof browserWindow.gtag === "function") browserWindow.gtag("event", name, properties);
  try { trackVercelEvent(name, properties); } catch { /* Telemetry must never interrupt product work. */ }
}
