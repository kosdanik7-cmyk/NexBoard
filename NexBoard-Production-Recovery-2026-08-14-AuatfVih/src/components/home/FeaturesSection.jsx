import React from "react";
import { CalendarRange, FileText, FolderKanban, MessageSquare, MousePointer2 } from "lucide-react";

export default function FeaturesSection() {
  return (
    <section id="features" className="overflow-hidden bg-slate-950 px-5 py-24 text-white sm:px-6">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.34fr_0.66fr] lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-300">One shared source of truth</p>
          <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">Keep the conversation beside the work.</h2>
          <p className="mt-5 max-w-xl text-base leading-8 text-slate-300">Files, plans, groups, comments, and live collaborators stay on the same board. People can see what changed and where the next decision belongs.</p>
          <ul className="mt-8 space-y-4 text-sm text-slate-200">
            <li className="flex gap-3"><MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />Thread comments directly on an object or board position.</li>
            <li className="flex gap-3"><FolderKanban className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />Move related objects as a group without losing their layout.</li>
            <li className="flex gap-3"><CalendarRange className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />Build dependencies and progress into one Project Plan.</li>
          </ul>
        </div>

        <div className="relative h-[480px] overflow-hidden rounded-2xl border border-slate-700 bg-slate-50 shadow-2xl sm:h-[560px]">
          <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(circle,#cbd5e1 1px,transparent 1px)", backgroundSize: "24px 24px" }} />
          <div className="absolute left-[7%] top-[9%] h-[44%] w-[43%] rounded-xl border-2 border-dashed border-violet-400 bg-violet-50/60 p-4">
            <span className="rounded bg-violet-700 px-2 py-1 text-[10px] font-bold text-white">Launch research group</span>
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900">Top customer questions</div>
            <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-[11px] leading-5 text-slate-600">Keep supporting evidence with each decision.</div>
          </div>
          <div className="absolute right-[5%] top-[8%] w-[41%] rounded-xl border border-slate-200 bg-white shadow-md">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 text-xs font-black text-slate-800"><FileText className="h-4 w-4 text-red-600" />Research brief.pdf</div>
            <div className="h-36 p-4"><div className="h-2 w-3/4 rounded bg-slate-200" /><div className="mt-3 h-2 rounded bg-slate-100" /><div className="mt-3 h-2 w-5/6 rounded bg-slate-100" /><div className="mt-8 rounded border-l-2 border-red-400 bg-red-50 p-2 text-[10px] text-red-800">Comment: confirm the source before launch.</div></div>
          </div>
          <div className="absolute bottom-[7%] left-[16%] right-[5%] rounded-xl border border-slate-200 bg-white p-4 shadow-md">
            <div className="flex items-center justify-between text-xs font-black text-slate-800"><span className="flex items-center gap-2"><CalendarRange className="h-4 w-4 text-violet-700" />Project Plan</span><span className="text-[10px] font-semibold text-slate-400">Month</span></div>
            <div className="mt-4 grid grid-cols-[90px_1fr] gap-x-4 gap-y-3 text-[10px] text-slate-600"><span>Research</span><span className="h-2 w-[52%] rounded bg-slate-700" /><span>Design</span><span className="ml-[22%] h-2 w-[48%] rounded bg-violet-600" /><span>Build</span><span className="ml-[50%] h-2 w-[42%] rounded bg-blue-600" /></div>
          </div>
          <div className="demo-cursor demo-cursor-one absolute left-[52%] top-[42%] text-violet-700"><MousePointer2 className="h-5 w-5 fill-current" /><span className="ml-3 -mt-1 block rounded bg-violet-700 px-2 py-1 text-[9px] font-bold text-white">Maya</span></div>
          <div className="demo-cursor demo-cursor-two absolute bottom-[28%] right-[18%] text-emerald-700"><MousePointer2 className="h-5 w-5 fill-current" /><span className="ml-3 -mt-1 block rounded bg-emerald-700 px-2 py-1 text-[9px] font-bold text-white">Noah</span></div>
        </div>
      </div>
    </section>
  );
}
