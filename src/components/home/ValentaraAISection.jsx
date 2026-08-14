import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Sparkles, Zap, Brain, FileText, Table2, Layers, GitBranch, Search, ArrowRight, Check } from "lucide-react";

const CAPABILITIES = [
{ icon: Layers, title: "Canvas Intelligence", desc: "Cluster sticky notes, organize brainstorms, auto-layout ideas, and generate structured boards — roadmaps, flowcharts, retros — from prompts." },
{ icon: FileText, title: "Document Copilot", desc: "Rewrite for clarity, expand rough notes into polished prose, summarize long docs, generate outlines, and extract action items instantly." },
{ icon: Table2, title: "Spreadsheet Reasoning", desc: "Generate formulas from plain English, detect anomalies, summarize trends, explain failing formulas, and gain insights from your data." },
{ icon: Brain, title: "Workspace Memory", desc: "Valentara AI learns your project structure, recurring themes, and preferred style to become more useful with every session." },
{ icon: GitBranch, title: "Content Transformation", desc: "Use /roadmap, /summarize, /cluster, /doc-from-board and more to seamlessly convert content between canvas, documents, and spreadsheets." },
{ icon: Search, title: "Semantic Search", desc: "Search by meaning, not just keywords. Find 'the brainstorm about pricing,' 'the doc with onboarding notes,' or 'the diagram for API architecture.'" }];


const FREE_FEATURES = [
"AI on every canvas, doc & spreadsheet",
"Summarize, rewrite & organize content",
"Generate templates from natural prompts",
"Formula generation & explanation",
"Action item extraction",
"Semantic search within projects",
"Session recaps & decision summaries"];


const PRO_FEATURES = [
"Priority processing — faster responses",
"Deeper multi-step reasoning",
"Persistent workspace memory",
"Advanced board clustering & layout AI",
"Richer document intelligence & rewrites",
"Apply coordinated multi-step canvas changes",
"Cross-project semantic search",
"Saved AI presets (tone, format, style)"];


