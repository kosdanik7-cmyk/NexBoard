import React from "react";
import PageShell from "@/components/home/PageShell";
import { Mail, Copy, ExternalLink } from "lucide-react";

const coverage = [
  {
    pub: "Product Hunt",
    pubInitial: "PH",
    pubColor: "#da552f",
    date: "March 2026",
    title: "#1 Product of the Day — NexBoard launches on Product Hunt",
    desc: "NexBoard's public launch on Product Hunt reached #1 Product of the Day, with the community praising the Valentara AI integration and real-time collaboration speed.",
  },
  {
    pub: "TechCrunch",
    pubInitial: "TC",
    pubColor: "#1da462",
    date: "February 2026",
    title: "NexBoard brings AI-native collaboration to distributed teams",
    desc: "Feature coverage on how Valentara AI differentiates NexBoard from traditional whiteboarding tools, with emphasis on the context-aware canvas reading capabilities.",
  },
  {
    pub: "The Remote Work Report",
    pubInitial: "RW",
    pubColor: "#7c3aed",
    date: "March 2026",
    title: "Top 10 collaboration tools for remote teams in 2026",
    desc: "NexBoard ranked #3 on the annual list of must-have remote work tools, cited for its all-in-one approach to replacing multiple disconnected apps.",
  },
  {
    pub: "UX Collective",
    pubInitial: "UX",
    pubColor: "#0891b2",
    date: "January 2026",
    title: "Design review: NexBoard's canvas UX sets a new bar for collaborative whiteboarding",
    desc: "An in-depth UX review praising the canvas interaction model, tool switching, and the thoughtful balance between structure and freeform creativity.",
  },
];

const keyFacts = [
  { label: "Founded", value: "2026" },
  { label: "Headquarters", value: "Remote (Canada)" },
  { label: "Team size", value: "Small team" },
  { label: "Platform", value: "Web (all browsers)" },
  { label: "AI Assistant", value: "Valentara AI" },
  { label: "Provider integrations", value: "Deployment dependent" },
  { label: "Pricing", value: "Free, Pro, Ultra" },
  { label: "Website", value: "nexboard.ca" },
];

const boilerplate = `Valentara is the company behind NexBoard, a real-time collaborative canvas platform for modern teams. NexBoard combines freehand drawing tools, sticky notes, floating documents, spreadsheets, voice notes, Project Plan, and Valentara AI in a single infinite workspace. Provider integrations are shown only when configured on the active deployment. Founded in 2026 and fully remote, Valentara is headquartered in Canada. NexBoard is available free at nexboard.ca.`;

