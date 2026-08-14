import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Mail } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

export default function NewsletterSignup({ source = "newsletter", compact = false }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const submit = (event) => {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }
    trackEvent("newsletter_signup_started", { source });
    navigate(`/auth?mode=signup&newsletter=true&email=${encodeURIComponent(normalized)}&from=${encodeURIComponent("/Dashboard")}`);
  };

  return (
    <form onSubmit={submit} className={compact ? "w-full" : "mx-auto w-full max-w-lg"}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1" htmlFor={`newsletter-email-${source}`}>
          <span className="sr-only">Email address</span>
          <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id={`newsletter-email-${source}`}
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => { setEmail(event.target.value); setError(""); }}
            placeholder="you@company.com"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          />
        </label>
        <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-slate-900 to-violet-700 px-5 text-sm font-extrabold text-white shadow-lg shadow-violet-100 transition hover:-translate-y-0.5 hover:shadow-xl">
          Continue <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-left text-xs font-semibold text-red-600">{error}</p>}
      <p className="mt-2 text-xs text-slate-400">Creates your free NexBoard account and opts you into product updates. You can unsubscribe anytime.</p>
    </form>
  );
}