export default function ValentaraAISection() {
  return (
    <section id="valentara-ai" className="py-20 bg-white overflow-hidden" data-ai-section>
      <div className="max-w-7xl mx-auto px-6">

        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-violet-200 bg-violet-50 text-violet-700 text-sm font-semibold mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Introducing Valentara AI 2.1
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-5 leading-tight">
            Intelligence woven into<br className="hidden md:block" />
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
              every layer of NexBoard
            </span>
          </h2>
          <p className="text-lg text-gray-500 max-w-2xl mx-auto leading-relaxed">
            Valentara AI 2.1 isn't a chatbot added on top — it's the intelligence layer woven into your canvas, documents, spreadsheets, and collaboration. Every user gets real, useful AI. Paid plans unlock deeper reasoning, more speed, and more power.
          </p>
        </div>

        {/* Two-column: demo card + capabilities grid */}
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-12 items-start mb-12">

          {/* Left: AI demo card */}
          <div className="relative">
            <div className="rounded-3xl p-8 relative overflow-hidden" style={{ background: "linear-gradient(145deg, #1e3a5f 0%, #5b21b6 55%, #7c3aed 100%)" }}>
              <div className="absolute inset-0 opacity-20" style={{ background: "radial-gradient(circle at 25% 40%, #ffffff40 0%, transparent 55%)" }} />
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-white font-bold text-sm">Valentara AI 2.1</p>
                    <p className="text-purple-200 text-xs">Workspace Intelligence · Active</p>
                  </div>
                  <div className="ml-auto flex items-center gap-1.5 bg-white/10 rounded-full px-3 py-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    <span className="text-green-200 text-xs font-medium">Live</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="bg-white/10 backdrop-blur rounded-2xl rounded-tl-sm p-3.5">
                    <p className="text-white/90 text-xs leading-relaxed">I can see 24 sticky notes across your board. I've identified <strong>4 main themes</strong>: User Research, Feature Gaps, Technical Debt, and Growth Opportunities. Want me to cluster and organize them?</p>
                  </div>
                  <div className="flex justify-end">
                    <div className="bg-white/20 backdrop-blur rounded-2xl rounded-tr-sm p-3.5 max-w-[80%]">
                      <p className="text-white text-xs">Yes — cluster them and generate a product roadmap from the top ideas.</p>
                    </div>
                  </div>
                  <div className="bg-white/10 backdrop-blur rounded-2xl rounded-tl-sm p-3.5">
                    <p className="text-white/90 text-xs leading-relaxed">Done! I've created 4 theme clusters and placed a structured Q1–Q4 roadmap directly onto your canvas with phases, milestones, and priority tags. ✦</p>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-white/20 grid grid-cols-3 gap-2">
                  {[{ label: "Context", value: "128K" }, { label: "Surfaces", value: "8+" }, { label: "Response", value: "~1s" }].map(({ label, value }) => (
                    <div key={label} className="text-center">
                      <p className="text-white font-bold text-xl">{value}</p>
                      <p className="text-purple-300 text-[10px] mt-0.5">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="absolute -bottom-4 -right-4 bg-white rounded-2xl shadow-xl border border-gray-100 px-4 py-3 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #7c3aed18, #1e3a5f18)" }}>
                <Zap className="w-4 h-4 text-violet-600" />
              </div>
              <div>
                <p className="text-xs font-bold text-gray-900">Free for everyone</p>
                <p className="text-[10px] text-gray-500 mt-0.5">Core AI in every plan</p>
              </div>
            </div>
          </div>

          {/* Right: capabilities */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="p-5 rounded-2xl bg-white border border-gray-200 hover:border-violet-300 hover:shadow-md transition-all group cursor-default">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3 bg-violet-50 shadow-sm transition-shadow group-hover:shadow-violet-100/80">
                  <Icon className="w-4 h-4 text-violet-600" />
                </div>
                <h3 className="text-sm font-bold text-gray-900 mb-1.5">{title}</h3>
                <p className="text-xs text-gray-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>




































































        

        {/* Free vs Pro comparison */}
        <div className="rounded-3xl border border-gray-100 bg-gray-50/80 p-8">
          <div className="text-center mb-8">
            <h3 className="text-2xl font-extrabold text-gray-900 mb-2">AI for every user. Pro power for every need.</h3>
            <p className="text-gray-500 text-sm max-w-xl mx-auto">The core tools and core AI are yours, always. Upgrade when you want the intelligence to go deeper, faster, and further.</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {/* Free */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-gray-500" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-sm">Valentara AI 2.1</p>
                  <p className="text-xs text-gray-400">Free for all users</p>
                </div>
              </div>
              <ul className="space-y-2.5">
                {FREE_FEATURES.map(f => (
                  <li key={f} className="flex items-start gap-2.5 text-xs text-gray-700">
                    <div className="w-4 h-4 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Check className="w-2.5 h-2.5 text-gray-600" />
                    </div>
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            {/* Pro */}
            <div className="rounded-2xl p-6 relative overflow-hidden" style={{ background: "linear-gradient(145deg, #1e3a5f, #5b21b6, #7c3aed)" }}>
              <div className="absolute inset-0 opacity-15" style={{ background: "radial-gradient(circle at 80% 20%, #ffffff44 0%, transparent 50%)" }} />
              <div className="relative z-10">
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Valentara AI 2.1 Pro</p>
                    <p className="text-purple-200 text-xs">Pro, Ultra & Enterprise</p>
                  </div>
                </div>
                <ul className="space-y-2.5">
                  {PRO_FEATURES.map(f => (
                    <li key={f} className="flex items-start gap-2.5 text-xs text-purple-100">
                      <div className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Sparkles className="w-2 h-2 text-white" />
                      </div>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="text-center mt-8">
            <Link to={createPageUrl("Pricing")} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:shadow-lg hover:scale-[1.02]" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
              <Sparkles className="w-4 h-4" />
              See all plans with Valentara AI 2.1
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </div>
      </section>
      );
      }
