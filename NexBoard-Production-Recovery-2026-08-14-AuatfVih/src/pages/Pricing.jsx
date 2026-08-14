import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { authClient, billingClient } from "@/api/backend";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";
import {
  Check, ArrowRight, Users, ChevronDown, ChevronUp,
  Brain, Globe, FileText, Cpu
} from "lucide-react";
import { PLAN_CATALOGUE } from "@nexboard/contracts";
import { getPublicCapabilities } from "@/api/backend/capabilityClient";



const storageLabel = (bytes) => {
  if (bytes == null) return "Contract defined";
  const gb = bytes / (1024 ** 3);
  return gb >= 1 ? `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB` : `${Math.round(bytes / (1024 ** 2))} MB`;
};
const planLabel = (value, noun) => value == null ? `Contract-defined ${noun}` : `${value.toLocaleString()} ${noun}`;

const plans = [
  {
    key: "free",
    tagline: "A complete visual workspace for personal projects, with no credit card required.",
    highlight: false,
    cta: "Get Started Free",
    ctaAction: "free",
    color: "from-slate-500 to-slate-700",
    features: [
      "Infinite canvas — unlimited pan, zoom, and objects",
      "Full drawing suite: pencil, pen, marker, highlighter, eraser",
      "Sticky notes, text boxes, shapes, and connectors",
      "Floating rich-text documents on canvas",
      "Embedded spreadsheets with full formula support",
      "Checklists, timelines, code blocks, graphs, and widgets",
      `Real-time cursors and live presence with up to ${PLAN_CATALOGUE.free.collaboratorLimit} additional collaborators`,
      "General image, video, audio, PDF, Office and code uploads",
      "Valentara AI discussion and board actions",
      "Export PNG, JPEG, WebP, and PDF at up to 1080p",
      `${PLAN_CATALOGUE.free.versionRetentionDays}-day version history with one-click restore`,
      "Community and built-in starter templates",
      "Voice notes pinned directly to the canvas",
    ],
  },
  {
    key: "business",
    tagline: "Seat-based capacity, governed integrations, and branded client delivery.",
    highlight: false,
    badge: "For Teams",
    cta: "Start Business",
    ctaAction: "stripe",
    color: "from-emerald-600 to-teal-700",
    features: [
      "Everything in Ultra",
      "Minimum 2 paid seats for owners, admins, and editors",
      "Viewers, commenters, and guests do not require paid seats",
      "50 GB pooled storage and 1,000 AI requests per paid seat",
      "Scoped, revocable API tokens",
      "Signed webhooks with delivery logs and replay",
      "Branded export watermark for governed client delivery",
      "Unlimited workspaces, projects, and collaborators",
    ],
  },
  {
    key: "pro",
    tagline: "More storage, AI file analysis, private templates and advanced sharing.",
    highlight: true,
    badge: "Most Popular",
    cta: "Upgrade to Pro",
    ctaAction: "stripe",
    color: "from-violet-600 to-purple-700",
    features: [
      "Everything in Free",
      "1440p export resolution (2560 × 1440)",
      "Valentara AI file analysis and image generation",
      "Valentara AI project memory and saved conversations",
      "Smart clustering — AI groups sticky notes by theme instantly",
      "Workspace roles: viewer, editor, and admin per collaborator",
      "Protected links and guest review",
      "Custom and private templates",
      "Longer file limits and expanded collaboration controls",
      `${PLAN_CATALOGUE.pro.versionRetentionDays}-day version history — ${PLAN_CATALOGUE.pro.collaboratorLimit} collaborators — ${storageLabel(PLAN_CATALOGUE.pro.storageBytes)} storage`,
      "Voice notes — unlimited recording time",
      ],
  },
  {
    key: "ultra",
    tagline: "Large-team capacity, client portals, workspace templates and 4K export.",
    highlight: false,
    badge: "Best Value",
    cta: "Upgrade to Ultra",
    ctaAction: "stripe",
    color: "from-blue-600 to-cyan-500",
    features: [
      "Everything in Pro",
      "4K export resolution (3840 × 2160) for print-quality output",
      "Meeting presentation controls for larger teams",
      "Public client portals and advanced guest review",
      "Workspace template library",
      "Portable, password-protected Board Packages",
      `Unlimited version history — ${PLAN_CATALOGUE.ultra.collaboratorLimit} collaborators — ${storageLabel(PLAN_CATALOGUE.ultra.storageBytes)} storage`,
      "Voice notes — unlimited recording time",
      ],
  },
  {
    key: "enterprise",
    tagline: "Contract-defined capacity, administration and integration controls.",
    highlight: false,
    cta: "Contact Sales",
    ctaAction: "contact",
    color: "from-amber-600 to-orange-600",
    features: [
      "Everything in Business",
      "Contract-defined storage, seats, projects and AI allowances",
      "Administrator console and audit events",
      "Scoped, revocable API tokens",
      "Signed webhooks with delivery logs and replay",
      "Advanced workspace and integration controls",
      "Private deployment and support arrangements by contract",
    ],
  },
].map((marketing) => {
  const plan = PLAN_CATALOGUE[marketing.key];
  return {
    ...marketing,
    name: plan.displayName,
    monthlyPrice: plan.monthlyPriceCad,
    annualMonthlyPrice: plan.annualMonthlyPriceCad,
    annualTotal: plan.annualMonthlyPriceCad == null ? null : plan.annualMonthlyPriceCad * 12,
    aiSub: `${plan.aiMonthlyRequestsPerSeat ? `${plan.aiMonthlyRequestsPerSeat} requests/seat/month` : plan.aiMonthlyRequests == null ? "Contract-defined" : `${plan.aiMonthlyRequests} requests/month`} · ${plan.aiContextLabel}`,
    collaborators: plan.collaboratorLimit == null ? (plan.id === "enterprise" ? "Contract defined" : "Unlimited") : `Up to ${plan.collaboratorLimit}`,
    workspaces: plan.workspaceLimit == null ? "Unlimited workspaces" : `${plan.workspaceLimit} workspace · ${planLabel(plan.projectLimit, "projects")}`,
    storage: plan.storageBytesPerSeat ? `${storageLabel(plan.storageBytesPerSeat)} per paid seat` : storageLabel(plan.storageBytes),
  };
}).sort((a, b) => ["free", "pro", "ultra", "business", "enterprise"].indexOf(a.key) - ["free", "pro", "ultra", "business", "enterprise"].indexOf(b.key));

