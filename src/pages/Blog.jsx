import React, { useState } from "react";
import { Link } from "react-router-dom";
import PageShell from "@/components/home/PageShell";
import NewsletterSignup from "@/components/marketing/NewsletterSignup";
import { Calendar, Clock, ArrowRight } from "lucide-react";

export const blogPosts = [
  {
    slug: "valentara-ai-2",
    category: "Product Update",
    categoryColor: "bg-purple-100 text-purple-700",
    title: "Introducing Valentara AI 2.1: Smarter, Faster, Context-Aware",
    excerpt: "We've completely rebuilt how Valentara AI understands your canvas. It no longer just responds to prompts — it reads the full context of what's on the board and contributes meaningfully. Here's everything that's new.",
    body: `Valentara AI 2.1 is the biggest AI update we've shipped since launch. The core change: the AI now has full canvas context. That means when you ask it to "summarize the plan," it's reading your actual sticky notes, documents, and diagrams — not just the text you typed in the chat panel.

**What's new in 2.1:**

**Persistent side panel.** Valentara AI now lives in a dedicated side panel rather than a floating chat overlay. You can pin it open while you work, resize it, and it stays visible as you navigate the canvas.

**Canvas-aware responses.** Ask "what are the open action items?" and the AI will scan your checklist objects, sticky notes, and documents to give you a real answer — not a generic one.

**Context memory within sessions.** If you ask the AI to write a summary, then ask it to shorten it, it remembers the original request. No need to re-explain your context on every message.

**Improved writing quality.** We upgraded the underlying model for writing-heavy tasks. Documents, summaries, and structured content are noticeably sharper.

**AI Context Toolbar.** Select any object on the canvas and get a floating AI toolbar with actions like "Expand this," "Rewrite this," "Turn this into a checklist," and "Summarize."

This release took three months of rebuilding. The old approach of treating the AI as a separate chat tool disconnected from the canvas was limiting. The new architecture treats the canvas as the AI's primary context window.

We're shipping more AI features throughout 2026. The roadmap includes AI-generated templates, smart object grouping, and clearer meeting summaries.`,
    date: "March 5, 2026",
    readTime: "5 min read",
    featured: true,
    gradientFrom: "#1e3a5f",
    gradientTo: "#7c3aed",
  },
  {
    slug: "5-templates",
    category: "Tips & Tricks",
    categoryColor: "bg-blue-100 text-blue-700",
    title: "5 NexBoard Templates Your Team Should Be Using Right Now",
    excerpt: "From product roadmaps to sprint retrospectives, these five templates will cut your meeting prep time in half. Here's how to use each one effectively.",
    body: `NexBoard ships with 12 built-in templates, but most teams only ever use one or two. Here are the five that consistently get the most use — and exactly how to get the most out of each.

**1. Sprint Retrospective**
The retro template uses three columns: What went well, What to improve, and Action items. Each column has sticky note stacks for the team to add cards anonymously before the meeting, then you group and vote on the most important items together. Works best with 5–8 people in a 45-minute session.

**2. Product Roadmap**
Three swimlanes (Now, Next, Later) with feature cards that include title, owner, and status. The key tip: keep feature cards intentionally brief — one line max. Use linked floating documents for the full spec.

**3. User Journey Map**
Six stages from Awareness to Retention, with rows for Actions, Emotions, Pain Points, and Opportunities. Fill in one stage at a time with your team using sticky notes. The overlapping emotions row is where the most useful insights show up.

**4. Meeting Notes**
This one is underrated. The meeting notes template includes sections for Agenda, Decisions Made, Action Items (with owner and due date), and Parking Lot. Running meetings directly in NexBoard instead of a doc means everyone can add notes simultaneously and you can paste in diagrams or screenshots inline.

**5. Competitor Analysis**
A grid with your competitors as columns and evaluation criteria as rows. Add a scoring row at the bottom. The template comes pre-loaded with criteria like Pricing, Feature Depth, Onboarding Experience, and Support Quality — but you should customize these for your market.

All five are available under Templates in the canvas toolbar. You can also access them from the Templates page.`,
    date: "February 20, 2026",
    readTime: "4 min read",
    featured: false,
  },
  {
    slug: "real-time-collab",
    category: "Engineering",
    categoryColor: "bg-green-100 text-green-700",
    title: "How We Built Real-Time Collaboration That Scales",
    excerpt: "The technical decisions behind NexBoard's live cursors, instant sync, and presence system — and what we had to completely rebuild to keep it smooth as teams grew.",
    body: `When we launched NexBoard, real-time collaboration worked fine for small teams. Two or three people on a canvas at once, everything smooth. Then we started seeing busier sessions with a dozen or more people, and the cracks appeared fast.

The original architecture was naive: every change broadcast to every connected client via a simple pub-sub system. At small scale that's fine. At 20+ people on a single canvas with active drawing, that's thousands of events per second hitting every client simultaneously.

**What broke first: presence updates.**
Cursor position updates were the biggest offender. At 60fps mouse movement from 20 users, you're looking at 1,200 updates per second just for cursor data. The fix was aggressive throttling (cursor updates sent max every 80ms), local prediction (your cursor moves immediately, others update on receipt), and delta compression (only send cursor diffs if movement exceeds 4px).

**Canvas object sync.**
We moved from a "broadcast everything" model to a CRDT-inspired approach where each object has a version vector. When two users edit the same object simultaneously, the system resolves conflicts deterministically rather than last-write-wins. This eliminated the "flickering object" bug that drove users crazy during busy sessions.

**Presence pruning.**
Stale presence records were haunting sessions — users who closed their tab would leave ghost cursors floating on the canvas for everyone else. We now run a cleanup sweep every 30 seconds that removes presence records older than 45 seconds and have clients send a heartbeat every 20 seconds while active.

**The debounce problem.**
Auto-saving was hammering our database. Every keystroke in a text box triggered a save. We implemented a 200ms debounce with an instant-flush on blur — changes save immediately when you click away, but rapid typing only triggers one save per 200ms. This reduced write volume by ~85%.

Real-time collaboration is one of the hardest engineering problems in consumer software. We're still improving it. If you're seeing any sync issues in your canvases, please report them to support@nexboard.ca.`,
    date: "February 10, 2026",
    readTime: "8 min read",
    featured: false,
  },
  {
    slug: "async-first",
    category: "Remote Work",
    categoryColor: "bg-orange-100 text-orange-700",
    title: "The Async-First Playbook: How Remote Teams Actually Get Things Done",
    excerpt: "Async isn't just a schedule — it's a mindset. The real framework, rituals, and tools that make distributed work actually work.",
    body: `Most remote work advice focuses on tools. Use this app for standup, that app for docs, another one for meetings. But the teams that actually thrive async have something different: they've changed how they think about communication, not just where it happens.

**The core principle: default to writing.**
Every decision, every discussion, every status update should default to being written down. Not because writing is better than talking, but because writing is asynchronous by default, searchable, and doesn't require everyone to be available at the same moment. Meetings exist to resolve things that are genuinely difficult to resolve in writing — not as the primary communication channel.

**Rituals that work:**

*Weekly written updates.* Every team member writes a brief async update each Friday: what they shipped, what's blocked, what they're focused on next week. Takes 10 minutes to write, takes 2 minutes to read. Eliminates the need for a weekly all-hands.

*Decision documents.* Any non-trivial decision gets a one-page document: context, options considered, recommendation, and outcome. Link the doc in your canvas. This creates a permanent record of why decisions were made — invaluable six months later when someone asks "why did we do it this way?"

*Explicit async hours.* Not "work whenever you want" — that's chaos. Instead, each person declares their core async hours: the window when they're reliably responsive to messages. Outside that window, they can work, but response time expectations are next day.

**The meeting that shouldn't exist:**
The most common meeting remote teams waste time on is the status update meeting. Everyone goes around the table and says what they've been doing. This meeting exists because people aren't writing things down. Replace it with a shared weekly update doc and get that hour back.

**NexBoard for async work:**
We use NexBoard for almost everything async: roadmap planning, design reviews, architecture diagrams, meeting notes, retros. The canvas is always there, always current, and new team members can read the full history of how thinking evolved. It's the closest thing to institutional memory we've found.

The bottom line: async isn't about avoiding communication. It's about making communication more intentional. When you get it right, everyone does their best thinking — not just the people who speak fastest in meetings.`,
    date: "January 28, 2026",
    readTime: "6 min read",
    featured: false,
  },
  {
    slug: "version-history",
    category: "Product Update",
    categoryColor: "bg-purple-100 text-purple-700",
    title: "Version History is Now Live: Never Lose Your Work Again",
    excerpt: "Every NexBoard canvas now automatically saves snapshots of your work. Browse, preview, and restore any previous version with one click.",
    body: `Version history has been one of our most requested features since launch. Starting today, it's available for every NexBoard workspace on all plans.

**How it works:**
NexBoard automatically saves a snapshot of your canvas at regular intervals and whenever you make significant changes. You can access the full history by clicking the clock icon in the canvas header. Each snapshot shows the date, time, and the user who triggered the save.

**Browsing snapshots:**
Click any snapshot to preview it. The canvas enters a read-only "time machine" view where you can pan and zoom around the historical state. When you've found the version you want, click "Restore this version" to make it the current state.

**Collaboration and history:**
Version history tracks all collaborators. If you're working with a team, you can see exactly which user made which changes at which time. This makes it easy to understand how a canvas evolved and who contributed what.

**What gets saved:**
Everything. All objects, their positions, text content, drawing paths, document content, spreadsheet data, and AI chat history. Snapshots are compressed and stored efficiently — even canvases with hundreds of objects don't take much storage.

Version history is available on Free, Pro, and Ultra plans. Free plan users get 30 days of history; Pro users get 90 days; Ultra users get unlimited history.`,
    date: "January 12, 2026",
    readTime: "3 min read",
    featured: false,
  },
];

