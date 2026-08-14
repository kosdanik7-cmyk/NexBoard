import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { authClient, backendConfig } from "@/api/backend";
import GoogleIdentityButton from "@/components/auth/GoogleIdentityButton";

const LOGO = "/nexboard-logo-192.png";

function errorMessage(error) {
  const message = error?.response?.data?.message || error?.response?.data?.detail || error?.response?.data?.error || error?.data?.message || error?.message;
  if (/unsupported provider|provider.+not enabled/i.test(String(message))) return "Google sign-in needs to be enabled by the NexBoard owner. Email sign-in is available now.";
  if (/401|invalid|credentials/i.test(String(message))) return "That email and password combination is not valid.";
  if (/verified|verification/i.test(String(message))) return "Please verify your email before signing in.";
  if (/already|exists/i.test(String(message))) return "An account with that email already exists. Try signing in instead.";
  if (/rate.?limit|too many/i.test(String(message))) return "Too many attempts. Wait a moment, then try again.";
  if (/cancel|closed|denied/i.test(String(message))) return "Google sign-in was cancelled. You can try again or use email.";
  if (/expired|otp_expired/i.test(String(message))) return "That link or code has expired. Request a new verification email.";
  return message || "Something went wrong. Please try again.";
}

function safeDestination(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/Dashboard";
  if (value.toLowerCase().startsWith("/auth")) return "/Dashboard";
  return value;
}

