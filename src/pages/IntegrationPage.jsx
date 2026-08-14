import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Check, Shield } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import Breadcrumbs from "@/components/marketing/Breadcrumbs";
import { getIntegration } from "@/components/marketing/integrationPages";
import NotFound from "@/pages/NotFound";
import { getPublicCapabilities } from "@/api/backend/capabilityClient";

// /integrations/:slug — real, implemented integrations only.
export default function IntegrationPage() {
  const { slug } = useParams();
  const it = getIntegration(slug);
  const [capabilities, setCapabilities] = useState(null);
  useEffect(() => { getPublicCapabilities().then(setCapabilities).catch(() => setCapabilities({ unavailable: true })); }, []);
  if (!it) return <NotFound />;
  const providerKey = slug === "google-drive" ? "googleDrive" : "clickUp";
  const provider = capabilities?.providers?.[providerKey];
  const available = provider?.available === true;
  const checkedUnavailable = capabilities?.unavailable || provider?.available === false;

  return (
    <PageShell>
      <div data-scroll-reveal className="max-w-4xl mx-auto px-6 py-12">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Integrations", path: "/" }, { name: it.name, path: `/integrations/${it.slug}` }]} />

        <header className="mb-12">
          <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">{it.h1}</h1>
          <p className="text-lg text-gray-500 leading-relaxed max-w-2xl">{checkedUnavailable ? `${it.name} is implemented but is not currently configured on this NexBoard deployment.` : available ? it.intro : "Checking this deployment's live integration availability…"}</p>
        </header>

        {!available && (
          <section role="status" className={`mb-12 rounded-2xl border p-6 ${checkedUnavailable ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
            <h2 className="text-base font-black text-slate-900">{checkedUnavailable ? "Not currently available" : "Checking provider configuration"}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{checkedUnavailable ? (provider?.reason || "The required provider credentials are not configured. NexBoard will not show a Connect button until the secure server configuration is complete.") : "NexBoard is reading the same-origin capability endpoint so this page never guesses whether a provider works."}</p>
          </section>
        )}

        {available && <>
        <section className="mb-12" aria-label="Capabilities">
          <h2 className="text-2xl font-bold text-gray-900 mb-5">What you can do</h2>
          <ul className="space-y-3">
            {it.capabilities.map((c) => (
              <li key={c} className="flex items-start gap-3 text-sm text-gray-600 leading-relaxed">
                <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" /> {c}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-12" aria-label="Setup">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Setting it up</h2>
          <ol className="space-y-4">
            {it.setup.map((step, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>{i + 1}</span>
                <p className="text-sm text-gray-600 leading-relaxed pt-1">{step}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mb-12 grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Permissions and limitations">
          <div className="rounded-2xl border border-gray-200 p-6 bg-white">
            <h2 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2"><Shield className="w-4 h-4 text-purple-600" /> Permissions & privacy</h2>
            <p className="text-sm text-gray-500 leading-relaxed mb-3">{it.permissions}</p>
            <p className="text-sm text-gray-500 leading-relaxed">{it.privacy}</p>
          </div>
          <div className="rounded-2xl border border-gray-200 p-6 bg-white">
            <h2 className="text-sm font-bold text-gray-900 mb-2">Current limitations</h2>
            <ul className="space-y-2">
              {it.limitations.map((l) => (
                <li key={l} className="text-sm text-gray-500 leading-relaxed flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-300 mt-1.5 flex-shrink-0" /> {l}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="text-center rounded-3xl border border-purple-100 bg-purple-50/50 p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Connect {it.name} to your workspace</h2>
          <p className="text-sm text-gray-500 mb-6">Need help? Visit the <Link to="/help" className="text-purple-600 font-semibold hover:underline">NexBoard Help Centre</Link>.</p>
          <Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white hover:shadow-xl transition-all" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
            Get started free <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
        </>}
      </div>
    </PageShell>
  );
}
