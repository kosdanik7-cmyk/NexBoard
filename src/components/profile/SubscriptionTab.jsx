import React, { useState, useEffect } from "react";
import { billingClient } from "@/api/backend";
import { ExternalLink, ArrowRight, Sparkles, AlertTriangle, Brain, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { PLAN_META, PLAN_LIMITS, PLAN_RANK, AI_MODEL, AI_VERSION } from "./planConfig";
import { useUsageStats } from "./useUsageStats";
import PlanCard from "./PlanCard";

export default function SubscriptionTab({ user, onUpdate }) {
  const [subInfo, setSubInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [portalLoading, setPortalLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [seats, setSeats] = useState(null);
  const [seatDraft, setSeatDraft] = useState(2);
  const [seatLoading, setSeatLoading] = useState(false);
  const navigate = useNavigate();

  // Plan derived live from the synced subscription info (falls back to the user record).
  const plan = subInfo?.plan || user.subscription_plan || "free";
  const status = subInfo?.status || user.subscription_status || "inactive";
  const { stats } = useUsageStats(user, plan);

  useEffect(() => {
    const request = billingClient.subscription(user.default_workspace_id)
      .then((data) => ({ data: { ...data, plan: data.plan_id, current_period_end: data.period_end ? Math.floor(Date.parse(data.period_end) / 1000) : null } }));
    request.then(res => {
        setSubInfo(res.data);
        setLoading(false);
        // Keep the parent user object in sync so badges everywhere update immediately.
        if (res.data?.plan && res.data.plan !== user.subscription_plan) {
          onUpdate?.(u => ({ ...u, subscription_plan: res.data.plan, subscription_status: res.data.status }));
        }
      })
      .catch(err => { setError(err?.message); setLoading(false); });
     
  }, []);

  useEffect(() => {
    if (plan !== "business" || !user.default_workspace_id) { setSeats(null); return; }
    billingClient.businessSeats(user.default_workspace_id).then((data) => {
      setSeats(data);
      setSeatDraft(data.purchased);
    }).catch((err) => setError(err?.message || "Business seats could not be loaded."));
  }, [plan, user.default_workspace_id]);

  const openPortal = async () => {
    setPortalLoading(true);
    try {
      const data = await billingClient.portal(user.default_workspace_id);
      if (data?.url) window.open(data.url, "_blank", "noopener,noreferrer");
      else setError("Could not open billing portal. Please try again.");
    } catch (e) {
      setError(e?.message || "Error opening portal");
    }
    setPortalLoading(false);
  };

  const handleCancelSubscription = async () => {
    setCancelLoading(true);
    setError(null);
    try {
      const data = await billingClient.cancel(user.default_workspace_id);
      if (data?.success || data?.cancelAtPeriodEnd) {
        setSuccessMsg("Your subscription has been cancelled. You'll keep access until the end of your billing period.");
        setShowCancelConfirm(false);
        setSubInfo(prev => ({ ...prev, status: "canceled" }));
      } else {
        setError(data?.error || "Failed to cancel subscription.");
      }
    } catch (e) {
      setError(e?.message || "Error cancelling subscription");
    }
    setCancelLoading(false);
  };

  const updateSeats = async () => {
    setSeatLoading(true); setError(null); setSuccessMsg(null);
    try {
      await billingClient.updateBusinessSeats(user.default_workspace_id, seatDraft);
      const next = await billingClient.businessSeats(user.default_workspace_id);
      setSeats(next); setSeatDraft(next.purchased);
      setSuccessMsg(`Business seats updated to ${next.purchased}.`);
    } catch (err) {
      setError(err?.message || "Business seats could not be updated.");
    } finally { setSeatLoading(false); }
  };

  // Downgrading to free = cancel current subscription. Downgrading ultra→pro = manage in portal.
  const handleDowngrade = async (targetPlan) => {
    setError(null);
    if (targetPlan === "free") {
      await handleCancelSubscription();
    } else {
      await openPortal();
    }
  };

  const periodEnd = subInfo?.current_period_end;
  const meta = PLAN_META[plan] || PLAN_META.free;
  const limits = PLAN_LIMITS[plan] || PLAN_LIMITS.free;

  const statusBadge = {
    active:   { label: "Active", cls: "bg-green-100 text-green-700" },
    trialing: { label: "Trial", cls: "bg-blue-100 text-blue-700" },
    past_due: { label: "Past Due", cls: "bg-red-100 text-red-700" },
    canceled: { label: "Canceled", cls: "bg-gray-100 text-gray-500" },
    inactive: { label: "Free Plan", cls: "bg-gray-100 text-gray-500" },
  }[status] || { label: status, cls: "bg-gray-100 text-gray-500" };

  // Which plans to offer, ordered, based on the current plan rank.
  const rank = PLAN_RANK[plan];
  const upgrades = ["pro", "ultra", "business", "enterprise"].filter(p => PLAN_RANK[p] > rank);
  const downgrades = ["free", "pro", "ultra", "business"].filter(p => PLAN_RANK[p] < rank);

  return (
    <div className="space-y-6">
      {/* Current Plan + live AI usage */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Current Plan</h3>
        {loading ? (
          <div className="h-12 bg-gray-100 animate-pulse rounded-xl" />
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <span className={`text-3xl font-black bg-gradient-to-r ${meta.gradient} bg-clip-text text-transparent`}>
                    {meta.label}
                  </span>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusBadge.cls}`}>
                    {statusBadge.label}
                  </span>
                </div>
                <p className="text-sm text-gray-400 flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5" /> {AI_MODEL[plan]} · {AI_VERSION}
                </p>
                {periodEnd && (
                  <p className="text-sm text-gray-400 mt-0.5">
                    {status === "trialing" ? "Trial ends" : status === "active" ? "Renews" : "Ended"} {new Date(periodEnd * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                  </p>
                )}
              </div>
              <div className="flex gap-2 flex-wrap">
                {plan !== "free" && (
                  <button onClick={openPortal} disabled={portalLoading}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-all">
                    {portalLoading
                      ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      : <ExternalLink className="w-4 h-4" />}
                    Manage Billing
                  </button>
                )}
                {plan !== "free" && status !== "canceled" && (
                  <button onClick={() => setShowCancelConfirm(true)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-red-200 text-sm font-semibold text-red-600 hover:bg-red-50 transition-all">
                    Cancel
                  </button>
                )}
                {plan === "free" && (
                  <button onClick={() => navigate(createPageUrl("Pricing"))}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                    style={{ background: "linear-gradient(135deg,#7c3aed,#1e3a5f)" }}>
                    <Sparkles className="w-4 h-4" /> Upgrade <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Live AI usage bar for the current plan */}
            {stats && (
              <div className="mt-5 pt-5 border-t border-gray-100">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm text-gray-500 flex items-center gap-1.5"><Brain className="w-3.5 h-3.5 text-gray-400" /> AI requests this month</span>
                  <span className="text-sm font-bold text-gray-900">{stats.aiUsed.toLocaleString()} <span className="text-gray-400 font-medium">/ {stats.aiLimit.toLocaleString()}</span></span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${(stats.aiUsed / stats.aiLimit) >= 0.9 ? "bg-red-400" : (stats.aiUsed / stats.aiLimit) >= 0.7 ? "bg-amber-400" : "bg-gradient-to-r from-violet-500 to-blue-500"}`}
                    style={{ width: `${Math.min(100, (stats.aiUsed / stats.aiLimit) * 100)}%` }} />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {error && <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-600">{error}</div>}
      {successMsg && <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-700">{successMsg}</div>}

      {plan === "business" && seats && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div><div className="flex items-center gap-2"><Users className="h-4 w-4 text-emerald-600" /><h3 className="font-bold text-gray-900">Business editing seats</h3></div><p className="mt-1 text-xs text-gray-500">Editors and admins consume a paid seat. Commenters and viewers do not.</p></div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-xl bg-gray-50 px-3 py-2"><b className="block text-lg text-gray-900">{seats.purchased}</b>Purchased</div><div className="rounded-xl bg-gray-50 px-3 py-2"><b className="block text-lg text-gray-900">{seats.assigned}</b>Assigned</div><div className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-700"><b className="block text-lg">{seats.available}</b>Available</div></div>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-2"><label className="text-xs font-bold text-gray-600">Purchased seats<input type="number" min={Math.max(2, seats.assigned)} max="100000" value={seatDraft} onChange={(event) => setSeatDraft(Math.max(2, Number(event.target.value) || 2))} className="mt-1 block w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm" /></label><button onClick={updateSeats} disabled={seatLoading || seatDraft === seats.purchased || seatDraft < seats.assigned} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{seatLoading ? "Updating…" : "Update seats"}</button><span className="pb-2 text-[11px] text-gray-400">Minimum 2. Added seats are prorated immediately; removals cannot displace assigned editors.</span></div>
          {seats.members?.length > 0 && <div className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-100">{seats.members.map((member) => <div key={member.user_id} className="flex items-center gap-3 px-3 py-2 text-xs"><div className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 font-bold text-emerald-700">{(member.full_name || member.email || "?").slice(0,1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="truncate font-bold text-gray-800">{member.full_name || member.email}</p><p className="truncate text-gray-400">{member.email}</p></div><span className="capitalize text-gray-500">{member.role}</span></div>)}</div>}
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {showCancelConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-md w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-500" />
              </div>
              <h3 className="font-bold text-gray-900">Cancel Subscription</h3>
            </div>
            <p className="text-sm text-gray-600 mb-5">
              Are you sure you want to cancel your <strong className="capitalize">{plan}</strong> subscription?
              You'll keep access until the end of your current billing period, then move to the Free plan.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowCancelConfirm(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-all">
                Keep Subscription
              </button>
              <button onClick={handleCancelSubscription} disabled={cancelLoading}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-all disabled:opacity-60">
                {cancelLoading
                  ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  : "Yes, Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgrade options — only the plans ABOVE the current one */}
      {upgrades.length > 0 && (
        <div>
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">
            {plan === "free" ? "Upgrade Your Plan" : "Available upgrades"}
          </h3>
          <div className={`grid gap-4 ${upgrades.length > 1 ? "md:grid-cols-2" : "grid-cols-1 max-w-sm"}`}>
            {upgrades.map(p => (
              <PlanCard key={p} planKey={p} direction="upgrade" isCurrent={false} workspaceId={user.default_workspace_id} />
            ))}
          </div>
        </div>
      )}

      {/* Ultra users — top-plan banner */}
      {plan === "enterprise" && (
        <div className="rounded-2xl p-6 text-center" style={{ background: "linear-gradient(135deg,#1e3a5f,#0369a1)" }}>
          <p className="font-bold text-white">Your Enterprise workspace is active.</p>
          <p className="text-blue-200 text-sm mt-1">Contract-defined limits and enterprise controls are managed with your NexBoard contact.</p>
        </div>
      )}

      {/* Downgrade options — only the plans BELOW the current one */}
      {downgrades.length > 0 && (
        <div>
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Switch to a Lower Plan</h3>
          <div className={`grid gap-4 ${downgrades.length > 1 ? "md:grid-cols-2" : "grid-cols-1 max-w-sm"}`}>
            {downgrades.map(p => (
              <PlanCard key={p} planKey={p} direction="downgrade" onDowngrade={handleDowngrade} isCurrent={false} workspaceId={user.default_workspace_id} />
            ))}
          </div>
        </div>
      )}

      {/* Plan limits summary — accurate, from shared config */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Your Current Limits</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "AI Requests / mo", value: limits.aiRequests.toLocaleString() },
            { label: "Collaborators", value: `${limits.collaborators}` },
            { label: "Storage", value: limits.storageLabel },
            { label: "Export Quality", value: limits.export },
          ].map(({ label, value }) => (
            <div key={label} className="bg-gray-50 rounded-xl p-3 text-center">
              <p className="text-lg font-black text-gray-900">{value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
