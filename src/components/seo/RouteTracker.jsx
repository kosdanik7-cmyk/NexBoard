import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "@/lib/analytics";

// Tracks SPA route changes (path only — never query strings or tokens).
export default function RouteTracker() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Defer so document.title reflects the new page's metadata first
    const t = setTimeout(() => trackPageView(pathname), 300);
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
}