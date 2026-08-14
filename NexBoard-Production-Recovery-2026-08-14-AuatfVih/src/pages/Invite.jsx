import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Loader2, Mail } from "lucide-react";
import { authClient } from "@/api/backend/authClient";
import { invitationClient } from "@/api/backend/invitationClient";

export default function Invite() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [invitation, setInvitation] = useState(null);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const preview = await invitationClient.preview(token);
        if (!active) return;
        setInvitation(preview.invitation);
        const user = await authClient.getUser().catch(() => null);
        if (!active) return;
        if (!user) { setState("signin"); return; }
        setState("accepting");
        const accepted = await invitationClient.acceptToken(token);
        if (!active) return;
        setState("accepted");
        window.setTimeout(() => navigate(`/Canvas?id=${encodeURIComponent(accepted.projectId)}`, { replace: true }), 500);
      } catch (failure) {
        if (!active) return;
        setState("error");
        setError(`${failure?.message || "This invitation is unavailable for the signed-in account."}${failure?.requestId ? ` Request ${failure.requestId}.` : ""}`);
      }
    })();
    return () => { active = false; };
  }, [navigate, token]);

  const returnPath = `/invite/${encodeURIComponent(token)}`;
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-slate-950 p-5 text-white">
      <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-white/[0.06] p-7 text-center shadow-2xl backdrop-blur-xl sm:p-9">
        <img src="/nexboard-logo-192.png" alt="NexBoard" className="mx-auto h-12 w-12 rounded-xl" />
        {state === "error" ? <AlertTriangle className="mx-auto mt-6 h-8 w-8 text-amber-300" /> : state === "accepted" ? <CheckCircle2 className="mx-auto mt-6 h-8 w-8 text-emerald-300" /> : <Mail className="mx-auto mt-6 h-8 w-8 text-violet-300" />}
        <h1 className="mt-4 text-2xl font-black">{invitation?.projectName || "NexBoard invitation"}</h1>
        {invitation && <p className="mt-2 text-sm leading-6 text-slate-300">{invitation.inviterName || "A teammate"} invited {invitation.invitedEmail} as {invitation.role}.</p>}
        {(state === "loading" || state === "accepting") && <p className="mt-6 inline-flex items-center gap-2 text-sm text-slate-300"><Loader2 className="h-4 w-4 animate-spin" />{state === "accepting" ? "Confirming access…" : "Checking this invitation…"}</p>}
        {state === "accepted" && <p className="mt-5 text-sm text-emerald-200">Access confirmed. Opening the project…</p>}
        {state === "signin" && <div className="mt-7 grid gap-3"><Link to={`/auth?from=${encodeURIComponent(returnPath)}`} className="rounded-xl bg-white px-4 py-3 text-sm font-black text-slate-950">Sign in to accept</Link><Link to={`/auth?mode=signup&from=${encodeURIComponent(returnPath)}`} className="rounded-xl border border-white/15 px-4 py-3 text-sm font-bold">Create an account</Link><p className="text-xs leading-5 text-slate-400">Use the same email address this invitation was sent to.</p></div>}
        {state === "error" && <div className="mt-6"><p role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{error}</p><Link to={`/auth?from=${encodeURIComponent(returnPath)}`} className="mt-4 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-950">Switch account</Link></div>}
      </section>
    </main>
  );
}
