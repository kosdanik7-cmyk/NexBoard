import React from "react";
import { MessageCircle, MonitorPlay, Users } from "lucide-react";

export default function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-white px-5 py-24 sm:px-6">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.42fr_0.58fr] lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Live collaboration and meetings</p>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">Start together, even when you are the first person there.</h2>
          <p className="mt-5 text-base leading-8 text-slate-600">An editor can begin a meeting alone, invite everyone with project access, present the board, capture shared notes, and end the session for every participant.</p>
          <div className="mt-8 space-y-5 text-sm text-slate-700">
            <p className="flex gap-3"><Users className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />Presence shows who is active, away, or disconnected without duplicating the same person.</p>
            <p className="flex gap-3"><MonitorPlay className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />Presenter following keeps the team on the same part of the board.</p>
            <p className="flex gap-3"><MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />Chat, reactions, decisions, and action items remain attached to the meeting.</p>
          </div>
        </div>
        <div className="relative min-h-[500px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-5 shadow-xl">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><span className="text-xs font-black text-slate-800">Q3 planning board</span><div className="flex -space-x-2"><span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-violet-600 text-[9px] font-black text-white">M</span><span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-emerald-600 text-[9px] font-black text-white">N</span><span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-blue-600 text-[9px] font-black text-white">A</span></div></div><div className="relative h-64 overflow-hidden" style={{ backgroundImage: "radial-gradient(circle,#cbd5e1 1px,transparent 1px)", backgroundSize: "22px 22px" }}><div className="absolute left-[12%] top-[18%] rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900">Priorities</div><div className="absolute right-[12%] top-[22%] h-28 w-[46%] rounded-lg border border-violet-200 bg-white p-3"><p className="text-[10px] font-black text-slate-700">Project Plan</p><div className="mt-4 h-2 w-3/4 rounded bg-violet-600" /><div className="ml-[30%] mt-3 h-2 w-1/2 rounded bg-blue-600" /></div></div></div>
          <div className="absolute left-8 right-8 top-[58%] rounded-xl border border-violet-200 bg-white p-4 shadow-xl"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-violet-100 text-sm font-black text-violet-700">M</span><div className="min-w-0 flex-1"><p className="text-xs font-black text-slate-900">Maya started “Q3 planning”</p><p className="mt-1 text-[10px] text-slate-500">Follow the presentation or join the discussion.</p></div><button type="button" className="rounded-lg bg-violet-700 px-4 py-2 text-[10px] font-black text-white">Join</button></div></div>
          <div className="absolute bottom-5 left-5 right-5 rounded-xl bg-slate-950 p-4 text-white shadow-xl"><div className="flex items-center justify-between"><div><p className="text-xs font-black">Meeting notes</p><p className="mt-1 text-[10px] text-slate-400">2 decisions · 3 action items</p></div><span className="rounded bg-red-600 px-2 py-1 text-[9px] font-black">End meeting</span></div></div>
        </div>
      </div>
    </section>
  );
}