const acrossPlans = (select) => Object.fromEntries(Object.entries(PLAN_CATALOGUE).map(([id, plan]) => [id, select(plan)]));
const fileSizeLabel = (bytes) => bytes == null ? "Contract defined" : storageLabel(bytes);
const verifiedComparison = [
  { category: "Canvas & files", icon: FileText, rows: [
    { label: "Infinite canvas and complete drawing toolkit", ...acrossPlans(() => true) },
    { label: "Documents, spreadsheets, presentations and code tools", ...acrossPlans(() => true) },
    { label: "General board file uploads", ...acrossPlans(() => true) },
    { label: "Maximum single file size", ...acrossPlans((plan) => fileSizeLabel(plan.maxFileBytes)) },
    { label: "Maximum export resolution", ...acrossPlans((plan) => plan.exportResolution === "4k" ? "4K" : plan.exportResolution) },
    { label: "Portable Board Packages", ...acrossPlans(() => true) },
  ] },
  { category: "Collaboration & sharing", icon: Users, rows: [
    { label: "Real-time presence and cursors", ...acrossPlans(() => true) },
    { label: "Maximum collaborators", ...acrossPlans((plan) => plan.collaboratorLimit == null ? "Contract defined" : String(plan.collaboratorLimit)) },
    { label: "Protected sharing and guest review", ...acrossPlans((plan) => plan.advancedSharing) },
    { label: "Public client portals", ...acrossPlans((plan) => plan.publicPortal) },
    { label: "Live meetings and presenter following", ...acrossPlans(() => true) },
  ] },
  { category: "Projects & storage", icon: Globe, rows: [
    { label: "Project limit", ...acrossPlans((plan) => plan.projectLimit == null ? "Unlimited" : String(plan.projectLimit)) },
    { label: "Storage", ...acrossPlans((plan) => storageLabel(plan.storageBytes)) },
    { label: "Version history", ...acrossPlans((plan) => plan.versionRetentionDays == null ? "Unlimited" : `${plan.versionRetentionDays} days`) },
    { label: "Template access", ...acrossPlans((plan) => ({ community: "Community", private: "Private", workspace: "Workspace", enterprise: "Enterprise" }[plan.templateAllowance])) },
  ] },
  { category: "Valentara AI", icon: Brain, rows: [
    { label: "Monthly requests", ...acrossPlans((plan) => plan.aiMonthlyRequests == null ? "Contract defined" : String(plan.aiMonthlyRequests)) },
    { label: "AI model", ...acrossPlans((plan) => plan.aiModelLabel) },
    { label: "Canvas screenshot context", ...acrossPlans(() => true) },
    { label: "AI file analysis", ...acrossPlans((plan) => plan.aiFileIngestion) },
    { label: "AI image generation", ...acrossPlans((plan) => plan.aiImageGeneration) },
  ] },
  { category: "Workflow & integrations", icon: Cpu, rows: [
    { label: "Live meeting controls", ...acrossPlans(() => true) },
    { label: "Google Drive file picker and export", ...acrossPlans(() => true) },
    { label: "Scoped API tokens and signed webhooks", ...acrossPlans((plan) => plan.apiPlatform) },
    { label: "Administrative controls", ...acrossPlans((plan) => plan.enterpriseControls) },
  ] },
];

