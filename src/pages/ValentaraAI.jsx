import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bot, FileText, Image, MessageCircle, ShieldCheck } from "lucide-react";
import { PLAN_CATALOGUE } from "@nexboard/contracts";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";

const PLAN_ORDER = ["free", "pro", "ultra", "business", "enterprise"];

export default function ValentaraAI() {
  return (
    <div className="marketing-page min-h-screen bg-white font-sans">
      <Navbar />
      <main data-page-content>
        <section className="border-b border-slate-100 px-5 pb-24 pt-36 sm:px-6">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.5fr_0.5fr] lg:items-center">
            <div>
              <p className="text-sm font-black text-violet-700">Valentara AI 3.0</p>
              <h1 className="mt-4 text-5xl font-black leading-[1.06] tracking-[-0.045em] text-slate-950 sm:text-6xl">A board assistant that can explain, plan, and act.</h1>
              <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">Valentara reads the project inventory and current selection, answers in Discussion mode, and prepares native canvas actions for approval. Its local engine works without a third-party model key; deployments can optionally route plans to configured provider models.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-slate-950 px-6 text-sm font-black text-white hover:bg-slate-800">Try it free<ArrowRight className="h-4 w-4" /></Link><Link to="/pricing" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 px-6 text-sm font-black text-slate-700 hover:bg-slate-50">Compare plans</Link></div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-xl">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-4"><img src="/valentara-logo-transparent.png" alt="Valentara" className="h-10 w-10 rounded-lg bg-black object-contain" /><div><p className="text-sm font-black text-slate-900">Valentara AI</p><p className="text-[10px] font-semibold text-slate-500">Discussion mode · Board grounded</p></div></div>
              <div className="ml-10 mt-5 rounded-xl bg-slate-900 p-4 text-sm leading-6 text-white">Which tasks are blocked by research?</div>
              <div className="mr-6 mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-7 text-slate-700 shadow-sm">The onboarding review and launch copy both depend on the unfinished research task. I found those links in the Project Plan.<div className="mt-3 flex gap-2"><span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-black text-violet-700">Project Plan</span><span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-black text-violet-700">Research task</span></div></div>
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-black text-amber-900">Proposed canvas changes</p><p className="mt-1 text-xs leading-5 text-amber-800">Update two task statuses and add a dependency note. Nothing changes until you approve.</p><div className="mt-3 flex gap-2"><span className="rounded-lg bg-amber-700 px-3 py-1.5 text-[10px] font-black text-white">Approve</span><span className="rounded-lg border border-amber-300 px-3 py-1.5 text-[10px] font-black text-amber-800">Cancel</span></div></div>
            </div>
          </div>
        </section>

        <section className="bg-slate-950 px-5 py-24 text-white sm:px-6">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.36fr_0.64fr]">
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-300">What it does today</p><h2 className="mt-4 text-3xl font-black sm:text-5xl">Useful actions, with visible boundaries.</h2><p className="mt-5 text-sm leading-7 text-slate-300">Valentara never needs to pretend a change succeeded. Small safe actions can apply immediately; larger, destructive, or multi-object work becomes an approval plan with undo data.</p></div>
            <div className="divide-y divide-slate-800 border-y border-slate-800">
              {[{icon:MessageCircle,title:"Discuss the board",body:"Summarize the project, reason about selected items, and answer without changing the canvas."},{icon:Bot,title:"Create and edit native objects",body:"Prepare notes, tasks, checklists, documents, code, mind maps, colours, layers, and supported object updates."},{icon:FileText,title:"Use file context on paid tiers",body:"Board uploads are available to everyone. Sending a stored file into AI analysis requires Pro, Ultra, Business, or Enterprise."},{icon:Image,title:"Capture visual context",body:"Canvas screenshots are available on every plan. Generated visuals follow the server-derived image entitlement."},{icon:ShieldCheck,title:"Keep the user in control",body:"Structured operations use real object IDs, board citations are validated, and destructive plans require explicit approval."}].map(({icon:Icon,title,body})=><article key={title} className="flex gap-4 py-6"><Icon className="mt-1 h-5 w-5 shrink-0 text-violet-300" /><div><h3 className="font-black">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{body}</p></div></article>)}
            </div>
          </div>
        </section>

        <section className="px-5 py-24 sm:px-6">
          <div className="mx-auto max-w-7xl"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">AI by plan</p><h2 className="mt-4 text-3xl font-black text-slate-950 sm:text-4xl">One catalogue controls the promises.</h2><p className="mt-4 text-sm leading-7 text-slate-600">Allowances and capabilities below come from the same plan contract used by the backend.</p></div>
            <div className="mt-10 overflow-x-auto rounded-2xl border border-slate-200"><table className="w-full min-w-[760px] text-left"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-4">Plan</th><th className="px-5 py-4">Requests</th><th className="px-5 py-4">Context</th><th className="px-5 py-4">File analysis</th><th className="px-5 py-4">Generated visuals</th></tr></thead><tbody className="divide-y divide-slate-100">{PLAN_ORDER.map((id)=>{const plan=PLAN_CATALOGUE[id]; const requests=plan.aiMonthlyRequestsPerSeat ? `${plan.aiMonthlyRequestsPerSeat.toLocaleString()} / paid seat` : plan.aiMonthlyRequests == null ? "Contract defined" : plan.aiMonthlyRequests.toLocaleString(); return <tr key={id} className="text-sm text-slate-700"><th className="px-5 py-4 font-black text-slate-900">{plan.displayName}</th><td className="px-5 py-4">{requests}</td><td className="px-5 py-4">{plan.aiContextLabel}</td><td className="px-5 py-4">{plan.aiFileIngestion ? "Included" : "Not included"}</td><td className="px-5 py-4">{plan.aiImageGeneration ? "Included" : "Not included"}</td></tr>})}</tbody></table></div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 px-5 py-20 text-center sm:px-6"><h2 className="text-3xl font-black text-slate-950">Start with the local engine. Add a plan when you need more.</h2><p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-slate-600">Every account can discuss the board and request supported canvas actions. No credit card is required for Free.</p><Link to="/auth?mode=signup&from=%2FDashboard" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-7 py-3.5 text-sm font-black text-white hover:bg-violet-800">Start free<ArrowRight className="h-4 w-4" /></Link></section>
      </main>
      <Footer />
    </div>
  );
}
