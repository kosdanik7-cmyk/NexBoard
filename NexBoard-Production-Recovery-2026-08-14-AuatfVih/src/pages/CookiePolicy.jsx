import React, { useState } from "react";
import PageShell from "@/components/home/PageShell";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp } from "lucide-react";

const cookieTypes = [
  {
    type: "Strictly Necessary Cookies",
    required: true,
    canDisable: false,
    desc: "These cookies are essential for NexBoard to function. Without them, core features like login, session management, and security protections would not work. They are set in direct response to your actions and cannot be disabled.",
    examples: [
      { name: "nexboard_session", purpose: "Maintains your login session between page loads", expiry: "Session (browser close)" },
      { name: "nexboard_csrf", purpose: "Prevents cross-site request forgery attacks", expiry: "Session" },
      { name: "nexboard_pref", purpose: "Stores your essential UI preferences (e.g. sidebar state)", expiry: "1 year" },
    ],
  },
  {
    type: "Performance & Analytics Cookies",
    required: false,
    canDisable: true,
    desc: "After you opt in, Google Analytics 4, Vercel Web Analytics, and Vercel Speed Insights help us understand public-page usage and performance. NexBoard never sends canvas text, filenames, document contents, prompts, or file contents to these providers.",
    examples: [
      { name: "_ga", purpose: "Used by Google Analytics 4 to distinguish browser instances after analytics consent", expiry: "Up to 2 years" },
      { name: "_ga_<container>", purpose: "Maintains Google Analytics 4 session state after analytics consent", expiry: "Up to 2 years" },
      { name: "nexboard-cookie-consent", purpose: "Stores your analytics choice locally so it is respected on later visits", expiry: "Until browser storage is cleared" },
    ],
  },
  {
    type: "Preference Cookies",
    required: false,
    canDisable: true,
    desc: "These cookies remember choices you've made so that NexBoard behaves the way you expect next time you visit. For example, your canvas zoom preferences, which toolbars are pinned open, or your chosen theme. These are entirely optional — disabling them means you'll need to reconfigure these settings each session.",
    examples: [
      { name: "nexboard-theme", purpose: "Stores your light or dark appearance choice in browser storage", expiry: "Until browser storage is cleared" },
      { name: "nexboard_tutorial_done", purpose: "Remembers that you completed the optional canvas introduction", expiry: "Until browser storage is cleared" },
    ],
  },
  {
    type: "Third-Party Service Cookies",
    required: false,
    canDisable: true,
    desc: "Some NexBoard features use trusted third-party services that may set their own cookies. These are strictly limited to the functionality they enable and are subject to each provider's own privacy policy.",
    examples: [
      { name: "__stripe_mid, __stripe_sid", purpose: "Set by Stripe to prevent fraud during payment processing", expiry: "1 year / Session" },
      { name: "stripe.csrf", purpose: "CSRF protection for Stripe's payment form", expiry: "Session" },
    ],
  },
];

const browserGuides = [
  { browser: "Chrome", url: "https://support.google.com/chrome/answer/95647" },
  { browser: "Firefox", url: "https://support.mozilla.org/en-US/kb/clear-cookies-and-site-data-firefox" },
  { browser: "Safari", url: "https://support.apple.com/guide/safari/manage-cookies-sfri11471" },
  { browser: "Edge", url: "https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406" },
];

