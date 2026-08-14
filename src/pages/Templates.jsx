import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Layers3, Loader2, Search } from "lucide-react";
import { Link } from "react-router-dom";
import PageShell from "@/components/home/PageShell";
import { templateClient } from "@/api/backend/templateClient";

const STARTERS = [
  { name: "Brainstorm Board", description: "Capture and cluster ideas on a flexible sticky-note canvas.", category: "Ideation", template: "brainstorm", accent: "#facc15" },
  { name: "Product Roadmap", description: "Plan current, upcoming, and later work with milestones and owners.", category: "Planning", template: "roadmap", accent: "#3b82f6" },
  { name: "Meeting Notes", description: "Keep the agenda, decisions, attendees, and follow-ups together.", category: "Meetings", template: "meeting", accent: "#10b981" },
  { name: "Sprint Retrospective", description: "Collect what worked, what did not, and the next actions.", category: "Agile", template: "retro", accent: "#ec4899" },
  { name: "User Research Hub", description: "Connect interview notes, source material, and emerging themes.", category: "Research", template: "user_research", accent: "#8b5cf6" },
  { name: "Business Strategy", description: "Map strengths, weaknesses, opportunities, threats, and priorities.", category: "Strategy", template: "business_strategy", accent: "#f97316" },
  { name: "Content Calendar", description: "Plan publishing dates, owners, channels, and production status.", category: "Marketing", template: "content_calendar", accent: "#06b6d4" },
  { name: "Event Plan", description: "Coordinate the venue, budget, invitations, tasks, and run of show.", category: "Operations", template: "event_planning", accent: "#ef4444" },
  { name: "Research Project", description: "Track the question, hypothesis, sources, milestones, and findings.", category: "Research", template: "school_research", accent: "#6366f1" },
  { name: "Product Launch", description: "Align audience, message, channels, launch tasks, and announcement.", category: "Planning", template: "product_launch", accent: "#a855f7" },
  { name: "Document Workspace", description: "Start with a focused document and expand it beside your sources.", category: "Writing", template: "docs", accent: "#64748b" },
];

function TemplateArtwork({ accent = "#8b5cf6", objects = [] }) {
  const boxes = objects.length ? objects.slice(0, 8) : [
    { x: 7, y: 14, w: 34, h: 29 }, { x: 50, y: 8, w: 42, h: 18 }, { x: 50, y: 34, w: 23, h: 38 }, { x: 78, y: 34, w: 14, h: 20 },
  ];
  return <div className="relative h-36 overflow-hidden bg-slate-50 [background-image:radial-gradient(#d7deea_1px,transparent_1px)] [background-size:15px_15px]">
    {boxes.map((box, index) => <span key={index} className="absolute rounded-lg border border-black/5 shadow-sm" style={{ left: objects.length ? `${8 + (Math.abs(box.x) % 70)}%` : `${box.x}%`, top: objects.length ? `${8 + (Math.abs(box.y) % 65)}%` : `${box.y}%`, width: objects.length ? `${Math.max(12, Math.min(38, box.w / 8))}%` : `${box.w}%`, height: objects.length ? `${Math.max(12, Math.min(45, box.h / 6))}%` : `${box.h}%`, background: index === 0 ? accent : `${accent}${["28", "3d", "55"][index % 3]}` }} />)}
  </div>;
}

export default function Templates() {
  const [community, setCommunity] = useState([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(""); const [category, setCategory] = useState("All");
  useEffect(() => { templateClient.publicList({ limit: 100 }).then((result) => { setCommunity(result.templates || []); setTotal(Number(result.total || 0)); }).catch(() => {}).finally(() => setLoading(false)); }, []);
  const all = useMemo(() => [...STARTERS.map((item) => ({ ...item, starter: true })), ...community.map((item) => ({ ...item, starter: false, accent: "#8b5cf6" }))], [community]);
  const categories = useMemo(() => ["All", ...new Set(all.map((item) => item.category).filter(Boolean))], [all]);
  const filtered = all.filter((item) => (category === "All" || item.category === category) && `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <PageShell>
    <section className="relative overflow-hidden bg-slate-950 px-6 pb-20 pt-32 text-white"><div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(124,58,237,.35),transparent_34%),radial-gradient(circle_at_80%_75%,rgba(14,165,233,.22),transparent_30%)]" /><div className="relative mx-auto max-w-3xl text-center"><div className="mx-auto mb-5 grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-white/10"><Layers3 className="h-5 w-5" /></div><h1 className="text-4xl font-black tracking-tight sm:text-6xl">Start with a workspace that is ready to use.</h1><p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-300">Choose a built-in starter or a moderated community template, then adapt every object to your work.</p><p className="mt-4 text-xs font-semibold uppercase tracking-[.18em] text-violet-300">{STARTERS.length} built-in starters{total ? ` · ${total} community templates` : ""}</p></div></section>
    <section className="px-4 py-14 sm:px-6"><div className="mx-auto max-w-6xl"><div className="mb-8 flex flex-col gap-3 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search templates" className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></label><div className="flex max-w-full gap-2 overflow-x-auto pb-1">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold ${category === item ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{item}</button>)}</div></div>
      {loading && !all.length ? <div className="grid min-h-64 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-violet-600" /></div> : filtered.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((item) => <article key={`${item.starter ? "starter" : "community"}-${item.name}-${item.id || item.template}`} className="group overflow-hidden rounded-3xl border border-slate-200 bg-white transition duration-300 hover:-translate-y-1 hover:border-violet-300 hover:shadow-xl"><TemplateArtwork accent={item.accent} objects={item.previewObjects} /><div className="p-5"><div className="flex items-center justify-between gap-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-700">{item.category || "General"}</span><span className="text-[10px] font-semibold text-slate-600">{item.starter ? "Built in" : `v${item.version}`}</span></div><h2 className="mt-4 text-lg font-black text-slate-900">{item.name}</h2><p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{item.description || "A reusable community workspace for NexBoard."}</p><Link to={item.starter ? `/auth?mode=signup&from=${encodeURIComponent(`/Dashboard?template=${item.template}&name=${item.name}`)}` : `/auth?mode=signup&from=${encodeURIComponent("/Dashboard?openTemplates=1")}`} className="mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-bold text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">Use template <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></Link></div></article>)}</div> : <div className="rounded-3xl border border-dashed border-slate-200 py-20 text-center"><p className="font-bold text-slate-700">No templates match that search.</p><button onClick={() => { setSearch(""); setCategory("All"); }} className="mt-2 text-sm font-semibold text-violet-700">Clear filters</button></div>}
    </div></section>
    <section className="bg-slate-50 px-6 py-16 text-center"><h2 className="text-2xl font-black text-slate-900">Turn your best board into a reusable system.</h2><p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-500">Pro members can save personal templates. Ultra and Enterprise workspaces can maintain shared team versions.</p><Link to="/auth?mode=signup&from=%2FDashboard" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white">Create a free workspace <ArrowRight className="h-4 w-4" /></Link></section>
  </PageShell>;
}
