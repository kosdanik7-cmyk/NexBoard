import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import { FEATURES } from "@/components/marketing/featurePages";

// /features — crawlable index of every feature detail page.
export default function Features() {
  return (
    <PageShell>
      <div data-scroll-reveal className="max-w-6xl mx-auto px-6 py-16">
        <header className="text-center max-w-2xl mx-auto mb-14">
          <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
            Everything NexBoard can do
          </h1>
          <p className="text-lg text-gray-500 leading-relaxed">
            NexBoard combines an infinite canvas, Valentara AI, real-time collaboration, documents,
            spreadsheets, graphs, tasks, presentations and meetings in one visual workspace.
          </p>
        </header>

        <section aria-label="Feature list" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => (
            <Link
              key={f.slug}
              to={`/features/${f.slug}`}
              className="group rounded-2xl border border-gray-200 p-6 hover:border-purple-300 hover:shadow-lg transition-all bg-white"
            >
              <h2 className="text-base font-bold text-gray-900 mb-2 group-hover:text-purple-700 transition-colors">{f.name}</h2>
              <p className="text-sm text-gray-500 leading-relaxed mb-4">{f.intro.split(". ")[0]}.</p>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-600">
                Explore {f.name.toLowerCase()} <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
          ))}
        </section>

        <section className="mt-16 text-center rounded-3xl border border-purple-100 bg-purple-50/50 p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Try every feature free</h2>
          <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
            Start on the free plan and explore the full canvas. Compare plans on the{" "}
            <Link to="/pricing" className="text-purple-600 font-semibold hover:underline">NexBoard pricing page</Link>.
          </p>
          <Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white hover:shadow-xl transition-all" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            Get started free <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </div>
    </PageShell>
  );
}
