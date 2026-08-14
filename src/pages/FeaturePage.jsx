import React from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import Breadcrumbs from "@/components/marketing/Breadcrumbs";
import { getFeature, FEATURES } from "@/components/marketing/featurePages";
import NotFound from "@/pages/NotFound";

// /features/:slug — data-driven feature detail page.
export default function FeaturePage() {
  const { slug } = useParams();
  const f = getFeature(slug);
  if (!f) return <NotFound />;

  const related = (f.related || []).map((s) => FEATURES.find((x) => x.slug === s)).filter(Boolean);

  return (
    <PageShell>
      <div data-scroll-reveal className="max-w-4xl mx-auto px-6 py-12">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Features", path: "/features" }, { name: f.name, path: `/features/${f.slug}` }]} />

        <header className="mb-12">
          <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">{f.h1}</h1>
          <p className="text-lg text-gray-500 leading-relaxed max-w-2xl">{f.intro}</p>
        </header>

        <section className="mb-12" aria-label="Benefits">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Why teams use it</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {f.benefits.map((b) => (
              <div key={b.t} className="rounded-2xl border border-gray-200 p-5 bg-white">
                <CheckCircle2 className="w-5 h-5 text-purple-600 mb-3" />
                <h3 className="text-sm font-bold text-gray-900 mb-1.5">{b.t}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{b.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-12" aria-label="How it works">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">How it works</h2>
          <ol className="space-y-4">
            {f.how.map((step, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>{i + 1}</span>
                <p className="text-sm text-gray-600 leading-relaxed pt-1">{step}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mb-12" aria-label="Use cases">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Popular use cases</h2>
          <ul className="space-y-2">
            {f.useCases.map((u) => (
              <li key={u} className="flex items-center gap-2 text-sm text-gray-600">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 flex-shrink-0" /> {u}
              </li>
            ))}
          </ul>
        </section>

        {related.length > 0 && (
          <section className="mb-12" aria-label="Related features">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Works great with</h2>
            <div className="flex flex-wrap gap-3">
              {related.map((r) => (
                <Link key={r.slug} to={`/features/${r.slug}`} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:border-purple-300 hover:text-purple-700 transition-all">
                  {r.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="text-center rounded-3xl border border-purple-100 bg-purple-50/50 p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Try {f.name.toLowerCase()} in NexBoard</h2>
          <p className="text-sm text-gray-500 mb-6">Free to start — see plans on the <Link to="/pricing" className="text-purple-600 font-semibold hover:underline">pricing page</Link>.</p>
          <Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white hover:shadow-xl transition-all" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            Get started free <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </div>
    </PageShell>
  );
}
