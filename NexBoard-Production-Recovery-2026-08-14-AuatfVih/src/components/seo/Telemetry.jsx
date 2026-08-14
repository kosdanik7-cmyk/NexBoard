import React, { useEffect, useState } from "react";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { ANALYTICS_CONSENT_EVENT, getConsent } from "@/lib/analytics";
import { isProductionHost } from "@/lib/seoConfig";

function privatePath(pathname = "") {
  return /^(?:\/auth|\/dashboard|\/canvas|\/profile|\/share|\/upgrade|\/seo-audit|\/admin)(?:\/|$)/i.test(pathname);
}

function sanitizeTelemetry(event) {
  if (!event?.url) return event;
  try {
    const url = new URL(event.url, window.location.origin);
    url.search = "";
    url.hash = "";
    return { ...event, url: `${url.origin}${url.pathname}`, ...(privatePath(url.pathname) ? { route: "/app" } : {}) };
  } catch {
    return null;
  }
}

/** Consent-gated, content-free performance and traffic telemetry. */
export default function Telemetry() {
  const [enabled, setEnabled] = useState(() => Boolean(getConsent()?.analytics && isProductionHost()));

  useEffect(() => {
    const update = () => setEnabled(Boolean(getConsent()?.analytics && isProductionHost()));
    window.addEventListener(ANALYTICS_CONSENT_EVENT, update);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, update);
  }, []);

  if (!enabled) return null;
  return (
    <>
      <Analytics beforeSend={sanitizeTelemetry} />
      <SpeedInsights beforeSend={sanitizeTelemetry} />
    </>
  );
}
