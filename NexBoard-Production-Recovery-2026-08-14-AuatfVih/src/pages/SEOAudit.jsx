import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { ShieldAlert, Send, CheckCircle2, AlertTriangle, Globe, BarChart3 } from "lucide-react";
import { PAGE_SEO, SITEMAP_PATHS, SITE } from "@/lib/seoConfig";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";
import { backendRequest } from "@/api/backend/httpClient";

// Internal, admin-only SEO audit panel (/seo-audit — noindex + robots-blocked).
export default function SEOAudit() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);

  const audit = useMemo(() => {
    const entries = Object.entries(PAGE_SEO);
    const indexable = entries.filter(([, m]) => !m.noindex);
    const noindexed = entries.filter(([, m]) => m.noindex);
    const titleCounts = {};
    const descCounts = {};
    indexable.forEach(([, m]) => {
      if (m.title) titleCounts[m.title] = (titleCounts[m.title] || 0) + 1;
      if (m.description) descCounts[m.description] = (descCounts[m.description] || 0) + 1;
    });
    return {
      indexable,
      noindexed,
      missingTitle: indexable.filter(([, m]) => !m.title).map(([p]) => p),
      missingDesc: indexable.filter(([, m]) => !m.description).map(([p]) => p),
      dupTitles: Object.entries(titleCounts).filter(([, c]) => c > 1).map(([t]) => t),
      dupDescs: Object.entries(descCounts).filter(([, c]) => c > 1).map(([d]) => d),
      withSchema: indexable.filter(([, m]) => m.structuredData?.length).length,
      sitemapNotInConfig: SITEMAP_PATHS.filter((p) => !PAGE_SEO[p]),
      noindexInSitemap: SITEMAP_PATHS.filter((p) => PAGE_SEO[p]?.noindex),
    };
  }, []);

  const submitIndexNow = async () => {
    setSubmitting(true);
    setResult(null);
    try {
      const res = await backendRequest("/v1/admin/seo/indexnow", { method: "POST", body: JSON.stringify({
        urls: SITEMAP_PATHS.map((p) => `${SITE.domain}${p === "/" ? "/" : p}`),
      }) });
      setResult(res);
    } catch (e) {
      setResult({ ok: false, error: e?.response?.data?.error || e.message });
    }
    setSubmitting(false);
  };

  if (loading) return <div className="min-h-screen bg-gray-50 flex items-center justify-center text-sm text-gray-400">Loading…</div>;
  if (!user || user.role !== "admin") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <p className="text-sm font-bold text-gray-700">Administrators only</p>
          <p className="text-xs text-gray-400 mt-1">This internal SEO panel requires an admin account.</p>
        </div>
      </div>
    );
  }

  const Check = ({ ok, label, detail }) => (
    <div className="flex items-start gap-2.5 py-2 border-b border-gray-50 last:border-0">
      {ok ? <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />}
      <div>
        <p className="text-xs font-semibold text-gray-700">{label}</p>
        {detail && <p className="text-[11px] text-gray-400">{detail}</p>}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Globe className="w-6 h-6 text-purple-600" /> SEO Audit</h1>
          <p className="text-sm text-gray-400 mt-1">Internal report for {SITE.domain} — not publicly indexed.</p>
        </header>

        {/* Coverage */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-4 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-purple-600" /> Metadata coverage</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            {[
              ["Indexable pages", audit.indexable.length],
              ["Noindex pages", audit.noindexed.length],
              ["Sitemap URLs", SITEMAP_PATHS.length],
              ["Pages with schema", audit.withSchema],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-gray-50 p-3 text-center">
                <p className="text-xl font-black text-gray-900">{v}</p>
                <p className="text-[10px] text-gray-400 font-semibold">{l}</p>
              </div>
            ))}
          </div>
          <Check ok={audit.missingTitle.length === 0} label="Every indexable page has a title" detail={audit.missingTitle.join(", ")} />
          <Check ok={audit.missingDesc.length === 0} label="Every indexable page has a description" detail={audit.missingDesc.join(", ")} />
          <Check ok={audit.dupTitles.length === 0} label="No duplicate titles" detail={audit.dupTitles.join(" | ")} />
          <Check ok={audit.dupDescs.length === 0} label="No duplicate descriptions" detail={audit.dupDescs.join(" | ")} />
          <Check ok={audit.noindexInSitemap.length === 0} label="No noindex URLs in the sitemap" detail={audit.noindexInSitemap.join(", ")} />
          <Check ok={audit.sitemapNotInConfig.length === 0} label="Every sitemap URL has registered metadata" detail={audit.sitemapNotInConfig.join(", ")} />
          <Check ok={!!GA_MEASUREMENT_ID} label="Google Analytics 4 measurement ID configured" detail={GA_MEASUREMENT_ID ? GA_MEASUREMENT_ID : "Set GA_MEASUREMENT_ID in the analytics configuration to activate tracking."} />
          <Check ok={!!SITE.googleSiteVerification} label="Google Search Console verification token set" detail={SITE.googleSiteVerification ? "Configured" : "Add the token from Search Console (HTML tag method) to the SEO configuration."} />
          <Check ok={!!SITE.bingSiteVerification} label="Bing Webmaster verification token set" detail={SITE.bingSiteVerification ? "Configured" : "Add the msvalidate.01 token from Bing Webmaster Tools to the SEO configuration."} />
        </section>

        {/* IndexNow */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2"><Send className="w-4 h-4 text-purple-600" /> IndexNow</h2>
          <p className="text-xs text-gray-400 mb-4">
            Notify Bing and other IndexNow-enabled engines about all {SITEMAP_PATHS.length} public URLs. Use after
            publishing or significantly changing public content — private URLs are always rejected.
          </p>
          <button onClick={submitIndexNow} disabled={submitting}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-50" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            {submitting ? "Submitting…" : `Submit ${SITEMAP_PATHS.length} public URLs to IndexNow`}
          </button>
          {result && (
            <p className={`text-xs mt-3 font-semibold ${result.ok ? "text-green-600" : "text-red-500"}`}>
              {result.ok ? `Submitted ${result.submitted} URLs (status ${result.status}).` : `Failed: ${result.error || `status ${result.status}`}`}
            </p>
          )}
        </section>

        {/* Owner checklist */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-3">Owner setup checklist</h2>
          <ol className="space-y-2 text-xs text-gray-500 list-decimal list-inside leading-relaxed">
            <li>Verify the <span className="font-semibold">nexboard.ca</span> domain property in Google Search Console (DNS or HTML-tag method — paste the tag token into the SEO configuration).</li>
            <li>Submit <span className="font-mono">https://nexboard.ca/sitemap.xml</span> in Search Console.</li>
            <li>In Bing Webmaster Tools, import the site from Search Console (or verify with the msvalidate token) and confirm the sitemap.</li>
            <li>Create a GA4 property, paste the G-XXXXXXX measurement ID into the analytics configuration, and republish.</li>
            <li>Configure www → nexboard.ca and http → https redirects at your DNS/hosting provider.</li>
          </ol>
        </section>

        {/* Indexable inventory */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-3">Indexable page inventory</h2>
          <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
            {audit.indexable.map(([path, m]) => (
              <div key={path} className="py-2">
                <p className="text-xs font-bold text-gray-700 font-mono">{path}</p>
                <p className="text-[11px] text-gray-500 truncate">{m.title}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
