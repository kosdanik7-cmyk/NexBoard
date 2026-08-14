import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Building2, Shield, Users, Palette, Headphones, Layers } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import Breadcrumbs from "@/components/marketing/Breadcrumbs";

const PILLARS = [
  { icon: Layers, t: "Everything in Business", d: "Enterprise starts with every Business capability and uses contract-defined storage, project, collaborator and AI capacity." },
  { icon: Users, t: "Team management", d: "Manage active members and roles across workspaces and projects with server-enforced owner, administrator, editor and viewer permissions." },
  { icon: Palette, t: "Workspace identity", d: "Use workspace logos, project themes, presentation tools and board watermarks to keep shared work recognisable." },
  { icon: Shield, t: "Access control", d: "Owner-controlled invitations, private projects, expiring or protected links, guest review and immediate revocation keep content governed." },
  { icon: Headphones, t: "Operational visibility", d: "Use the independent administration console, audit events, service health and job status to understand what is happening." },
  { icon: Building2, t: "Safe integrations", d: "Issue scoped API tokens and signed webhooks with rate limits, secret rotation, delivery logs and replay controls." },
];

// /enterprise — accurate: Business features + contract-defined enterprise controls.
export default function Enterprise() {
  return (
    <PageShell>
      <div data-scroll-reveal className="max-w-5xl mx-auto px-6 py-12">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Enterprise", path: "/enterprise" }]} />

        <header className="text-center max-w-2xl mx-auto mb-14">
          <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">NexBoard for Enterprise</h1>
          <p className="text-lg text-gray-500 leading-relaxed">
            Every Business feature, plus contract-defined controls, capacity and rollout support for larger organisations
            to roll out visual collaboration at scale.
          </p>
        </header>

        <section aria-label="Enterprise capabilities" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-14">
          {PILLARS.map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl border border-gray-200 p-6 bg-white">
              <Icon className="w-5 h-5 text-purple-600 mb-3" />
              <h2 className="text-sm font-bold text-gray-900 mb-1.5">{t}</h2>
              <p className="text-sm text-gray-500 leading-relaxed">{d}</p>
            </div>
          ))}
        </section>

        <section className="mb-14 rounded-3xl border border-gray-200 p-8 bg-white" aria-label="What's included">
          <h2 className="text-2xl font-bold text-gray-900 mb-5">Included with every Enterprise plan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
            {[
              "All Business plan features",
              "Contract-defined capacity",
              "Valentara AI plan controls",
              "Workspace identity and board watermarks",
              "Advanced sharing and revocation controls",
              "Securely configured provider integrations",
              "Presenter mode and meeting tooling",
              "Scoped API tokens and signed webhooks",
            ].map((f) => (
              <p key={f} className="flex items-center gap-2 text-sm text-gray-600">
                <Check className="w-4 h-4 text-green-600 flex-shrink-0" /> {f}
              </p>
            ))}
          </div>
        </section>

        <section className="text-center rounded-3xl p-12 text-white" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
          <h2 className="text-3xl font-bold mb-3">Talk to us about Enterprise</h2>
          <p className="text-sm text-white/80 mb-7 max-w-md mx-auto">
            Tell us about your team and we'll put together the right arrangement — seats, terms and rollout support.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link to="/contact" className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-bold bg-white text-gray-900 hover:shadow-xl transition-all">
              Contact sales <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/pricing" className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-bold border border-white/30 text-white hover:bg-white/10 transition-all">
              Compare all plans
            </Link>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
