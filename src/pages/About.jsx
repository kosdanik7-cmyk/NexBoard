import React from "react";
import PageShell from "@/components/home/PageShell";
import { Link } from "react-router-dom";
import { Target, Users, Sparkles, Heart, Globe, Zap } from "lucide-react";

const values = [
  {
    icon: Target,
    title: "Built with Purpose",
    desc: "Every feature we ship solves a real problem for real teams. We start with the frustration, not the feature. If something doesn't make collaboration meaningfully better, it doesn't ship.",
  },
  {
    icon: Users,
    title: "Users Shape the Product",
    desc: "Our roadmap is driven by the people who use NexBoard every day. We read every support ticket, reply to every feature request, and let real usage patterns guide what we build next.",
  },
  {
    icon: Sparkles,
    title: "AI as a Collaborator",
    desc: "Valentara AI is designed to feel like a thoughtful colleague, not a search engine. It understands the context of your canvas, suggests what's relevant, and stays out of your way when you don't need it.",
  },
  {
    icon: Heart,
    title: "Remote-Native by Design",
    desc: "We're a fully remote team and we built NexBoard to solve our own problems first. Every decision — from latency to async workflows — is made with distributed teams in mind.",
  },
  {
    icon: Globe,
    title: "Transparency",
    desc: "We publish our changelog publicly, share our roadmap direction openly, and communicate honestly about what's broken, what's coming, and why we made the decisions we did.",
  },
  {
    icon: Zap,
    title: "Speed Without Sacrificing Quality",
    desc: "We move fast because our users need us to. But speed never means shipping something broken or half-baked. We'd rather take an extra week and get it right.",
  },
];

const milestones = [
  { year: "Early 2026", event: "NexBoard built internally as a remote team's whiteboarding tool" },
  { year: "Early 2026", event: "Product expanded into a full collaborative canvas with real-time sync" },
  { year: "2026", event: "Public launch — #1 Product of the Day on Product Hunt" },
  { year: "2026", event: "Valentara AI integrated into the canvas — reads, understands, and organizes your board" },
  { year: "2026", event: "ClickUp and Google Drive integrations, voice notes, and the AI code tool ship" },
];

