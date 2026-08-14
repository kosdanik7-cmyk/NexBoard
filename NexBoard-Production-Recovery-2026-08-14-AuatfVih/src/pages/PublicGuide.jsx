import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import { PUBLIC_GUIDES } from "@/components/marketing/publicGuides";

export default function PublicGuide() {
  const { pathname } = useLocation();
  const page = PUBLIC_GUIDES[pathname];
  if (!page) return null;
  return <PageShell>
    <main data-page-content>
      <section className="border-b border-slate-200 bg-slate-950 px-6 pb-20 pt-32 text-white">
        <div className="mx-auto max-w-4xl">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">{page.eyebrow}</p>
          <h1 className="mt-5 max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">{page.title}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">{page.description}</p>
        </div>
      </section>
      <article className="px-6 py-16">
        <div className="mx-auto max-w-4xl">
          <section aria-labelledby="direct-answer" className="rounded-3xl border border-violet-200 bg-violet-50 p-6 sm:p-8">
            <h2 id="direct-answer" className="text-sm font-black uppercase tracking-[.16em] text-violet-800">Direct answer</h2>
            <p className="mt-3 text-lg leading-8 text-slate-800">{page.answer}</p>
          </section>
          {page.steps?.length ? <section data-scroll-reveal className="mt-12"><h2 className="text-2xl font-black text-slate-950">How to get started</h2><ol className="mt-6 space-y-4">{page.steps.map((step, index) => <li key={step} className="flex gap-4 rounded-2xl border border-slate-200 p-5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-950 text-sm font-black text-white">{index + 1}</span><p className="pt-1 text-sm leading-6 text-slate-600">{step}</p></li>)}</ol></section> : null}
          {page.sections?.length ? <div className="mt-12 grid gap-5 sm:grid-cols-2">{page.sections.map(([title, body]) => <section data-scroll-reveal key={title} className="rounded-3xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-black text-slate-900">{title}</h2><p className="mt-3 text-sm leading-7 text-slate-600">{body}</p></section>)}</div> : null}
          {page.definitions?.length ? <section className="mt-12"><h2 className="text-2xl font-black text-slate-950">Definitions</h2><dl className="mt-6 divide-y divide-slate-200 rounded-3xl border border-slate-200 px-6">{page.definitions.map(([term, definition]) => <div key={term} className="py-5"><dt className="font-black text-slate-900">{term}</dt><dd className="mt-1 text-sm leading-6 text-slate-600">{definition}</dd></div>)}</dl></section> : null}
          {page.faqs?.length ? <section className="mt-12"><h2 className="text-2xl font-black text-slate-950">Questions and answers</h2><div className="mt-6 space-y-4">{page.faqs.map(([question, answer]) => <section key={question} className="rounded-2xl border border-slate-200 p-6"><h3 className="font-black text-slate-900">{question}</h3><p className="mt-2 text-sm leading-7 text-slate-600">{answer}</p></section>)}</div></section> : null}
          <aside className="mt-14 flex flex-col justify-between gap-5 rounded-3xl bg-slate-950 p-7 text-white sm:flex-row sm:items-center"><div><p className="flex items-center gap-2 text-sm font-bold"><Check className="h-4 w-4 text-emerald-400" />Start with the complete Free canvas</p><p className="mt-2 text-sm text-slate-400">No credit card is required to create a workspace.</p></div><Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-slate-950">Create workspace <ArrowRight className="h-4 w-4" /></Link></aside>
        </div>
      </article>
    </main>
  </PageShell>;
}
