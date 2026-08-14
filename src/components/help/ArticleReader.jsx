import React, { useEffect } from "react";
import { ArrowLeft, ArrowRight, FileText, Clock } from "lucide-react";

function renderBody(body) {
  return body.split("\n\n").map((para, i) => {
    // Standalone bold line → section heading
    if (para.startsWith("**") && para.endsWith("**") && !para.slice(2, -2).includes("**")) {
      return <h3 key={i} className="font-bold text-gray-900 mt-8 mb-3 text-lg">{para.replace(/\*\*/g, "")}</h3>;
    }
    // Bullet list block
    if (para.split("\n").every(l => l.trim().startsWith("- "))) {
      return (
        <ul key={i} className="list-disc pl-6 space-y-2 mb-5">
          {para.split("\n").map((l, j) => {
            const text = l.replace(/^\s*-\s/, "");
            const parts = text.split(/(\*\*.*?\*\*)/g).map((part, k) =>
              part.startsWith("**") ? <strong key={k} className="text-gray-800">{part.replace(/\*\*/g, "")}</strong> : part
            );
            return <li key={j} className="text-[15px] text-gray-600 leading-relaxed">{parts}</li>;
          })}
        </ul>
      );
    }
    // Numbered list block
    if (para.split("\n").every(l => /^\s*\d+\.\s/.test(l))) {
      return (
        <ol key={i} className="list-decimal pl-6 space-y-2 mb-5">
          {para.split("\n").map((l, j) => {
            const text = l.replace(/^\s*\d+\.\s/, "");
            const parts = text.split(/(\*\*.*?\*\*)/g).map((part, k) =>
              part.startsWith("**") ? <strong key={k} className="text-gray-800">{part.replace(/\*\*/g, "")}</strong> : part
            );
            return <li key={j} className="text-[15px] text-gray-600 leading-relaxed">{parts}</li>;
          })}
        </ol>
      );
    }
    const parts = para.split(/(\*\*.*?\*\*)/g).map((part, j) =>
      part.startsWith("**") ? <strong key={j} className="text-gray-800">{part.replace(/\*\*/g, "")}</strong> : part
    );
    return <p key={i} className="text-[15px] text-gray-600 leading-relaxed mb-4">{parts}</p>;
  });
}

export default function ArticleReader({ article, category, onBack, onOpenArticle, categories = [] }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [article]);

  if (!article) return null;

  const cat = categories.find(c => c.title === category);
  const siblings = cat ? cat.articles : [];
  const idx = siblings.findIndex(a => a.title === article.title);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
  const readMins = Math.max(1, Math.round(article.body.split(/\s+/).length / 200));

  return (
    <section className="py-12 px-6 min-h-screen bg-white">
      <div className="max-w-3xl mx-auto">
        {/* Breadcrumb / back */}
        <button onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-purple-600 hover:text-purple-800 transition-colors mb-8">
          <ArrowLeft className="w-4 h-4" /> Back to Help Center
        </button>

        {/* Header */}
        <div className="mb-8 pb-8 border-b border-gray-100">
          <div className="flex items-center gap-3 mb-3">
            {category && (
              <span className="text-xs font-bold text-purple-600 uppercase tracking-wider bg-purple-50 px-3 py-1 rounded-full">
                {category}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
              <Clock className="w-3.5 h-3.5" /> {readMins} min read
            </span>
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 leading-tight">{article.title}</h1>
        </div>

        {/* Body */}
        <article className="mb-14">
          {renderBody(article.body)}
        </article>

        {/* Prev / Next */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-12">
          {prev ? (
            <button onClick={() => onOpenArticle(prev, category)}
              className="flex items-center gap-3 bg-gray-50 hover:bg-purple-50 border border-gray-100 hover:border-purple-100 rounded-2xl p-4 text-left transition-all group">
              <ArrowLeft className="w-4 h-4 text-gray-400 group-hover:text-purple-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Previous</p>
                <p className="text-sm font-semibold text-gray-800 group-hover:text-purple-700 truncate">{prev.title}</p>
              </div>
            </button>
          ) : <div />}
          {next && (
            <button onClick={() => onOpenArticle(next, category)}
              className="flex items-center justify-end gap-3 bg-gray-50 hover:bg-purple-50 border border-gray-100 hover:border-purple-100 rounded-2xl p-4 text-right transition-all group">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Next</p>
                <p className="text-sm font-semibold text-gray-800 group-hover:text-purple-700 truncate">{next.title}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-purple-500 shrink-0" />
            </button>
          )}
        </div>

        {/* More in this category */}
        {siblings.length > 1 && (
          <div className="bg-gray-50 border border-gray-100 rounded-3xl p-6 mb-12">
            <h2 className="text-sm font-bold text-gray-900 mb-4">More in {category}</h2>
            <ul className="space-y-1">
              {siblings.filter(a => a.title !== article.title).map(a => (
                <li key={a.title}>
                  <button onClick={() => onOpenArticle(a, category)}
                    className="w-full flex items-center gap-2.5 py-2 px-2 -mx-2 rounded-lg text-left hover:bg-white transition-colors group">
                    <FileText className="w-3.5 h-3.5 text-gray-300 group-hover:text-purple-400 shrink-0" />
                    <span className="text-sm text-gray-600 group-hover:text-purple-700 transition-colors">{a.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Support CTA */}
        <div className="text-center py-8 border-t border-gray-100">
          <p className="text-sm text-gray-500 mb-1">Was this article helpful?</p>
          <p className="text-xs text-gray-400">
            Still stuck? Email <a href="mailto:support@nexboard.ca" className="text-purple-500 hover:underline font-semibold">support@nexboard.ca</a> — we respond within 1–2 business days.
          </p>
        </div>
      </div>
    </section>
  );
}