export default function About() {
  return (
    <PageShell>
      {/* Hero */}
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-50 border border-purple-100 text-purple-700 text-sm font-semibold mb-6">
            ✦ About Valentara
          </div>
          <h1 className="text-5xl font-extrabold text-gray-900 mb-6 leading-tight">
            We're building the future<br />of collaborative work
          </h1>
          <p className="text-xl text-gray-600 leading-relaxed max-w-2xl mx-auto">
            Valentara is the company behind NexBoard — a real-time collaborative canvas that combines drawing,
            documents, spreadsheets, and AI into a single infinite workspace for modern teams.
          </p>
        </div>
      </section>

      {/* Story */}
      <section className="py-24 px-6">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-16 items-start">
          <div>
            <h2 className="text-3xl font-bold text-gray-900 mb-5">Our Story</h2>
            <p className="text-gray-600 leading-relaxed mb-4">
              NexBoard started as an internal tool. We were a small distributed team scattered across time zones,
              bouncing between Figma, Notion, Google Docs, Slack, and Miro just to run a single brainstorming session.
              Every tool was good at one thing but terrible at everything else, and the switching cost was killing
              our momentum.
            </p>
            <p className="text-gray-600 leading-relaxed mb-4">
              So we built something better. A single infinite canvas where you could write, draw, plan, and
              collaborate simultaneously — without ever leaving the tab. No exports to another tool.
              No copy-pasting between apps. Everything in one place, always in sync.
            </p>
            <p className="text-gray-600 leading-relaxed mb-4">
              When we added Valentara AI in early 2026, it changed how the canvas felt entirely. Suddenly
              the canvas wasn't just a place to capture ideas — it was a place where those ideas could grow
              on their own. The AI could read what was on the board, understand the context, and contribute
              meaningfully without interrupting the flow.
            </p>
            <p className="text-gray-600 leading-relaxed">
              Today, NexBoard is used by teams who want one place to think together — from early-stage startups
              running their first product sprint, to groups managing complex multi-team roadmaps. We're still a
              small team, and we intend to stay that way. Small teams ship better software.
            </p>
          </div>

          {/* Stats */}
          <div className="space-y-4">
            <div className="rounded-3xl p-8 text-white" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
              <div className="grid grid-cols-2 gap-6">
                {[
                  { value: "2026", label: "Founded" },
                  { value: "#1", label: "on Product Hunt" },
                  { value: "1", label: "Infinite Canvas" },
                  { value: "100%", label: "Remote Team" },
                ].map(({ value, label }) => (
                  <div key={label} className="text-center">
                    <div className="text-3xl font-extrabold mb-1">{value}</div>
                    <div className="text-purple-200 text-xs">{label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Milestones */}
            <div className="bg-gray-50 rounded-3xl p-6 border border-gray-100">
              <h3 className="font-bold text-gray-900 mb-4 text-sm">Timeline</h3>
              <div className="space-y-3">
                {milestones.map(({ year, event }) => (
                  <div key={year} className="flex items-start gap-3">
                    <span className="text-xs font-bold text-purple-600 bg-purple-50 px-2 py-1 rounded-lg shrink-0 mt-0.5 w-24 text-center">{year}</span>
                    <span className="text-xs text-gray-600 leading-relaxed">{event}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-3">What We Stand For</h2>
          <p className="text-gray-500 text-center mb-12 max-w-xl mx-auto">
            These aren't just words on a wall. They're the actual principles that guide our hiring,
            our roadmap decisions, and how we talk to our users.
          </p>
          <div className="grid md:grid-cols-3 gap-5">
            {values.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="bg-white rounded-2xl p-7 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: "linear-gradient(135deg, #1e3a5f12, #7c3aed12)" }}>
                  <Icon className="w-5 h-5 text-purple-600" />
                </div>
                <h3 className="font-bold text-gray-900 mb-2 text-sm">{title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What we make */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 mb-3 text-center">What We Make</h2>
          <p className="text-gray-500 text-center mb-12">One product. Built well. Constantly improving.</p>
          <div className="bg-white border border-gray-100 rounded-3xl shadow-md overflow-hidden">
            <div className="md:flex">
              <div className="md:w-2/5 p-10 text-white flex flex-col justify-center" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                <div className="text-4xl mb-3">✦</div>
                <h3 className="text-2xl font-bold mb-2">NexBoard</h3>
                <p className="text-purple-200 text-sm leading-relaxed">The collaborative canvas for modern teams — real-time, AI-native, and built to replace five apps at once.</p>
              </div>
              <div className="md:w-3/5 p-8">
                <p className="text-gray-600 text-sm leading-relaxed mb-5">
                  NexBoard is an infinite canvas platform where teams can draw, write, plan, and build together in real time.
                  It combines the flexibility of a whiteboard with the structure of a project management tool and the power
                  of an AI assistant — all without switching tabs.
                </p>
                <ul className="space-y-2 text-sm text-gray-700">
                  {[
                    "Real-time collaboration with live cursors and presence",
                    "Drawing tools: pencil, pen, marker, highlighter, shapes",
                    "Sticky notes, text boxes, floating documents and spreadsheets",
                    "Valentara AI — context-aware AI assistant built into every canvas",
                    "Version history, templates, asset library, and export tools",
                    "Works in any browser, no download required",
                  ].map(f => (
                    <li key={f} className="flex items-start gap-2">
                      <span className="text-purple-400 mt-0.5 shrink-0">▸</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  <Link to="/auth?mode=signup&from=%2FDashboard"
                    className="inline-block px-6 py-2.5 rounded-xl text-white text-sm font-semibold hover:shadow-lg hover:scale-[1.02] transition-all"
                    style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                    Try NexBoard Free →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 text-center" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
        <div className="max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold text-white mb-4">Want to work with us?</h2>
          <p className="text-purple-200 mb-8">We're a small, remote team always open to great people and good conversations.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/Careers" className="inline-block px-8 py-3.5 bg-white text-purple-700 font-bold rounded-xl hover:shadow-xl hover:scale-[1.02] transition-all">
              View Open Roles
            </Link>
            <Link to="/Contact" className="inline-block px-8 py-3.5 bg-white/10 text-white border border-white/30 font-bold rounded-xl hover:bg-white/20 transition-all">
              Get in Touch
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
