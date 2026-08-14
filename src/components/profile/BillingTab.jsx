import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { backendConfig, billingClient } from "@/api/backend";
import { Download, ExternalLink, Receipt, AlertCircle, CreditCard, Calendar, CheckCircle2 } from "lucide-react";
import { PLAN_META } from "./planConfig";

export default function BillingTab({ user }) {
  const [subInfo, setSubInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [portalLoading, setPortalLoading] = useState(false);

  useEffect(() => {
    const request = backendConfig.provider === "nexboard" && backendConfig.newBilling
      ? billingClient.subscription(user.default_workspace_id).then((data) => ({ data: { ...data, plan: data.plan_id, current_period_end: data.period_end ? Math.floor(Date.parse(data.period_end) / 1000) : null } }))
      : base44.functions.invoke("getSubscriptionInfo", {});
    request.then(res => { setSubInfo(res.data); setLoading(false); })
      .catch(err => { setError(err?.message); setLoading(false); });
  }, []);

  const openPortal = async () => {
    setPortalLoading(true);
    const data = backendConfig.provider === "nexboard" && backendConfig.newBilling
      ? await billingClient.portal(user.default_workspace_id).catch(() => null)
      : (await base44.functions.invoke("createPortalSession", {}).catch(() => null))?.data;
    if (data?.url) window.open(data.url, "_blank", "noopener,noreferrer");
    setPortalLoading(false);
  };

  const plan = subInfo?.plan || user?.subscription_plan || "free";
  const status = subInfo?.status || user?.subscription_status || "inactive";
  const invoices = subInfo?.invoices || [];
  const periodEnd = subInfo?.current_period_end;
  const meta = PLAN_META[plan] || PLAN_META.free;
  const isPaid = plan !== "free";

  if (loading) return (
    <div className="space-y-4">
      <div className="h-28 bg-white rounded-2xl border border-gray-100 shadow-sm animate-pulse" />
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
        <div className="space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />)}</div>
      </div>
    </div>
  );

  if (error) return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3">
      <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
      <p className="text-sm text-red-600">{error}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Billing summary card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${meta.gradient} flex items-center justify-center`}>
              <CreditCard className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="font-bold text-gray-900">{meta.label} Plan Billing</p>
              {isPaid ? (
                <p className="text-sm text-gray-400 flex items-center gap-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {status === "canceled"
                    ? `Access until ${periodEnd ? new Date(periodEnd * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "end of period"}`
                    : periodEnd
                      ? `Next charge ${new Date(periodEnd * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
                      : "Active subscription"}
                </p>
              ) : (
                <p className="text-sm text-gray-400 mt-0.5">You're on the free plan — no billing.</p>
              )}
            </div>
          </div>
          {isPaid && (
            <button onClick={openPortal} disabled={portalLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-all">
              {portalLoading
                ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                : <ExternalLink className="w-4 h-4" />}
              Manage Payment & Billing
            </button>
          )}
        </div>

        {isPaid && (
          <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-gray-100">
            <div>
              <p className="text-xs text-gray-400">Plan</p>
              <p className="font-bold text-gray-900">{meta.label}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Status</p>
              <p className={`font-bold capitalize ${status === "active" || status === "trialing" ? "text-green-600" : status === "past_due" ? "text-red-600" : "text-gray-600"}`}>
                {status === "inactive" ? "Free" : status}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Payment Method</p>
              <p className="font-bold text-gray-900">Card on file</p>
            </div>
          </div>
        )}
      </div>

      {/* Invoice history */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Invoice History</h3>
          <p className="text-xs text-gray-400">{invoices.length} invoice{invoices.length !== 1 ? "s" : ""}</p>
        </div>

        {invoices.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <Receipt className="w-6 h-6 text-gray-400" />
            </div>
            <p className="font-semibold text-gray-700 mb-1">No invoices yet</p>
            <p className="text-sm text-gray-400">
              {isPaid
                ? "Your first invoice will appear here on your next billing date."
                : "Your billing history will appear here once you subscribe to a paid plan."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {invoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${inv.status === "paid" ? "bg-green-50" : "bg-amber-50"}`}>
                    <CheckCircle2 className={`w-4 h-4 ${inv.status === "paid" ? "text-green-500" : "text-amber-500"}`} />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">
                      {new Date(inv.created * 1000).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{inv.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize ${
                    inv.status === "paid" ? "bg-green-100 text-green-700" :
                    inv.status === "open" ? "bg-amber-100 text-amber-700" :
                    "bg-gray-100 text-gray-600"
                  }`}>
                    {inv.status}
                  </span>
                  <span className="font-bold text-gray-900 text-sm w-16 text-right">${(inv.amount_paid / 100).toFixed(2)}</span>
                  <div className="flex items-center gap-1">
                    {inv.hosted_invoice_url && (
                      <a href={inv.hosted_invoice_url} target="_blank" rel="noopener noreferrer"
                        className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors" title="View invoice">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {inv.invoice_pdf && (
                      <a href={inv.invoice_pdf} target="_blank" rel="noopener noreferrer"
                        className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors" title="Download PDF">
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
