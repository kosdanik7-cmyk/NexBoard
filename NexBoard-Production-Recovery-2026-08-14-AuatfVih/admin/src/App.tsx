import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Activity, AlertTriangle, BarChart3, Boxes, CreditCard, Database, HardDrive, LogOut, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import { supabase } from "./supabase";
import { api } from "./api";

type Overview = Record<string, Record<string, number | string>> & { generatedAt: string };
type UserRecord = { id: string; email: string; full_name: string; status: string; plan_id?: string; subscription_status?: string; stripe_customer_id?: string; last_seen_at?: string; storage_bytes: number; project_count: number; workspace_count: number; migration_status: string };
type Tab = "overview" | "users" | "subscriptions" | "storage" | "system" | "audit";

function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setBusy(true); setError(""); const { error: signInError } = await supabase.auth.signInWithPassword({ email, password }); if (signInError) setError(signInError.message); setBusy(false); };
  return <main className="login"><form onSubmit={submit} className="login-card"><div className="brand-mark"><ShieldCheck /></div><p className="eyebrow">Independent operations console</p><h1>NexBoard Control</h1><p>Administrator authentication and MFA are required.</p>{error && <div className="error">{error}</div>}<label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><button disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button><button className="google" type="button" onClick={() => supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback` } })}>Continue with Google</button></form></main>;
}

function MfaGate({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState(""); const [factorId, setFactorId] = useState(""); const [qr, setQr] = useState(""); const [error, setError] = useState("");
  useEffect(() => { (async () => { const factors = await supabase.auth.mfa.listFactors(); const verified = factors.data?.totp.find((factor) => factor.status === "verified"); if (verified) setFactorId(verified.id); else { const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "NexBoard Admin" }); if (enrolled.data) { setFactorId(enrolled.data.id); setQr(enrolled.data.totp.qr_code); } else setError(enrolled.error?.message || "MFA enrollment failed."); } })(); }, []);
  const verify = async () => { setError(""); const challenge = await supabase.auth.mfa.challenge({ factorId }); if (challenge.error || !challenge.data) { setError(challenge.error?.message || "Challenge failed."); return; } const result = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code }); if (result.error) setError(result.error.message); else onVerified(); };
  return <main className="login"><div className="login-card"><div className="brand-mark"><ShieldCheck /></div><p className="eyebrow">Second factor required</p><h1>Protect administration</h1><p>{qr ? "Scan this code with an authenticator app, then enter its six-digit code." : "Enter the code from your authenticator app."}</p>{qr && <img className="qr" src={qr} alt="Authenticator enrollment QR code" />}{error && <div className="error">{error}</div>}<label>Authentication code<input inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></label><button onClick={verify} disabled={code.length !== 6 || !factorId}>Verify</button></div></main>;
}

function AccessDenied({ message }: { message: string }) {
  return <main className="login"><div className="login-card"><div className="brand-mark"><AlertTriangle /></div><p className="eyebrow">Access restricted</p><h1>Admin role required</h1><p>{message}</p><button onClick={() => supabase.auth.signOut()}>Sign out</button></div></main>;
}

const fmtBytes = (value: number | string | undefined) => { const bytes = Number(value || 0); if (!bytes) return "0 B"; const unit = Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024))); return `${(bytes / 1024 ** unit).toFixed(unit ? 1 : 0)} ${["B", "KB", "MB", "GB", "TB"][unit]}`; };

function Dashboard({ session }: { session: Session }) {
  const [tab, setTab] = useState<Tab>("overview"); const [overview, setOverview] = useState<Overview | null>(null); const [users, setUsers] = useState<UserRecord[]>([]); const [search, setSearch] = useState(""); const [secondary, setSecondary] = useState<Record<string, unknown> | null>(null); const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  const load = async () => { setLoading(true); setError(""); try { if (tab === "overview") setOverview(await api<Overview>("/v1/admin/overview")); if (tab === "users") setUsers((await api<{ users: UserRecord[] }>(`/v1/admin/users?search=${encodeURIComponent(search)}`)).users); if (["subscriptions", "storage", "system", "audit"].includes(tab)) setSecondary(await api(`/v1/admin/${tab}`)); } catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Load failed"); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, [tab]);
  const cards = useMemo(() => overview ? [
    ["Live users", overview.live?.users, Activity], ["Registered users", overview.users?.total, Users], ["Active projects", overview.projects?.active, Boxes], ["Ops / minute", overview.operations?.per_minute, BarChart3], ["Storage", fmtBytes(overview.storage?.bytes), HardDrive], ["Job backlog", overview.jobs?.backlog, Database],
  ] as const : [], [overview]);
  const setStatus = async (user: UserRecord, status: "active" | "suspended") => { const reason = window.prompt(`Reason for ${status === "suspended" ? "suspending" : "reactivating"} ${user.email}:`); if (!reason) return; await api(`/v1/admin/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ status, reason }) }); await load(); };
  return <div className="shell"><aside><div className="side-brand"><ShieldCheck /> <span>NexBoard<br /><small>Control</small></span></div><nav>{([ ["overview",BarChart3],["users",Users],["subscriptions",CreditCard],["storage",HardDrive],["system",Database],["audit",Activity] ] as const).map(([id, Icon]) => <button className={tab === id ? "active" : ""} onClick={() => setTab(id)} key={id}><Icon />{id}</button>)}</nav><button className="signout" onClick={() => supabase.auth.signOut()}><LogOut />Sign out</button></aside><main className="content"><header><div><p className="eyebrow">NexBoard independent backend</p><h1>{tab[0].toUpperCase()+tab.slice(1)}</h1></div><div className="header-actions"><span>{session.user.email}</span><button onClick={load}><RefreshCw className={loading ? "spin" : ""} /></button></div></header>{error && <div className="error"><AlertTriangle />{error}</div>}{tab === "overview" && <><section className="metrics">{cards.map(([label,value,Icon]) => <article key={label}><Icon/><strong>{value ?? "—"}</strong><span>{label}</span></article>)}</section><section className="panel"><h2>Operational snapshot</h2><pre>{JSON.stringify(overview,null,2)}</pre></section></>}{tab === "users" && <section className="panel"><div className="panel-head"><h2>Users</h2><label className="search"><Search/><input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === "Enter" && load()} placeholder="Search users" /></label></div><div className="table">{users.map((user) => <div className="row" key={user.id}><div><strong>{user.full_name || "Unnamed"}</strong><span>{user.email}</span></div><span>{user.plan_id || "free"}</span><span>{fmtBytes(user.storage_bytes)}</span><span>{user.project_count} projects</span><span className={`pill ${user.status}`}>{user.status}</span>{user.stripe_customer_id && <a href={`https://dashboard.stripe.com/customers/${user.stripe_customer_id}`} target="_blank" rel="noreferrer">Stripe</a>}<button onClick={() => setStatus(user,user.status === "active" ? "suspended" : "active")}>{user.status === "active" ? "Suspend" : "Reactivate"}</button></div>)}</div></section>}{["subscriptions","storage","system","audit"].includes(tab) && <section className="panel"><pre>{JSON.stringify(secondary,null,2)}</pre></section>}</main></div>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null); const [ready, setReady] = useState(false); const [mfa, setMfa] = useState(false); const [accessError, setAccessError] = useState("");
  const inspect = async (next: Session | null) => {
    setSession(next); setAccessError("");
    if (!next) { setMfa(false); setReady(true); return; }
    try {
      const access = await api<{ mfaRequired: boolean; mfaSatisfied: boolean }>("/v1/admin-session");
      setMfa(access.mfaRequired && !access.mfaSatisfied);
    } catch (error) {
      setMfa(false); setAccessError(error instanceof Error ? error.message : "This account does not have an active NexBoard admin role.");
    }
    setReady(true);
  };
  useEffect(() => { supabase.auth.getSession().then(({data}) => inspect(data.session)); const { data } = supabase.auth.onAuthStateChange((_event,next) => void inspect(next)); return () => data.subscription.unsubscribe(); }, []);
  if (!ready) return <main className="loading"><RefreshCw className="spin" /></main>;
  if (!session) return <Login />;
  if (accessError) return <AccessDenied message={accessError} />;
  if (mfa) return <MfaGate onVerified={() => inspect(session)} />;
  return <Dashboard session={session} />;
}