export default function Blog() {
  const [expandedSlug, setExpandedSlug] = useState(null);
  const featured = blogPosts.find(p => p.featured);
  const rest = blogPosts.filter(p => !p.featured);

  const renderBody = (body) =>
    body.split("\n\n").map((para, i) => {
      if (para.startsWith("**") && para.endsWith("**") && !para.slice(2).includes("**")) {
        return <h3 key={i} className="font-bold text-gray-900 mt-5 mb-2 text-sm">{para.replace(/\*\*/g, "")}</h3>;
      }
      const parts = para.split(/(\*\*.*?\*\*)/g).map((part, j) =>
        part.startsWith("**") ? <strong key={j}>{part.replace(/\*\*/g, "")}</strong> : part
      );
      return <p key={i} className="text-sm text-gray-600 leading-relaxed mb-3">{parts}</p>;
    });

  return (
    <PageShell>
      <section className="py-24 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-5xl font-extrabold text-gray-900 mb-4">NexBoard Blog</h1>
          <p className="text-xl text-gray-600">Product updates, engineering deep-dives, and ideas for working better together.</p>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-4xl mx-auto">
          {/* Featured */}
          {featured && (
            <div className="mb-12 rounded-3xl overflow-hidden border border-gray-100 shadow-sm bg-white">
              <div className="md:flex">
                <div className="md:w-2/5 min-h-56 flex flex-col items-center justify-center text-white px-10"
                  style={{ background: `linear-gradient(135deg, ${featured.gradientFrom}, ${featured.gradientTo})` }}>
                  <span className="text-5xl mb-3">✦</span>
                  <span className="text-xs font-semibold text-purple-200 uppercase tracking-widest">Featured</span>
                </div>
                <div className="md:w-3/5 p-8 flex flex-col justify-center">
                  <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold mb-3 w-fit ${featured.categoryColor}`}>{featured.category}</span>
                  <h2 className="text-2xl font-bold text-gray-900 mb-3 leading-snug">{featured.title}</h2>
                  <p className="text-gray-500 leading-relaxed mb-4 text-sm">{featured.excerpt}</p>
                  {expandedSlug === featured.slug && (
                    <div className="mb-4 border-t border-gray-100 pt-4">{renderBody(featured.body)}</div>
                  )}
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-4 text-xs text-gray-400">
                      <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{featured.date}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{featured.readTime}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={() => setExpandedSlug(expandedSlug === featured.slug ? null : featured.slug)} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                        {expandedSlug === featured.slug ? "Show less" : "Quick read"}
                      </button>
                      <Link to={`/blog/${featured.slug}`} className="flex items-center gap-1.5 text-xs font-semibold text-purple-600 hover:underline">
                        Open article <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Rest */}
          <div className="space-y-5">
            {rest.map(post => (
              <div key={post.slug} className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow p-7">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${post.categoryColor}`}>{post.category}</span>
                  <div className="flex items-center gap-3 text-xs text-gray-400">
                    <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{post.date}</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{post.readTime}</span>
                  </div>
                </div>
                <h3 className="font-bold text-gray-900 mb-2 leading-snug text-lg">{post.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed mb-4">{post.excerpt}</p>
                {expandedSlug === post.slug && (
                  <div className="border-t border-gray-100 pt-4 mb-4">{renderBody(post.body)}</div>
                )}
                <div className="flex items-center gap-4">
                  <button onClick={() => setExpandedSlug(expandedSlug === post.slug ? null : post.slug)} className="text-sm font-semibold text-slate-500 hover:text-slate-800">
                    {expandedSlug === post.slug ? "Show less" : "Quick read"}
                  </button>
                  <Link to={`/blog/${post.slug}`} className="flex items-center gap-1.5 text-sm font-semibold text-purple-600 hover:underline">
                    Open article <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Subscribe */}
          <div className="mt-12 text-center py-10 bg-gray-50 rounded-2xl border border-gray-100">
            <p className="font-semibold text-gray-800 mb-1">Get new posts in your inbox</p>
            <p className="text-gray-400 text-xs mb-4">Product updates, engineering posts, and remote work ideas. No spam.</p>
            <NewsletterSignup source="blog" />
          </div>
        </div>
      </section>
    </PageShell>
  );
}
