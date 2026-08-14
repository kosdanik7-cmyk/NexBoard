import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bot, CalendarRange, FileText, MessageSquare, MousePointer2, PenTool, Play, Sheet, StickyNote } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

const TOOL_ICONS = [MousePointer2, PenTool, StickyNote, FileText, Sheet];

export default function HeroSection() {
  return (
    <section className="overflow-hidden border-b border-slate-100 bg-white pb-20 pt-32 sm:pt-36">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <div className="mx-auto max-w-4xl text-center">
          <p data-hero-badge className="mb-5 text-sm font-bold text-violet-700">A collaborative workspace for real project work</p>
          <h1 data-hero-headline className="text-5xl font-black leading-[1.06] tracking-[-0.045em] text-slate-950 sm:text-6xl lg:text-7xl">
            One canvas for the work that usually gets split across five tools.
          </h1>
          <p data-hero-subheading className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-600 sm:text-xl">
            Plan projects, review files, write documents, build Project Plans, run meetings, and collaborate live without splitting the work across disconnected tools.
          </p>
          <div data-hero-ctas className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/auth?mode=signup&from=%2FDashboard" onClick={() => trackEvent("signup_started", { source: "hero" })} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-violet-700 px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-violet-800">
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
            <button type="button" onClick={() => { trackEvent("demo_viewed", { source: "hero" }); document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-7 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50">
              <Play className="h-4 w-4" /> Explore NexBoard
            </button>
          </div>
        </div>

        <div data-hero-mockup className="mt-14 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_70px_-35px_rgba(15,23,42,0.45)]">
          <div className="flex h-12 items-center gap-3 border-b border-slate-200 bg-slate-50 px-4">
            <img src="/nexboard-logo-32.png" alt="" className="h-5 w-5" />
            <strong className="text-xs text-slate-800">Product launch workspace</strong>
            <span className="ml-auto rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">Saved</span>
          </div>
          <div className="relative h-[390px] overflow-hidden bg-slate-50 sm:h-[500px]">
            <div className="absolute inset-0 opacity-80" style={{ backgroundImage: "radial-gradient(circle, #cbd5e1 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
            <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm sm:left-5">
              {TOOL_ICONS.map((Icon, index) => <span key={index} className={`grid h-8 w-8 place-items-center rounded-lg ${index === 0 ? "bg-violet-700 text-white" : "text-slate-500"}`}><Icon className="h-4 w-4" /></span>)}
            </div>
            <article className="absolute left-[17%] top-[13%] w-[31%] min-w-40 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900"><StickyNote className="h-4 w-4" />Customer problem</div>
              <p className="mt-2 text-[11px] leading-5 text-amber-800">Teams lose decisions when planning, files, and feedback live in separate places.</p>
            </article>
            <article className="absolute right-[7%] top-[9%] w-[38%] rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-bold text-slate-800"><CalendarRange className="h-4 w-4 text-violet-700" />Launch plan</span><span className="text-[10px] text-slate-400">Month</span></div>
              <div className="mt-4 grid grid-cols-[80px_1fr] gap-x-3 gap-y-3 text-[10px] text-slate-500">
                <span>Research</span><span className="h-2 rounded-full bg-slate-800" />
                <span>Design</span><span className="ml-[18%] h-2 w-[66%] rounded-full bg-violet-600" />
                <span>Build</span><span className="ml-[42%] h-2 w-[54%] rounded-full bg-blue-600" />
              </div>
            </article>
            <article className="absolute bottom-[11%] left-[23%] w-[42%] rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800"><FileText className="h-4 w-4 text-blue-700" />Review notes</div>
              <p className="mt-2 text-[11px] leading-5 text-slate-600">Keep the source document, feedback, and next steps together on the board.</p>
              <div className="mt-3 flex items-center gap-2 text-[10px] font-semibold text-violet-700"><MessageSquare className="h-3.5 w-3.5" />3 resolved comments</div>
            </article>
            <div className="demo-cursor demo-cursor-one absolute left-[47%] top-[37%] z-20 text-violet-700" aria-hidden="true"><MousePointer2 className="h-5 w-5 fill-current" /><span className="ml-3 -mt-1 block w-max rounded bg-violet-700 px-2 py-1 text-[9px] font-bold text-white">Maya</span></div>
            <div className="demo-cursor demo-cursor-two absolute bottom-[22%] left-[62%] z-20 text-blue-700" aria-hidden="true"><MousePointer2 className="h-5 w-5 fill-current" /><span className="ml-3 -mt-1 block w-max rounded bg-blue-700 px-2 py-1 text-[9px] font-bold text-white">Noah</span></div>
            <div className="demo-cursor demo-cursor-three absolute right-[12%] top-[28%] z-20 hidden text-emerald-700 sm:block" aria-hidden="true"><MousePointer2 className="h-5 w-5 fill-current" /><span className="ml-3 -mt-1 block w-max rounded bg-emerald-700 px-2 py-1 text-[9px] font-bold text-white">Ari</span></div>
            <aside className="absolute bottom-[7%] right-[5%] hidden w-[25%] rounded-xl border border-slate-800 bg-slate-950 p-4 text-white shadow-md sm:block">
              <div className="flex items-center gap-2 text-xs font-bold"><Bot className="h-4 w-4 text-violet-300" />Valentara AI</div>
              <p className="mt-2 text-[10px] leading-5 text-slate-300">I can summarize this board or turn the selected notes into tasks.</p>
            </aside>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-slate-500">A representative view of the NexBoard canvas and built-in tools.</p>
      </div>
    </section>
  );
}
