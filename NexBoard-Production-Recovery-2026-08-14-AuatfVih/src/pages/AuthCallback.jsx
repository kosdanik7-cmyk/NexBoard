import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Loader2 } from "lucide-react";
import { authClient } from "@/api/backend/authClient";

export default function AuthCallback({ confirmation = false }) {
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const providerError = params.get("error_description") || params.get("error");
    if (providerError) {
      setError(/denied|cancel/i.test(providerError) ? "Google sign-in was cancelled. Try again or sign in with email." : "The authentication link is invalid or expired. Return to sign in and try again.");
      return () => { active = false; };
    }
    authClient.completeOAuthCallback(params.get("code"))
      .then(({ destination }) => {
        if (active) window.location.replace(destination || "/Dashboard");
      })
      .catch((nextError) => active && setError(nextError?.message || "The sign-in callback could not be completed."));
    return () => { active = false; };
  }, [confirmation]);

  return (
    <main className="grid min-h-[100dvh] place-items-center bg-slate-950 p-6 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 text-center shadow-2xl backdrop-blur-xl">
        {error ? <AlertTriangle className="mx-auto h-8 w-8 text-amber-300" /> : <Loader2 className="mx-auto h-8 w-8 animate-spin text-violet-300" />}
        <h1 className="mt-5 text-xl font-extrabold">{error ? "Sign-in could not finish" : "Finishing your NexBoard sign-in"}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">{error || "Creating your secure cloud session and returning you to the Vercel-hosted app…"}</p>
        {error && <Link to="/auth" className="mt-6 inline-flex rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900">Back to sign in</Link>}
      </div>
    </main>
  );
}
