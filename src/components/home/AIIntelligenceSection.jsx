import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bot, Check, HardDrive } from "lucide-react";
import { getPublicCapabilities } from "@/api/backend/capabilityClient";

export default function AIIntelligenceSection() {
  const [capabilities, setCapabilities] = useState(null);
  useEffect(() => { getPublicCapabilities().then(setCapabilities).catch(() => setCapabilities(null)); }, []);
  const availableIntegrations = [
    capabilities?.providers?.googleDrive?.available ? "Google Drive" : null,
    capabilities?.providers?.clickUp?.available ? "ClickUp" : null,
  ].filter(Boolean);
  return (
    <section className="border-t border-slate-200 bg-slate-50 px-5 py-24 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <div>
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-slate-950 text-white"><Bot className="h-5 w-5" /></div>
            <h2 className="mt-6 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">Valentara understands the board before it acts.</h2>
            <p className="mt-5 text-base leading-8 text-slate-600">Ask a question in Discussion mode or request a canvas change. Valentara uses the current project and selection, cites real board objects, and asks for approval before a large or destructive change.</p>
            <ul className="mt-7 space-y-3 text-sm text-slate-700"><li className="flex gap-3"><Check className="mt-0.5 h-4 w-4 text-emerald-600" />Board discussion and supported canvas actions on every plan.</li><li className="flex gap-3"><Check className="mt-0.5 h-4 w-4 text-emerald-600" />File analysis and generated visuals on paid tiers.</li><li className="flex gap-3"><Check className="mt-0.5 h-4 w-4 text-emerald-600" />Saved conversations, explicit memory controls, and undoable action plans.</li></ul>
            <Link to="/valentara-ai" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-sm font-black text-white transition-colors hover:bg-slate-800">Explore Valentara AI 3.0<ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"><div className="flex items-center gap-3 border-b border-slate-100 pb-4"><img src="/valentara-logo-transparent.png" alt="" className="h-9 w-9 rounded-lg bg-black object-contain" /><div><p className="text-sm font-black text-slate-900">Valentara AI</p><p className="text-[10px] font-semibold text-slate-500">Discussion mode</p></div></div><div className="mt-5 rounded-xl bg-slate-100 p-4 text-sm leading-6 text-slate-700">What is blocking the launch plan?</div><div className="ml-8 mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-7 text-slate-700 shadow-sm">Two launch tasks depend on the unfinished research review. I found the dependency in the Project Plan and the decision note beside it.<div className="mt-3 flex flex-wrap gap-2"><span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-700">Project Plan</span><span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-700">Research decision</span></div></div></div>
        </div>

        {availableIntegrations.length > 0 && <div className="mt-20 flex flex-col gap-6 border-t border-slate-200 pt-10 sm:flex-row sm:items-center"><div className="grid h-10 w-10 place-items-center rounded-lg bg-white text-blue-700 shadow-sm"><HardDrive className="h-5 w-5" /></div><div className="flex-1"><h3 className="text-lg font-black text-slate-900">Configured integrations</h3><p className="mt-1 text-sm text-slate-600">This deployment currently supports {availableIntegrations.join(" and ")}.</p></div><Link to="/integrations/google-drive" className="text-sm font-black text-violet-700">See integration details</Link></div>}

        <div className="mt-20 flex flex-col gap-6 border-t border-slate-200 pt-10 lg:flex-row lg:items-end"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Five clear tiers</p><h3 className="mt-3 text-3xl font-black text-slate-950">Start free. Add capacity when the work grows.</h3><p className="mt-3 text-sm leading-6 text-slate-600">Free, Pro, Ultra, Business, and Enterprise use one authoritative plan catalogue for pricing, limits, AI, exports, seats, and integrations.</p></div><div className="flex flex-wrap gap-2 lg:ml-auto">{["Free","Pro","Ultra","Business","Enterprise"].map((plan)=><span key={plan} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700">{plan}</span>)}</div><Link to="/pricing" className="inline-flex shrink-0 items-center gap-2 text-sm font-black text-violet-700">Compare plans<ArrowRight className="h-4 w-4" /></Link></div>
        </div>
    </section>
  );
}