const FAQ = [
  {
    q: "Can Free users upload files?",
    a: "Yes. Normal board uploads are available on every plan within that plan's file-size and storage limits. Only sending an uploaded file into Valentara AI for analysis requires Pro or higher; canvas screenshots remain available to everyone.",
  },
  {
    q: "How does export resolution actually work?",
    a: "Export resolution determines the pixel dimensions of the output image. When you export at 1440p, NexBoard scales the canvas output so the image height is 1440 pixels (width is proportional to your canvas aspect ratio). At 4K, the height is 2160 pixels. These are actual output pixel counts, not just a multiplier — so a 4K export genuinely produces a 3840×2160-ish image suitable for large-format printing or high-DPI displays.",
  },
  {
    q: "Is Valentara AI 2.1 really free?",
    a: `Yes. Every NexBoard user gets ${PLAN_CATALOGUE.free.aiMonthlyRequests} Valentara AI requests per month at no cost for discussion and canvas actions. Pro, Ultra, Business, and Enterprise increase the allowance and enable file analysis and image generation.`,
  },
  {
    q: "What's AI workspace memory?",
    a: "Valentara can retain saved conversation context and explicit memories so later discussions can use your terminology and preferences. You can review or remove saved memories from the AI panel.",
  },
  {
    q: "Can I switch plans?",
    a: "You can manage a paid subscription from your billing settings. Changes follow the dates and terms shown by the Stripe billing portal before you confirm them.",
  },
  {
    q: "How does annual billing work?",
    a: "Annual billing is one payment for 12 months. The annual option displays its monthly equivalent and the full annual total before checkout; renewal and cancellation terms are shown before payment.",
  },
];

function CellValue({ value }) {
  if (value === true) return <Check className="w-4 h-4 text-emerald-500 mx-auto" />;
  if (value === false || value === undefined || value === null)
    return <span className="text-gray-300 text-lg leading-none mx-auto block text-center">—</span>;
  return <span className="text-xs text-gray-700 font-medium text-center block">{value}</span>;
}

