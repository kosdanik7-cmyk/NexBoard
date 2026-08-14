import React from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import Breadcrumbs from "@/components/marketing/Breadcrumbs";
import { getSolution } from "@/components/marketing/solutionPages";
import { FEATURES } from "@/components/marketing/featurePages";
import NotFound from "@/pages/NotFound";

// /solutions/:slug — data-driven audience / use-case page.
export default function SolutionPage() {
  const { slug } = useParams();
  const s = getSolution(slug);
  if (!s) return <NotFound />;

  const tools = (s.features || []).map((fs) => FEATURES.find((x) => x.slug === fs)).filter(Boolean);

  return (
    <PageShell>
      <div data-scroll-reveal className="max-w-4xl mx-auto px-6 py-12">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Solutions", path: "/" }, { name: s.name, path: `/solutions/${s.slug}` }]} />

        <header className="mb-12">
          <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">{s.h1}</h1>
          <p className="text-lg text-gray-500 leading-relaxed max-w-2xl">{s.problem}</p>
        </header>

        <section className="mb-12" aria-label="How NexBoard helps">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">How NexBoard helps {s.name.toLowerCase()}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {s.helps.map((b) => (
              <div key={b.t} className="rounded-2xl border border-gray-200 p-5 bg-white">
                <Sparkles className="w-5 h-5 text-purple-600 mb-3" />
                <h3 className="text-sm font-bold text-gray-900 mb-1.5">{b.t}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{b.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-12" aria-label="Example workflow">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">An example workflow</h2>
          <ol className="space-y-4">
            {s.workflow.map((step, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>{i + 1}</span>
                <p className="text-sm text-gray-600 leading-relaxed pt-1">{step}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mb-12" aria-label="Relevant tools">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">The tools you'll use most</h2>
          <div className="flex flex-wrap gap-3">
            {tools.map((t) => (
              <Link key={t.slug} to={`/features/${t.slug}`} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:border-purple-300 hover:text-purple-700 transition-all">
                {t.name}
              </Link>
            ))}
            <Link to="/templates" className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:border-purple-300 hover:text-purple-700 transition-all">
              Templates
            </Link>
          </div>
        </section>

        <section className="text-center rounded-3xl border border-purple-100 bg-purple-50/50 p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Start your first board free</h2>
          <p className="text-sm text-gray-500 mb-6">NexBoard's free plan includes the full canvas. Compare plans on the <Link to="/pricing" className="text-purple-600 font-semibold hover:underline">pricing page</Link>.</p>
          <Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white hover:shadow-xl transition-all" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            Get started free <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </div>
    </PageShell>
  );
}