export default function Press() {
  const [copied, setCopied] = React.useState(false);

  const copyBoilerplate = () => {
    navigator.clipboard.writeText(boilerplate);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <PageShell>
      {/* Hero */}
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-5xl font-extrabold text-gray-900 mb-4">Press & Media</h1>
          <p className="text-xl text-gray-600">Resources for journalists, analysts, and anyone writing about NexBoard or Valentara. Everything you need is on this page.</p>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-4xl mx-auto space-y-12">

          {/* Media contact */}
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-5">Media Contact</h2>
            <div className="bg-white border border-gray-100 rounded-3xl p-7 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div>
                <p className="text-gray-600 text-sm leading-relaxed mb-4 max-w-lg">
                  For press inquiries, interview requests, product briefings, or media asset requests,
                  email us directly. We respond to all media inquiries within 1–2 business days.
                  For time-sensitive stories, mention the deadline in your subject line.
                </p>
                <a href="mailto:press@valentara.ca" className="flex items-center gap-2 text-purple-600 font-semibold hover:underline text-sm">
                  <Mail className="w-4 h-4" />press@valentara.ca
                </a>
              </div>
              <div className="bg-gray-50 rounded-2xl px-7 py-5 text-sm text-center shrink-0">
                <p className="text-gray-400 text-xs mb-1">Response time</p>
                <p className="font-bold text-gray-900 text-lg">1–2 days</p>
                <p className="text-gray-400 text-xs mt-2">Same day for breaking stories</p>
              </div>
            </div>
          </div>

          {/* Key facts */}
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-5">Key Facts</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {keyFacts.map(({ label, value }) => (
                <div key={label} className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-gray-400 mb-1">{label}</p>
                  <p className="font-bold text-gray-900 text-sm">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Boilerplate */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-2xl font-bold text-gray-900">Company Boilerplate</h2>
              <button onClick={copyBoilerplate}
                className="flex items-center gap-1.5 text-sm font-semibold text-purple-600 hover:underline">
                <Copy className="w-3.5 h-3.5" />
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <div className="bg-white border border-purple-100 rounded-2xl p-6 shadow-sm">
              <p className="text-sm text-gray-700 leading-relaxed italic border-l-4 border-purple-300 pl-4">
                "{boilerplate}"
              </p>
            </div>
            <p className="text-xs text-gray-400 mt-2">Feel free to use this copy verbatim. Please don't modify it without approval.</p>
          </div>

          {/* Brand assets */}
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Brand Assets</h2>
            <p className="text-gray-500 text-sm mb-5">
              All brand assets are available for editorial use. Please follow our brand guidelines
              and do not alter logos, colors, or typography without written approval.
              Email <a href="mailto:press@valentara.ca" className="text-purple-600 hover:underline">press@valentara.ca</a> to request the full brand kit.
            </p>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                { title: "Logo Pack", desc: "SVG and PNG versions of the NexBoard logo in light, dark, and transparent backgrounds. Includes full wordmark and icon-only variants.", tag: "SVG + PNG" },
                { title: "Brand Guidelines", desc: "Primary and secondary color palette, typography (Inter), logo usage rules, spacing standards, and tone of voice guide.", tag: "PDF" },
                { title: "Product Screenshots", desc: "High-resolution screenshots of the canvas, AI panel, dashboard, collaboration, and template views. Available at 2x and 4x resolution.", tag: "PNG 4x" },
              ].map(({ title, desc, tag }) => (
                <div key={title} className="bg-gray-50 border border-gray-100 rounded-2xl p-6 flex flex-col">
                  <div className="flex items-start justify-between mb-2">
                    <h3 className="font-bold text-gray-900 text-sm">{title}</h3>
                    <span className="text-xs bg-white border border-gray-200 rounded px-1.5 py-0.5 text-gray-500 font-mono">{tag}</span>
                  </div>
                  <p className="text-xs text-gray-500 flex-1 mb-4 leading-relaxed">{desc}</p>
                  <a href="mailto:press@valentara.ca?subject=Brand assets request"
                    className="flex items-center gap-1.5 text-purple-600 font-semibold text-sm hover:underline">
                    <ExternalLink className="w-3.5 h-3.5" />Request Assets
                  </a>
                </div>
              ))}
            </div>
          </div>

          {/* What we don't allow */}
          <div className="bg-amber-50 border border-amber-100 rounded-2xl p-6">
            <h3 className="font-bold text-gray-900 mb-2 text-sm">Brand Usage Guidelines</h3>
            <ul className="space-y-1.5 text-xs text-gray-600">
              {[
                "Do not modify, distort, or recolor the NexBoard logo.",
                "Do not use the NexBoard name or logo to imply endorsement without written permission.",
                "Do not place the logo on backgrounds that reduce visibility or legibility.",
                "The name is 'NexBoard' (one word, capital N and B). Not 'Nex Board', 'nexboard', or 'NexBoards'.",
                "The parent company is 'Valentara' or 'Valentara Inc.' — not 'Valentara AI' (that refers to the product feature, not the company).",
              ].map(rule => (
                <li key={rule} className="flex items-start gap-2">
                  <span className="text-amber-500 shrink-0 mt-0.5">—</span>
                  {rule}
                </li>
              ))}
            </ul>
          </div>

          {/* Coverage */}
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-5">In the News</h2>
            <div className="space-y-4">
              {coverage.map(item => (
                <div key={item.title} className="bg-white border border-gray-100 rounded-2xl p-5 flex items-start gap-4 shadow-sm hover:shadow-md transition-shadow">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white font-bold text-sm"
                    style={{ background: item.pubColor }}>
                    {item.pubInitial}
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 mb-1">{item.pub} · {item.date}</div>
                    <p className="font-semibold text-gray-900 text-sm mb-1.5">{item.title}</p>
                    <p className="text-xs text-gray-500 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </section>
    </PageShell>
  );
}
