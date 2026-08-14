import React, { useState, useEffect } from "react";
import { Cookie, X } from "lucide-react";
import { getConsent, saveConsent, initAnalytics } from "@/lib/analytics";

/**
 * Non-intrusive cookie consent (bottom-left card, never blocks content).
 * Accept / reject / manage analytics; choices persist and can be reopened via
 * the "Cookie preferences" link in the footer (open-cookie-preferences event).
 */
export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    const existing = getConsent();
    if (!existing) {
      setVisible(true);
      return;
    }
    initAnalytics(); // honour a previously saved consent on load
  }, []);

  useEffect(() => {
    const open = () => {
      const c = getConsent();
      setAnalytics(c ? !!c.analytics : false);
      setShowPrefs(true);
      setVisible(true);
    };
    window.addEventListener("open-cookie-preferences", open);
    return () => window.removeEventListener("open-cookie-preferences", open);
  }, []);

  if (!visible) return null;

  const close = (choices) => {
    saveConsent(choices);
    setVisible(false);
    setShowPrefs(false);
  };

  return (
    <div className="fixed bottom-2 left-2 z-[70] w-[340px] max-w-[calc(100vw-1rem)] rounded-2xl border border-gray-200 bg-white p-3 shadow-2xl sm:bottom-4 sm:left-4 sm:p-4" role="dialog" aria-label="Cookie preferences">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <Cookie className="w-4 h-4 text-purple-600" />
          <p className="text-sm font-bold text-gray-900">Cookies on NexBoard</p>
        </div>
        <button onClick={() => close({ analytics: false })} aria-label="Reject non-essential cookies" className="p-0.5 rounded text-gray-400 hover:text-gray-600">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="mb-2 text-[11px] leading-4 text-gray-500 sm:text-xs sm:leading-relaxed">
        We use necessary cookies to make NexBoard work, and optional analytics cookies to understand how the public
        site is used. We never collect the contents of your boards. See our{" "}
        <a href="/cookies" className="text-purple-600 font-semibold hover:underline">cookie policy</a>.
      </p>

      {showPrefs && (
        <div className="mb-3 space-y-2 rounded-xl bg-gray-50 p-3">
          <label className="flex items-center justify-between text-xs text-gray-600">
            <span className="font-semibold">Necessary</span>
            <input type="checkbox" checked disabled className="accent-purple-600" />
          </label>
          <label className="flex items-center justify-between text-xs text-gray-600 cursor-pointer">
            <span className="font-semibold">Analytics</span>
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="accent-purple-600" />
          </label>
        </div>
      )}

      <div className="flex gap-1.5 sm:gap-2">
        <button onClick={() => close({ analytics: true })} className="flex-1 rounded-xl py-2 text-[11px] font-bold text-white transition-all hover:shadow-md sm:text-xs" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
          Accept all
        </button>
        {showPrefs ? (
          <button onClick={() => close({ analytics })} className="flex-1 rounded-xl border border-gray-200 py-2 text-[11px] font-bold text-gray-600 transition-colors hover:bg-gray-50 sm:text-xs">
            Save choices
          </button>
        ) : (
          <button onClick={() => close({ analytics: false })} className="flex-1 rounded-xl border border-gray-200 py-2 text-[11px] font-bold text-gray-600 transition-colors hover:bg-gray-50 sm:text-xs">
            Necessary
          </button>
        )}
        {!showPrefs && (
          <button onClick={() => setShowPrefs(true)} className="flex-1 rounded-xl border border-gray-200 py-2 text-[11px] font-bold text-gray-600 transition-colors hover:bg-gray-50 sm:text-xs">
            Manage
          </button>
        )}
      </div>
    </div>
  );
}
