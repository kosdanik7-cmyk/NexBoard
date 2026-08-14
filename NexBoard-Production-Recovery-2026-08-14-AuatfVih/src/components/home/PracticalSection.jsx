import React from "react";
import { Link } from "react-router-dom";
import { FileSpreadsheet, FileText, Presentation, Sheet } from "lucide-react";

export default function PracticalSection() {
  return (
    <section className="bg-slate-50 px-5 py-24 sm:px-6">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:items-center">
        <div className="relative min-h-[480px]">
          <div className="absolute left-0 top-0 w-[72%] rounded-2xl border border-slate-200 bg-white p-5 shadow-lg"><div className="flex items-center gap-2 text-xs font-black text-slate-800"><FileText className="h-4 w-4 text-blue-600" />Campaign brief</div><div className="mt-5 space-y-3"><div className="h-2 w-2/3 rounded bg-slate-200" /><div className="h-2 rounded bg-slate-100" /><div className="h-2 w-5/6 rounded bg-slate-100" /></div><div className="mt-8 h-24 rounded-lg bg-blue-50" /></div>
          <div className="absolute right-0 top-[22%] w-[67%] rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"><div className="flex items-center gap-2 text-xs font-black text-slate-800"><FileSpreadsheet className="h-4 w-4 text-emerald-600" />Launch budget.xlsx</div><div className="mt-4 grid grid-cols-3 overflow-hidden rounded-lg border border-slate-200 text-[9px] text-slate-600">{["Item","Owner","Cost","Research","Maya","$1,200","Design","Noah","$3,400","Launch","Ari","$2,100"].map((cell,index)=><span key={index} className={`border-b border-r border-slate-100 p-2 ${index<3?"bg-emerald-50 font-bold":"bg-white"}`}>{cell}</span>)}</div></div>
          <div className="absolute bottom-0 left-[8%] w-[70%] rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-xl"><div className="flex items-center gap-2 text-xs font-black"><Presentation className="h-4 w-4 text-orange-300" />Launch review.pptx</div><div className="mt-4 grid h-28 place-items-center rounded-lg bg-slate-800 text-center"><div><p className="text-lg font-black">Ready for launch</p><p className="mt-1 text-[10px] text-slate-400">Presenter view · Slide 6 of 8</p></div></div></div>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Files stay useful</p>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">Review the file without losing the board around it.</h2>
          <p className="mt-5 text-base leading-8 text-slate-600">Upload PDFs, documents, spreadsheets, and presentations on any plan within its storage limits. The original stays available while editable tools open in focused editors.</p>
          <div className="mt-8 border-l-2 border-emerald-600 pl-5"><div className="flex items-center gap-2 text-sm font-black text-slate-900"><Sheet className="h-4 w-4 text-emerald-600" />One continuous workflow</div><p className="mt-2 text-sm leading-6 text-slate-600">Move a file beside a task, discuss it in a comment, present it, and export the board with its surrounding context.</p></div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm font-bold"><Link to="/features/documents" className="text-violet-700 hover:text-violet-900">Explore document tools</Link><Link to="/features" className="text-slate-700 hover:text-slate-950">See every feature</Link></div>
        </div>
      </div>
    </section>
  );
}