export default function CookiePolicy() {
  const [openIdx, setOpenIdx] = useState(null);

  return (
    <PageShell>
      <section className="py-16 px-6 bg-gray-50 border-b border-gray-100">
        <div className="max-w-3xl mx-auto">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-4xl font-extrabold text-gray-900 mb-2">Cookie Policy</h1>
              <p className="text-gray-400 text-sm">Last updated: August 8, 2026 · Valentara Inc.</p>
            </div>
            <a href="mailto:privacy@valentara.ca" className="text-sm text-purple-600 font-semibold hover:underline">privacy@valentara.ca</a>
          </div>
          <div className="mt-5 bg-amber-50 border border-amber-100 rounded-2xl p-5 text-sm text-amber-900 leading-relaxed">
            <strong>In short:</strong> We use cookies to keep you logged in, remember your preferences, and understand usage patterns.
            Optional analytics is off by default and can be accepted, rejected, or changed from Cookie settings.
          </div>
        </div>
      </section>

      <section className="py-14 px-6">
        <div className="max-w-3xl mx-auto space-y-10">

          {/* What are cookies */}
          <div>
            <h2 className="text-lg font-bold text-gray-900 mb-3">What Are Cookies?</h2>
            <p className="text-sm text-gray-600 leading-relaxed mb-3">
              Cookies are small text files that a website stores on your device when you visit.
              They allow websites to remember information about your visit — like whether you're logged in,
              your preferences, or how you navigated the site. Cookies are sent back to the originating
              website on every subsequent visit, or to other websites that recognize that cookie.
            </p>
            <p className="text-sm text-gray-600 leading-relaxed">
              Cookies are not programs and cannot run code or access files on your computer.
              They cannot carry viruses or install malware. They are simply data storage.
            </p>
          </div>

          {/* Cookie types */}
          <div>
            <h2 className="text-lg font-bold text-gray-900 mb-5">Cookies We Use</h2>
            <div className="space-y-4">
              {cookieTypes.map((ct, i) => (
                <div key={i} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm">
                  <button
                    onClick={() => setOpenIdx(openIdx === i ? null : i)}
                    className="w-full flex items-start justify-between px-6 py-4 text-left hover:bg-gray-50 transition-colors gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-900 text-sm">{ct.type}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${ct.required ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                          {ct.required ? "Required" : "Optional"}
                        </span>
                        {ct.canDisable && <span className="text-xs text-gray-400">Can be disabled</span>}
                      </div>
                      <p className="text-xs text-gray-500 mt-1 leading-relaxed">{ct.desc}</p>
                    </div>
                    {openIdx === i ? <ChevronUp className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" /> : <ChevronDown className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />}
                  </button>
                  {openIdx === i && (
                    <div className="px-6 pb-5 border-t border-gray-50">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-4 mb-3">Specific Cookies</p>
                      <div className="space-y-3">
                        {ct.examples.map(ex => (
                          <div key={ex.name} className="bg-gray-50 rounded-xl p-3">
                            <div className="flex items-start justify-between gap-2">
                              <code className="text-xs font-mono text-purple-700 bg-purple-50 px-2 py-0.5 rounded">{ex.name}</code>
                              <span className="text-xs text-gray-400 shrink-0">{ex.expiry}</span>
                            </div>
                            <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">{ex.purpose}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* How to control */}
          <div>
            <h2 className="text-lg font-bold text-gray-900 mb-3">How to Control Cookies</h2>
            <p className="text-sm text-gray-600 leading-relaxed mb-5">
              You can control cookies through your browser settings. Most browsers allow you to view,
              block, or delete cookies. Be aware that disabling strictly necessary cookies will prevent
              NexBoard from functioning correctly — you will not be able to log in or maintain a session.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {browserGuides.map(({ browser, url }) => (
                <a key={browser} href={url} target="_blank" rel="noreferrer"
                  className="bg-white border border-gray-100 rounded-xl p-4 text-center shadow-sm hover:shadow-md hover:border-purple-200 transition-all">
                  <p className="font-semibold text-gray-900 text-sm">{browser}</p>
                  <p className="text-xs text-purple-500 mt-1 hover:underline">Cookie guide →</p>
                </a>
              ))}
            </div>
          </div>

          {/* Do Not Track */}
          <div>
            <h2 className="text-lg font-bold text-gray-900 mb-3">Do Not Track</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Some browsers transmit a "Do Not Track" (DNT) signal to websites. NexBoard does not currently
              alter its behavior in response to DNT signals because there is no consistent industry standard
              for how they should be interpreted. However, you can disable optional analytics and preference
              cookies at any time through your browser settings, which achieves the same result.
            </p>
          </div>

          {/* Updates */}
          <div>
            <h2 className="text-lg font-bold text-gray-900 mb-3">Updates to This Policy</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              We may update this Cookie Policy when we add or change the cookies we use.
              When we do, we'll update the "Last updated" date at the top of the page.
              For material changes, we will notify registered users by email.
            </p>
          </div>

          {/* Related */}
          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
            <h2 className="font-bold text-gray-900 mb-2 text-sm">Related Policies</h2>
            <div className="flex flex-wrap gap-3">
              <Link to="/PrivacyPolicy" className="text-sm text-purple-600 hover:underline font-medium">Privacy Policy</Link>
              <span className="text-gray-300">·</span>
              <Link to="/TermsOfService" className="text-sm text-purple-600 hover:underline font-medium">Terms of Service</Link>
              <span className="text-gray-300">·</span>
              <a href="mailto:privacy@valentara.ca" className="text-sm text-purple-600 hover:underline font-medium">privacy@valentara.ca</a>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