export default function Pricing() {
  const [billing, setBilling] = useState("annual");
  const [loading, setLoading] = useState(null);
  const [checkoutError, setCheckoutError] = useState("");
  const [openFaq, setOpenFaq] = useState(null);
  const [openCat, setOpenCat] = useState("Valentara AI");
  const [capabilities, setCapabilities] = useState(null);
  const [businessCheckout, setBusinessCheckout] = useState(null);
  const [businessSeats, setBusinessSeats] = useState(2);
  useEffect(() => { getPublicCapabilities().then(setCapabilities).catch(() => setCapabilities(null)); }, []);
  const stripeAvailable = capabilities?.providers?.stripe?.available !== false;

  const startCheckout = async (plan, seatCount = 1) => {
    if (plan.ctaAction === "free") { window.location.href = "/auth?mode=signup&from=%2FDashboard"; return; }
    if (plan.ctaAction === "contact") { window.location.href = "/contact"; return; }
    if (!stripeAvailable) { setCheckoutError("Paid checkout is temporarily unavailable because billing is not configured on this deployment."); return; }
    setLoading(plan.key);
    setCheckoutError("");
    try {
      const user = await authClient.getUser();
      if (!user) { window.location.href = `/auth?from=${encodeURIComponent(window.location.pathname)}`; return; }
      const result = await billingClient.checkout(user.default_workspace_id, plan.key, billing === "annual" ? "yearly" : "monthly", seatCount);
      if (result.url) { window.location.href = result.url; return; }
      setCheckoutError("Checkout is not available yet. Use Contact Sales and the NexBoard team will help you upgrade.");
    } catch (err) {
      setCheckoutError(err?.message || "Checkout could not be started. Please try again.");
    } finally {
      setLoading(null);
    }
  };

  const handleCheckout = (plan) => {
    if (plan.key === "business" && plan.ctaAction === "stripe") {
      setBusinessSeats(2);
      setBusinessCheckout(plan);
      return;
    }
    void startCheckout(plan);
  };

  const savings = (plan) => {
    if (!plan.monthlyPrice) return null;
    return (plan.monthlyPrice - plan.annualMonthlyPrice) * 12;
  };

  return (
    <div className="min-h-screen bg-white font-sans">
      <Navbar />
      <main data-page-content>

      {/* Hero */}
      <section className="pt-32 pb-16 text-center px-6">
        <div className="inline-flex items-center bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold px-4 py-2 rounded-full mb-6">
          All core tools are included on every plan
        </div>
        <h1 className="text-5xl md:text-6xl font-extrabold text-gray-900 tracking-tight mb-5 leading-tight">
          The tools are yours.<br />
          <span className="text-violet-700">
            Upgrade the intelligence.
          </span>
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed">
          Every plan gets Valentara AI, real-time collaboration, and an infinite canvas. Paid plans add <strong>AI file analysis, protected review links, larger limits, and advanced workspace controls</strong>.
        </p>
        <div className="inline-flex items-center bg-gray-100 rounded-2xl p-1 gap-1">
          <button onClick={() => setBilling("monthly")}
            className={`px-6 py-2.5 rounded-xl text-sm font-semibold transition-all ${billing === "monthly" ? "bg-white shadow text-gray-900" : "text-slate-700 hover:text-gray-900"}`}>
            Monthly
          </button>
          <button onClick={() => setBilling("annual")}
            className={`px-6 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${billing === "annual" ? "bg-white shadow text-gray-900" : "text-slate-700 hover:text-gray-900"}`}>
            Annually <span className="bg-green-100 text-green-700 text-xs font-bold px-2 py-0.5 rounded-full">Lower annual rate</span>
          </button>
        </div>
        {billing === "annual" && <p className="text-sm text-slate-600 mt-3">Prices per month, billed annually as one payment.</p>}
        {checkoutError && <div role="alert" className="mx-auto mt-5 max-w-2xl rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{checkoutError}</div>}
        {capabilities?.providers?.stripe?.available === false && !checkoutError && <div role="status" className="mx-auto mt-5 max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">Paid checkout is not configured on this deployment. Free accounts and the Contact Sales route remain available.</div>}
      </section>

      {/* Plan cards */}
      <section className="pb-16 px-6">
        <div className="max-w-[1480px] mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-5">
          {plans.map((plan) => {
            const price = billing === "annual" ? plan.annualMonthlyPrice : plan.monthlyPrice;
            const saved = savings(plan);
            return (
              <div key={plan.key}
                className={`relative rounded-2xl p-6 border flex flex-col transition-all duration-300 ${plan.highlight ? "border-transparent shadow-2xl text-white" : "bg-white border-gray-200 hover:border-gray-300 hover:shadow-lg"}`}
                style={plan.highlight ? { background: "linear-gradient(145deg, #1e3a5f 0%, #7c3aed 100%)" } : {}}>

                {plan.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-white text-purple-700 text-xs font-bold px-4 py-1.5 rounded-full shadow-md border border-purple-100 whitespace-nowrap">
                    {plan.badge}
                  </div>
                )}

                <div className="mb-4">
                  <p className={`text-xs font-bold uppercase tracking-widest mb-1 ${plan.highlight ? "text-purple-200" : "text-slate-600"}`}>{plan.name}</p>

                  <div className="flex items-baseline gap-1 mb-1">
                    {price === null ? (
                      <span className={`text-3xl font-black ${plan.highlight ? "text-white" : "text-gray-900"}`}>Custom</span>
                    ) : price === 0 ? (
                      <span className={`text-3xl font-black ${plan.highlight ? "text-white" : "text-gray-900"}`}>Free</span>
                    ) : (
                      <>
                        <span className={`text-3xl font-black ${plan.highlight ? "text-white" : "text-gray-900"}`}>${price}</span>
                        <span className={`text-sm ${plan.highlight ? "text-purple-200" : "text-slate-600"}`}>/mo</span>
                      </>
                    )}
                  </div>
                  {billing === "annual" && saved ? <p className={`text-xs font-semibold ${plan.highlight ? "text-emerald-200" : "text-emerald-700"}`}>Save ${saved}/yr</p> : null}
                  {billing === "annual" && plan.annualTotal > 0 && (
                    <p className={`text-xs mt-0.5 ${plan.highlight ? "text-purple-200" : "text-slate-600"}`}>Billed ${plan.annualTotal}/year</p>
                  )}
                  <p className={`text-xs mt-3 leading-relaxed ${plan.highlight ? "text-purple-100" : "text-slate-600"}`}>{plan.tagline}</p>

                  <div className={`mt-2 text-[10px] ${plan.highlight ? "text-purple-200" : "text-slate-600"}`}>
                    {plan.collaborators} collaborators · {plan.workspaces} · {plan.storage}
                  </div>
                </div>

                <button type="button" onClick={() => handleCheckout(plan)} disabled={loading === plan.key || (plan.ctaAction === "stripe" && !stripeAvailable)}
                  className={`w-full py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 mb-5 ${plan.highlight ? "bg-white text-purple-700 hover:bg-purple-50" : plan.key === "enterprise" ? "bg-gray-900 text-white hover:bg-gray-800" : "border-2 border-gray-200 text-gray-800 hover:border-violet-400 hover:text-violet-700"}`}>
                  {loading === plan.key
                    ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    : <>{plan.cta} <ArrowRight className="w-4 h-4" /></>}
                </button>

                <ul className="space-y-1.5 flex-1">
                  {plan.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs">
                      <Check className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${plan.highlight ? "text-purple-300" : "text-violet-500"}`} />
                      <span className={plan.highlight ? "text-purple-50" : "text-gray-600"}>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── Feature comparison table ─────────────────────────────────────────── */}
      <section className="py-16 px-6 bg-gray-50">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-extrabold text-gray-900 mb-3">Compare every feature</h2>
            <p className="text-slate-600 text-sm max-w-xl mx-auto">Every detail, side by side. Click a category to expand it.</p>
          </div>

          {/* Table header */}
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Plan feature comparison; scroll horizontally to view every plan">
              <table className="w-full min-w-[860px]">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left px-6 py-4 text-sm font-bold text-slate-600 w-[38%]">Feature</th>
                    {["free", "pro", "ultra", "business", "enterprise"].map((planId, i) => {
                      const entry = PLAN_CATALOGUE[planId];
                      const price = billing === "annual" ? entry.annualMonthlyPriceCad : entry.monthlyPriceCad;
                      return <th key={planId} className="px-4 py-4 text-center w-[15.5%]">
                        <p className={`text-sm font-bold ${i === 1 ? "text-purple-700" : "text-gray-800"}`}>{entry.displayName}</p>
                        <p className="text-xs text-slate-600 font-normal mt-0.5">{price == null ? "Custom" : price === 0 ? "Free" : `$${price}/mo`}</p>
                      </th>;
                    })}
                  </tr>
                </thead>
                <tbody>
                  {verifiedComparison.map((cat) => {
                    const CatIcon = cat.icon;
                    const isOpen = openCat === cat.category;
                    return (
                      <React.Fragment key={cat.category}>
                        {/* Category header row */}
                        <tr
                          className="bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors border-t border-gray-100"
                          onClick={() => setOpenCat(isOpen ? null : cat.category)}
                        >
                          <td colSpan={6} className="px-6 py-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <CatIcon className="w-4 h-4 text-purple-500" />
                                <span className="font-bold text-gray-800 text-sm">{cat.category}</span>
                                <span className="text-xs text-slate-600">{cat.rows.length} features</span>
                              </div>
                              {isOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                            </div>
                          </td>
                        </tr>
                        {/* Feature rows */}
                        {isOpen && cat.rows.map((row, ri) => (
                          <tr key={ri} className={`border-t border-gray-50 ${ri % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                            <td className="px-6 py-3 text-xs text-gray-700">{row.label}</td>
                            {["free", "pro", "ultra", "business", "enterprise"].map(plan => (
                              <td key={plan} className={`px-4 py-3 text-center ${plan === "pro" ? "bg-purple-50/30" : ""}`}>
                                <CellValue value={row[plan]} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Table footer CTA */}
            <div className="border-t border-gray-100 px-6 py-5 bg-gray-50 flex flex-col md:flex-row items-center justify-between gap-4">
              <p className="text-sm text-slate-600">All plans use authenticated access, encrypted connections, and private file delivery.</p>
              <Link to="/auth?mode=signup&from=%2FDashboard"
                className="px-6 py-2.5 rounded-xl text-white text-sm font-semibold whitespace-nowrap hover:opacity-90 transition-all"
                style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Start free — no credit card
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Why upgrade section */}
      <section className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-extrabold text-gray-900 text-center mb-10">The real reasons teams upgrade</h2>
          <div data-scroll-reveal className="grid md:grid-cols-3 gap-5">
            {[
              {
                title: "AI can work with source files",
                desc: "Pro, Ultra, Business, and Enterprise can attach an existing board file to Valentara for analysis while normal board uploads remain available on every plan.",
              },
              {
                title: "AI memory eliminates repetition",
                desc: "Without memory, you re-explain your project context to the AI every single session. With workspace memory (Pro+), the AI already knows your project, your terminology, and your previous decisions before you type a word.",
              },
              {
                title: "Larger source files stay workable",
                desc: "Paid plans raise file and storage limits while keeping originals, previews, and editor state attached to the same board object.",
              },
              {
                title: "Client review stays controlled",
                desc: "Protected links, guest permissions, access-code rotation, download controls, and review status keep external feedback separate from workspace membership.",
              },
              {
                title: "4K exports for real deliverables",
                desc: "Exporting a canvas at 1080p looks fine on screen. Print it, put it in a deck, display it on a large monitor, or hand it to a design team — and you'll immediately see the difference of 4K resolution exports.",
              },
              {
                title: "Integrations stay controlled",
                desc: "Scoped API tokens are revocable and rate-limited. Signed webhooks include delivery logs, secret rotation, replay, timeouts, and private-network protection.",
              },
            ].map(({ title, desc }) => (
              <div key={title} className="plain-info-card rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="font-bold text-gray-900 mb-2 text-sm leading-snug">{title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust row */}
      <section className="py-14 px-6 bg-gray-50">
        <div data-scroll-reveal className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { title: "Private by default", desc: "Project access, file access, API operations, and shared links are checked by the independent NexBoard backend." },
            { title: "Clear plan limits", desc: "Storage, collaborators, projects, history, uploads and AI follow the same published catalogue." },
            { title: "Instant access", desc: "No installation or long setup. NexBoard works in a modern browser on desktop and mobile." },
          ].map(({ title, desc }) => (
            <div key={title} className="plain-info-card rounded-2xl border border-slate-200 bg-white p-6 text-left">
              <h3 className="font-bold text-gray-900">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="pb-24 px-6 pt-16">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl font-extrabold text-gray-900 text-center mb-12">Frequently asked questions</h2>
          <div className="space-y-3">
            {FAQ.map(({ q, a }, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
                <button type="button" className="w-full text-left px-6 py-4 flex items-center justify-between gap-4"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                  <span className="font-semibold text-gray-900 text-sm">{q}</span>
                  {openFaq === i ? <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                </button>
                {openFaq === i && (
                  <div className="px-6 pb-5 border-t border-gray-50 pt-3">
                    <p className="text-sm text-slate-600 leading-relaxed">{a}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-3xl mx-auto text-center rounded-3xl p-12" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
          <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">Start building today.</h2>
          <p className="text-purple-100 mb-8 max-w-lg mx-auto">Bring your next project into one visual workspace with real-time collaboration and useful AI assistance.</p>
          <Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex items-center gap-2 bg-white text-purple-700 font-bold px-8 py-4 rounded-2xl hover:bg-purple-50 transition-all text-sm shadow-lg">
            Get started free <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
      </main>

      {businessCheckout && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) setBusinessCheckout(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="business-seats-title" className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 id="business-seats-title" className="text-xl font-black text-slate-900">Choose Business seats</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Owners, admins, and editors use paid seats. Viewers, commenters, and guests do not. Business starts at two seats.</p>
            <label className="mt-6 block text-xs font-bold uppercase tracking-wide text-slate-500">Seats</label>
            <div className="mt-2 grid grid-cols-[48px_1fr_48px] items-center gap-2">
              <button type="button" aria-label="Remove one seat" disabled={businessSeats <= 2 || loading === "business"} onClick={() => setBusinessSeats((value) => Math.max(2, value - 1))} className="h-12 rounded-xl border border-slate-200 text-xl font-bold disabled:opacity-40">−</button>
              <input aria-label="Business seat count" type="number" min="2" max="500" value={businessSeats} onChange={(event) => setBusinessSeats(Math.max(2, Math.min(500, Number(event.target.value) || 2)))} className="h-12 rounded-xl border border-slate-200 text-center text-lg font-black outline-none focus:ring-2 focus:ring-violet-200" />
              <button type="button" aria-label="Add one seat" disabled={businessSeats >= 500 || loading === "business"} onClick={() => setBusinessSeats((value) => Math.min(500, value + 1))} className="h-12 rounded-xl border border-slate-200 text-xl font-bold disabled:opacity-40">+</button>
            </div>
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-center text-sm font-bold text-slate-800">{businessSeats} seats × ${billing === "annual" ? Number(PLAN_CATALOGUE.business.annualMonthlyPriceCad) * 12 : Number(PLAN_CATALOGUE.business.monthlyPriceCad)} = ${businessSeats * (billing === "annual" ? Number(PLAN_CATALOGUE.business.annualMonthlyPriceCad) * 12 : Number(PLAN_CATALOGUE.business.monthlyPriceCad))} CAD/{billing === "annual" ? "year" : "month"}</p>
            <p className="mt-2 text-center text-xs text-slate-500">You can still adjust quantity in secure Stripe Checkout. Checkout cannot go below two.</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <button type="button" disabled={loading === "business"} onClick={() => setBusinessCheckout(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700">Cancel</button>
              <button type="button" disabled={loading === "business"} onClick={() => void startCheckout(businessCheckout, businessSeats)} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{loading === "business" ? "Opening…" : "Continue to secure checkout"}</button>
            </div>
          </section>
        </div>
      )}

      <Footer />
    </div>
  );
}