export default function Auth() {
  const [params] = useSearchParams();
  const destination = useMemo(() => safeDestination(params.get("from")), [params]);
  const invitationToken = params.get("invite");
  const finalDestination = useMemo(() => invitationToken ? `/Dashboard?invite=${encodeURIComponent(invitationToken)}` : destination, [destination, invitationToken]);
  const requestedMode = window.location.pathname.endsWith("/reset-password") ? "reset" : params.get("mode");
  const [mode, setMode] = useState(["signup", "reset"].includes(requestedMode) ? requestedMode : "signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(() => (params.get("email") || "").slice(0, 254));
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [resetReady, setResetReady] = useState(mode !== "reset");

  const backendReady = Boolean(backendConfig.supabaseUrl && backendConfig.supabasePublishableKey);
  const newsletterSignup = params.get("newsletter") === "true";

  const handleGoogleBusy = React.useCallback((value) => { setBusy(value); if (value) { setError(""); setNotice(""); } }, []);
  const handleGoogleError = React.useCallback((err) => { setBusy(false); setError(errorMessage(err)); }, []);

  useEffect(() => {
    if (!backendReady || mode === "reset") return;
    authClient.getUser().then((current) => current && window.location.replace(finalDestination)).catch(() => {});
  }, [finalDestination, backendReady, mode]);

  useEffect(() => {
    if (mode !== "reset" || !backendReady) return;
    const code = params.get("code");
    (code ? authClient.completeOAuthCallback(code) : authClient.getSession().then((session) => {
      if (!session) throw new Error("This password reset link is invalid or has expired.");
      return { session };
    })).then(() => setResetReady(true)).catch((nextError) => setError(errorMessage(nextError)));
  }, [backendReady, mode, params]);

  useEffect(() => {
    if (!resendIn) return undefined;
    const timer = setInterval(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  const submit = async (event) => {
    event.preventDefault();
    if (!backendReady) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signin") {
        await authClient.signInWithPassword(normalizedEmail, password);
        window.location.assign(finalDestination);
        return;
      }
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
        const result = await authClient.signUp(normalizedEmail, password, fullName.trim(), finalDestination);
        if (result?.session) { window.location.assign(finalDestination); return; }
        setMode("verify"); setNotice("We sent a verification email. Use its link or enter the code below.");
      } else if (mode === "verify") {
        await authClient.verifyOtp(normalizedEmail, otp.trim());
        window.location.assign(finalDestination);
      } else if (mode === "forgot") {
        await authClient.requestPasswordReset(normalizedEmail);
        setNotice("Password reset instructions are on their way. Check your inbox and spam folder.");
      } else if (mode === "reset") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
        await authClient.updatePassword(password);
        setNotice("Your password has been updated. Redirecting to your dashboard…");
        setTimeout(() => window.location.assign(finalDestination), 700);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next) => { setMode(next); setError(""); setNotice(""); setOtp(""); };
  const title = { signin: "Welcome back", signup: "Create your workspace", verify: "Verify your email", forgot: "Reset your password", reset: "Choose a new password" }[mode];
  const subtitle = { signin: "Sign in to continue to your boards.", signup: "Start building together in less than a minute.", verify: `Open the verification email sent to ${email || "your inbox"}. Use its secure link, or enter the six-digit code when one is included.`, forgot: "We’ll email you a secure reset link.", reset: "Use at least eight characters for your new password." }[mode];

  return (
    <main className="auth-page min-h-[100dvh] bg-slate-950 text-white lg:grid lg:grid-cols-[0.9fr_1.1fr]">
      <section className="relative hidden border-r border-white/10 p-12 lg:flex lg:flex-col lg:justify-between">
        <Link to="/" className="inline-flex items-center gap-3 font-bold"><img src={LOGO} className="h-9 w-9" alt="NexBoard" />NexBoard</Link>
        <div className="max-w-lg">
          <h1 className="text-5xl font-black leading-[1.05] tracking-tight">Your work, together on one canvas.</h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-slate-300">Plan, write, review files, present, and collaborate live in a workspace that stays in sync.</p>
        </div>
        <p className="text-xs text-slate-400">Independent authentication and secure cloud workspaces.</p>
      </section>

      <section className="relative flex min-h-[100dvh] items-center justify-center bg-white px-5 py-12 text-slate-900 sm:px-10">
        <Link to="/" className="absolute left-5 top-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900 lg:hidden"><ArrowLeft className="h-4 w-4" />Back</Link>
        <div className="w-full max-w-md auth-card-enter">
          <div className="mb-8 flex items-center gap-3 lg:hidden"><img src={LOGO} className="h-10 w-10" alt="" /><span className="text-xl font-black">NexBoard</span></div>
          <div className="mb-8">
            <h2 className="text-3xl font-black tracking-tight">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
          </div>

          {newsletterSignup && mode === "signup" && <div className="mb-5 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800">Create your free workspace to finish subscribing to NexBoard product updates.</div>}

          {!backendReady && <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Backend configuration is missing. Copy <code>.env.example</code> to <code>.env.local</code>, then restart the preview server.</div>}
          {error && <div role="alert" className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {notice && <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</div>}

          {(mode === "signin" || mode === "signup") && (
            <>
              <div className={busy ? "pointer-events-none opacity-60" : ""}><GoogleIdentityButton destination={finalDestination} onBusy={handleGoogleBusy} onError={handleGoogleError} /></div>
              <div className="my-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-600"><span className="h-px flex-1 bg-slate-300" />or use email<span className="h-px flex-1 bg-slate-300" /></div>
            </>
          )}

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && <label htmlFor="auth-name" className="block text-sm font-bold text-slate-700">Full name<input id="auth-name" type="text" required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 font-normal outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" placeholder="Your name" /></label>}
            {mode !== "reset" && <label htmlFor="auth-email" className="block text-sm font-bold text-slate-700">Email address
              <span className="relative mt-2 block"><Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="auth-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={mode === "verify"} className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 font-normal outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100 disabled:opacity-60" placeholder="you@company.com" /></span>
            </label>}
            {mode !== "forgot" && <div className="block text-sm font-bold text-slate-700"><label htmlFor="auth-password">Password</label>
              <span className="relative mt-2 block"><LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="auth-password" type={showPassword ? "text" : "password"} required minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} disabled={mode === "verify"} className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-12 font-normal outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100 disabled:opacity-60" placeholder="At least 8 characters" /><button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span>
            </div>}
            {mode === "verify" && <label htmlFor="auth-otp" className="block text-sm font-bold text-slate-700">Verification code<input id="auth-otp" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} className="mt-2 h-14 w-full rounded-xl border border-slate-200 bg-slate-50 text-center font-mono text-2xl tracking-[0.45em] outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" placeholder="000000" /></label>}
            <button type="submit" disabled={busy || !backendReady || (mode === "reset" && !resetReady)} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : mode === "verify" ? "Verify and continue" : mode === "reset" ? (resetReady ? "Update password" : "Verifying reset link") : "Send reset email"}</button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            {mode === "signin" && <><button type="button" onClick={() => switchMode("forgot")} className="font-semibold text-slate-500 hover:text-violet-700">Forgot password?</button><button type="button" onClick={() => switchMode("signup")} className="font-bold text-violet-700">Create an account</button></>}
            {mode === "signup" && <button type="button" onClick={() => switchMode("signin")} className="font-bold text-violet-700">Already have an account? Sign in</button>}
            {mode === "forgot" && <button type="button" onClick={() => switchMode("signin")} className="font-bold text-violet-700">Back to sign in</button>}
            {mode === "verify" && <button type="button" disabled={resendIn > 0} onClick={async () => { setError(""); try { await authClient.resendOtp(email.trim().toLowerCase()); setResendIn(60); setNotice("A new verification email has been sent. Check your inbox and spam folder."); } catch (err) { setError(errorMessage(err)); } }} className="font-bold text-violet-700 disabled:text-slate-400">{resendIn ? `Resend in ${resendIn}s` : "Resend verification email"}</button>}
          </div>
          <p className="mt-10 text-center text-xs leading-5 text-slate-600">By continuing, you agree to NexBoard’s <Link to="/terms" className="underline underline-offset-2 hover:text-slate-900">Terms</Link> and <Link to="/privacy" className="underline underline-offset-2 hover:text-slate-900">Privacy Policy</Link>.</p>
        </div>
      </section>
    </main>
  );
}
