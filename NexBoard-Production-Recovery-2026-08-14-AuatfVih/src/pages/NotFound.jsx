import React from "react";
import { Link } from "react-router-dom";
import PageShell from "@/components/home/PageShell";

// Branded 404 page. SEOManager marks unknown routes noindex automatically.
// Note: as a client-rendered SPA the HTTP status is controlled by hosting;
// metadata-level noindex prevents these URLs from being indexed.
export default function NotFound() {
  return (
    <PageShell>
      <div data-scroll-reveal className="min-h-[60vh] flex items-center justify-center px-6 py-24">
        <div className="text-center max-w-md">
          <p className="text-7xl font-black mb-4" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>404</p>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">This page doesn't exist</h1>
          <p className="text-sm text-gray-500 mb-8">
            The page you're looking for may have moved or never existed. Here are some helpful places to go instead.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link to="/" className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white hover:shadow-lg transition-all" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
              Go to homepage
            </Link>
            <Link to="/help" className="px-5 py-2.5 rounded-xl text-sm font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 transition-colors">
              Help Centre
            </Link>
            <Link to="/templates" className="px-5 py-2.5 rounded-xl text-sm font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 transition-colors">
              Templates
            </Link>
            <Link to="/pricing" className="px-5 py-2.5 rounded-xl text-sm font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 transition-colors">
              Pricing
            </Link>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
