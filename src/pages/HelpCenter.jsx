import React, { useEffect, useState, useMemo } from "react";
import PageShell from "@/components/home/PageShell";
import { Link } from "react-router-dom";
import { Search, BookOpen, Zap, Users, CreditCard, Layout, ChevronDown, ChevronUp, FileText, Settings, Plug, ArrowRight } from "lucide-react";
import ArticleReader from "@/components/help/ArticleReader";
import { PLAN_CATALOGUE } from "@nexboard/contracts";

const iconMap = { BookOpen, Layout, Users, Zap, Plug, CreditCard, Settings };

const faqs = [
  {
    q: "How do I invite someone to my workspace?",
    a: `Open any canvas and click the Share button in the top-right header. A panel will appear where you can enter your teammate's email address. They'll receive an email invitation with a direct link to join.

If they don't already have a NexBoard account, they'll be prompted to create a free one first. Once they accept, they'll appear in your workspace's collaborator list and you'll see their cursor on the canvas when they're active.

You can also manage collaborator access from your Dashboard — click the three-dot menu on any project card and select "Manage Collaborators."`,
  },
  {
    q: "Can I use NexBoard for free?",
    a: `Yes. The Free plan is genuinely useful and has no time limit. It includes:

• ${PLAN_CATALOGUE.free.workspaceLimit} workspace and ${PLAN_CATALOGUE.free.projectLimit} projects
• Unlimited drawing tools and canvas objects
• Real-time collaboration with up to ${PLAN_CATALOGUE.free.collaboratorLimit} people
• ${PLAN_CATALOGUE.free.aiMonthlyRequests} Valentara AI requests each month
• General file uploads up to ${Math.round(PLAN_CATALOGUE.free.maxFileBytes / 1024 / 1024)} MB per file
• Export to PNG and PDF
• ${PLAN_CATALOGUE.free.versionRetentionDays} days of version history

When you need more storage, collaborators, AI file analysis, protected sharing, or longer history, you can upgrade to Pro or Ultra. The Pricing page reads these limits from the same catalogue used by the server.`,
  },
  {
    q: "How does real-time collaboration work?",
    a: `When two or more people have the same canvas open, changes sync in real time — typically within 100–300ms. You'll see each collaborator's cursor moving on the canvas with their name label. Any object one person moves, edits, or creates appears immediately for everyone else.

NexBoard uses a conflict resolution system so that simultaneous edits to the same object are merged intelligently rather than one overwriting the other. If two people type in the same text box at the same time, both inputs are preserved.

Presence indicators in the top header show you which team members are currently on the canvas. Click any avatar to jump your view to where that person is working.`,
  },
  {
    q: "How do I export my canvas?",
    a: `Click the Export button (download icon) in the canvas toolbar on the left side. A panel will appear with these options:

• Format: PNG, JPEG, WebP, or PDF
• Area: Export the full canvas or a selected region
• Scale: 1x, 2x, or 4x resolution (for high-DPI screens and print)
• Quality: Adjustable for JPEG and WebP

To export just part of your canvas, toggle "Select export area" in the export panel, then draw a rectangle around the region you want. This is useful for exporting individual frames or sections of a large board.

PDF export preserves the canvas as a multi-page document with page breaks based on your canvas dimensions.`,
  },
  {
    q: "How do I use Valentara AI?",
    a: `Valentara AI can be accessed in two ways:

1. The AI side panel — click the ✦ (sparkle) button in the top-right of the canvas header. This opens a full chat panel where you can ask questions, request summaries, generate content, and have extended conversations. The AI has access to everything on your canvas.

2. The AI Context Toolbar — select any object on the canvas (sticky note, text box, document) and a small floating toolbar will appear. It offers quick actions like "Expand this," "Rewrite this," "Summarize," "Turn into a checklist," and more. This is faster for single-object tasks.

For best results, give the AI specific context. Instead of "write something about our product," try "write a 3-paragraph executive summary for the product roadmap visible on this canvas."`,
  },
  {
    q: "Can I connect NexBoard to ClickUp and Google Drive?",
    a: `Yes. NexBoard connects to both.

ClickUp: The canvas panel can open ClickUp alongside your board for task references. Automatic two-way task synchronisation is shown only when it is enabled for your deployment.

Google Drive: Connect your Drive to import files directly onto the canvas, and to save your canvas exports straight to a Drive folder instead of downloading them locally.

You can also record voice notes right on the canvas — NexBoard stores the audio and can generate an AI transcript and summary for each one.`,
  },
  {
    q: "Can I restore a previous version of my canvas?",
    a: `Yes. Click the clock (⏱) icon in the canvas header to open the Version History panel. You'll see a list of snapshots with timestamps and the name of the user who triggered each save.

Click any snapshot to enter preview mode — the canvas becomes read-only and shows the historical state. You can pan and zoom freely. When you've found the version you want, click "Restore this version." This creates a new snapshot of the current state first, so you can always undo the restore if needed.

Free: ${PLAN_CATALOGUE.free.versionRetentionDays} days. Pro: ${PLAN_CATALOGUE.pro.versionRetentionDays} days. Ultra: unlimited.`,
  },
  {
    q: "Is my data secure and private?",
    a: `Yes. All data is encrypted in transit using TLS 1.3 and encrypted at rest. We do not sell your data. We do not use your canvas content to train AI models. Valentara AI processes your inputs only to generate responses in the moment — your workspace data is not retained or used for AI training.

Access to production data is restricted to a small number of authorized personnel and requires multi-factor authentication. We conduct regular security reviews and will notify you promptly of any data breach.

For full details, see our Privacy Policy.`,
  },
  {
    q: "What happens to my data if I cancel my subscription?",
    a: `If you downgrade from a paid plan to Free, you retain access to your data but your account follows the Free catalogue limit of ${PLAN_CATALOGUE.free.workspaceLimit} workspace and ${PLAN_CATALOGUE.free.projectLimit} projects. Content above an enforced limit becomes read-only after the configured grace period; it is not silently deleted.

If you delete your account entirely, all your data (workspaces, canvases, documents) is permanently deleted within 30 days. This cannot be undone. We recommend exporting anything you want to keep before deleting your account.`,
  },
  {
    q: "Does NexBoard have a mobile app?",
    a: `NexBoard is fully optimized for mobile browsers — you can use it on iPhone or Android by visiting nexboard.ca in your mobile browser. Touch gestures are supported for pan (two-finger drag), zoom (pinch), and drawing.

NexBoard currently runs as a responsive browser application. A separate native mobile app does not have a published release date; use product updates for any future announcement.`,
  },
];

