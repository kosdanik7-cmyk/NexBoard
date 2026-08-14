import React from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, Clock } from "lucide-react";
import PageShell from "@/components/home/PageShell";
import NewsletterSignup from "@/components/marketing/NewsletterSignup";
import { blogPosts } from "./Blog";

function ArticleBody({ body }) {
  return body.split("\n\n").map((paragraph, index) => {
    if (paragraph.startsWith("**") && paragraph.endsWith("**") && !paragraph.slice(2).includes("**")) {
      return <h2 key={index} className="mb-3 mt-9 text-xl font-black text-slate-900">{paragraph.replace(/\*\*/g, "")}</h2>;
    }
    const parts = paragraph.split(/(\*\*.*?\*\*)/g).map((part, partIndex) =>
      part.startsWith("**") ? <strong key={partIndex} className="font-extrabold text-slate-800">{part.replace(/\*\*/g, "")}</strong> : part
    );
    return <p key={index} className="mb-5 text-base leading-8 text-slate-600">{parts}</p>;
  });
}

export default function BlogArticle() {
  const { slug } = useParams();
  const post = blogPosts.find((item) => item.slug === slug);
  if (!post) return <Navigate to="/blog" replace />;

  return (
    <PageShell>
      <article className="px-5 pb-20 pt-32 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <Link to="/blog" className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-violet-700 hover:text-violet-900">
            <ArrowLeft className="h-4 w-4" /> Back to all articles
          </Link>
          <div className={`mb-5 inline-flex rounded-full px-3 py-1 text-xs font-bold ${post.categoryColor}`}>{post.category}</div>
          <h1 className="text-4xl font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">{post.title}</h1>
          <p className="mt-5 text-lg leading-8 text-slate-500">{post.excerpt}</p>
          <div className="mt-6 flex flex-wrap items-center gap-5 border-b border-slate-200 pb-8 text-sm text-slate-400">
            <span className="inline-flex items-center gap-2"><Calendar className="h-4 w-4" />{post.date}</span>
            <span className="inline-flex items-center gap-2"><Clock className="h-4 w-4" />{post.readTime}</span>
          </div>
          <div className="py-9"><ArticleBody body={post.body} /></div>
          <aside className="rounded-3xl border border-violet-100 bg-gradient-to-br from-slate-50 to-violet-50 p-6 text-center sm:p-9">
            <h2 className="text-2xl font-black text-slate-900">Keep building with NexBoard</h2>
            <p className="mb-5 mt-2 text-sm text-slate-500">Get product updates and create your free workspace in one step.</p>
            <NewsletterSignup source={`article-${post.slug}`} />
          </aside>
        </div>
      </article>
    </PageShell>
  );
}