export default function HelpCenter() {
  const [helpCategories, setHelpCategories] = useState([]);
  const [helpError, setHelpError] = useState("");
  const [open, setOpen] = useState(null);
  const [expandedCat, setExpandedCat] = useState(null);
  const [activeArticle, setActiveArticle] = useState(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/generated/help-articles.json", { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(`Help content failed (${response.status}).`); return response.json(); })
      .then((payload) => setHelpCategories(Array.isArray(payload?.categories) ? payload.categories : []))
      .catch((error) => { if (error?.name !== "AbortError") setHelpError("Help articles could not be loaded. Please retry or contact support."); });
    return () => controller.abort();
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const results = [];
    helpCategories.forEach(cat => {
      cat.articles.forEach(article => {
        if (article.title.toLowerCase().includes(q) || article.body.toLowerCase().includes(q)) {
          results.push({ ...article, category: cat.title });
        }
      });
    });
    return results;
  }, [query]);

  // Reading mode — replaces the browse view entirely so the article is easy to read
  if (activeArticle) {
    return (
      <PageShell>
        <ArticleReader
          article={activeArticle.article}
          category={activeArticle.category}
          categories={helpCategories}
          onBack={() => setActiveArticle(null)}
          onOpenArticle={(a, cat) => setActiveArticle({ article: a, category: cat })}
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      {/* Hero */}
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-5xl font-extrabold text-gray-900 mb-4">Help Center</h1>
          <p className="text-xl text-gray-600 mb-8">Guides, tutorials, and answers for everything NexBoard.</p>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search help articles..."
              className="w-full pl-12 pr-4 py-4 rounded-2xl border border-gray-200 shadow-sm text-sm focus:outline-none focus:ring-2 focus:ring-purple-300 bg-white"
            />
          </div>
          <p className="text-xs text-gray-400 mt-3">
            Can't find what you need?{" "}
            <Link to="/Contact" className="text-purple-500 hover:underline font-semibold">Contact support →</Link>
          </p>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          {helpError && <p role="alert" className="mb-8 rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm font-semibold text-red-700">{helpError}</p>}

          {/* Search results */}
          {searchResults !== null ? (
            <div className="mb-16">
              <h2 className="text-2xl font-bold text-gray-900 mb-3 text-center">
                {searchResults.length} {searchResults.length === 1 ? "result" : "results"} for "{query}"
              </h2>
              <p className="text-gray-500 text-center text-sm mb-8">Click any article to read it.</p>
              {searchResults.length === 0 ? (
                <div className="text-center py-10 bg-white border border-gray-100 rounded-2xl">
                  <p className="text-gray-500 text-sm">No articles matched your search.</p>
                  <p className="text-gray-400 text-xs mt-1">Try a different term, or <Link to="/Contact" className="text-purple-500 hover:underline">contact support</Link>.</p>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto space-y-2.5">
                  {searchResults.map((a, i) => (
                    <button key={i} onClick={() => setActiveArticle({ article: a, category: a.category })}
                      className="w-full flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-4 text-left shadow-sm hover:shadow-md hover:border-purple-100 transition-all group">
                      <FileText className="w-4 h-4 text-purple-400 shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-gray-900 group-hover:text-purple-700 transition-colors">{a.title}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{a.category}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-purple-500 transition-colors shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
          <>
          {/* Categories */}
          <h2 className="text-2xl font-bold text-gray-900 mb-3 text-center">Browse by Topic</h2>
          <p className="text-gray-500 text-center text-sm mb-8">Click any category, then open an article to read the full guide.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-16">
            {helpCategories.map(({ icon, title, desc, articles }) => {
              const Icon = iconMap[icon] || FileText;
              return (
              <div key={title} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <button
                  onClick={() => setExpandedCat(expandedCat === title ? null : title)}
                  className="w-full flex items-start gap-4 p-5 text-left hover:bg-gray-50 transition-colors">
                  <div className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center"
                    style={{ background: "linear-gradient(135deg, #1e3a5f15, #7c3aed15)" }}>
                    <Icon className="w-5 h-5 text-purple-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-gray-900 text-sm">{title}</h3>
                    <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{desc}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-xs text-purple-500 font-semibold">{articles.length} articles</span>
                    {expandedCat === title ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                  </div>
                </button>
                {expandedCat === title && (
                  <div className="px-5 pb-4 border-t border-gray-50">
                    <ul className="space-y-0.5 pt-2">
                      {articles.map(a => (
                        <li key={a.title}>
                          <button onClick={() => setActiveArticle({ article: a, category: title })}
                            className="w-full flex items-start gap-2 py-2 px-2 -mx-2 rounded-lg text-left hover:bg-purple-50 transition-colors group">
                            <FileText className="w-3.5 h-3.5 text-gray-300 group-hover:text-purple-400 shrink-0 mt-0.5 transition-colors" />
                            <span className="text-xs text-gray-600 group-hover:text-purple-700 transition-colors flex-1">{a.title}</span>
                            <ArrowRight className="w-3 h-3 text-gray-300 opacity-0 group-hover:opacity-100 group-hover:text-purple-400 transition-all mt-0.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              );
            })}
          </div>
          </>
          )}

          {searchResults === null && <>
          {/* Quick start guide */}
          <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-100 rounded-3xl p-8 mb-16">
            <h2 className="text-xl font-bold text-gray-900 mb-2">⚡ Quick Start Guide</h2>
            <p className="text-gray-600 text-sm mb-5">New to NexBoard? Here's how to go from zero to collaborating in 5 minutes.</p>
            <ol className="space-y-3">
              {[
                { step: "1", title: "Create a workspace", desc: "From your Dashboard, click \"New Workspace\" and choose a template or start blank." },
                { step: "2", title: "Learn the canvas", desc: "Use the toolbar on the left to switch tools. Scroll to zoom. Hold Space and drag to pan. Double-click to add a sticky note." },
                { step: "3", title: "Invite your team", desc: "Click Share in the header and enter your teammates' email addresses. They'll get an invite link immediately." },
                { step: "4", title: "Try Valentara AI", desc: "Click the ✦ button in the header to open the AI panel. Ask it to summarize your canvas or generate ideas based on your sticky notes." },
                { step: "5", title: "Export or share", desc: "Use the export button to download as PNG or PDF, or share a view-only link with stakeholders outside your team." },
              ].map(({ step, title, desc }) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-purple-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{step}</span>
                  <div>
                    <span className="font-semibold text-gray-900 text-sm">{title} — </span>
                    <span className="text-gray-600 text-sm">{desc}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* FAQ */}
          <h2 className="text-2xl font-bold text-gray-900 mb-3 text-center">Frequently Asked Questions</h2>
          <p className="text-gray-500 text-sm text-center mb-8">Detailed answers to the questions we get asked most often.</p>
          <div className="max-w-3xl mx-auto space-y-3">
            {faqs.map((faq, i) => (
              <div key={i} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm">
                <button
                  onClick={() => setOpen(open === i ? null : i)}
                  className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 transition-colors">
                  <span className="font-semibold text-gray-900 text-sm pr-4">{faq.q}</span>
                  {open === i ? <ChevronUp className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />}
                </button>
                {open === i && (
                  <div className="px-6 pb-5 text-sm text-gray-600 leading-relaxed border-t border-gray-50 pt-4 whitespace-pre-line">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
          </>}

          {/* Contact CTA */}
          <div className="mt-14 text-center py-12 bg-gray-50 rounded-3xl border border-gray-100">
            <h3 className="font-bold text-gray-900 mb-2 text-lg">Still need help?</h3>
            <p className="text-gray-500 text-sm mb-2">Our support team reads every message and responds within 1–2 business days.</p>
            <p className="text-gray-400 text-xs mb-6">For urgent billing issues, we typically respond within a few hours.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/Contact"
                className="px-7 py-3 rounded-xl text-white text-sm font-semibold hover:shadow-lg hover:scale-[1.02] transition-all"
                style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Contact Support
              </Link>
              <a href="mailto:support@nexboard.ca"
                className="px-7 py-3 rounded-xl text-gray-700 text-sm font-semibold bg-white border border-gray-200 hover:border-gray-300 hover:shadow-sm transition-all">
                Email Directly
              </a>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
