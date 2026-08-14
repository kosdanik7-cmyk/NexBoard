import React, { useState } from "react";
import { billingClient } from "@/api/backend";
import { CheckCircle2, ArrowRight, ArrowDown, Crown } from "lucide-react";
import { PLAN_META, PLAN_FEATURES } from "./planConfig";

// A single plan card that adapts to whether it represents an upgrade, downgrade,
// or the user's current plan. Handles checkout (upgrade) and portal (downgrade).
export default function PlanCard({ planKey, direction, onDowngrade = null, isCurrent = false, workspaceId }) {
  const meta = PLAN_META[planKey];
  const features = PLAN_FEATURES[planKey];
  const [loading, setLoading] = useState(false);
  const [billing, setBilling] = useState("annual");
  const [error, setError] = useState("");

  const price = billing === "annual" ? meta.annualPrice : meta.monthlyPrice;
  const isFree = planKey === "free";
  const isEnterprise = planKey === "enterprise";
  const seatCount = planKey === "business" ? 2 : 1;

  const handleCheckout = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await billingClient.checkout(workspaceId, planKey, billing === "annual" ? "yearly" : "monthly", seatCount);
      if (result.url) window.location.href = result.url;
      else throw new Error("Checkout did not return a secure payment URL.");
    } catch (err) {
      setError(err?.message || "Checkout could not be started.");
      setLoading(false);
    }
  };

  const handleDowngrade = async () => {
    setLoading(true);
    await onDowngrade?.(planKey);
    setLoading(false);
  };

  return (
    <div className={`relative rounded-2xl border-2 ${isCurrent ? "border-gray-300" : meta.border} ${isCurrent ? "bg-gray-50" : meta.bg} p-5 flex flex-col`}>
      {direction === "upgrade" && planKey === "ultra" && (
        <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm">
          <Crown className="w-3 h-3" /> Best Value
        </span>
      )}
      <div className="flex items-center justify-between mb-1">
        <h4 className={`font-black text-lg bg-gradient-to-r ${meta.gradient} bg-clip-text text-transparent`}>{meta.label}</h4>
        {!isFree && !isEnterprise && !isCurrent && (
          <div className="flex gap-0.5 bg-white rounded-lg p-0.5 border border-gray-200">
            {["monthly", "annual"].map(b => (
              <button key={b} onClick={() => setBilling(b)}
                className={`px-2 py-1 rounded-md text-xs font-semibold transition-all ${billing === b ? "bg-gray-900 text-white" : "text-gray-400"}`}>
                {b === "annual" ? "Annual" : "Mo"}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs text-gray-400 mb-3">{meta.tagline}</p>

      <div className="mb-3">
        {isEnterprise ? <span className="text-2xl font-black text-gray-900">Custom</span> : <><span className="text-3xl font-black text-gray-900">${price}</span><span className="text-sm text-gray-400">/mo{planKey === "business" ? "/seat" : ""}</span></>}
        {!isFree && !isEnterprise && billing === "annual" && (
          <p className="text-xs text-gray-400">billed ${price * 12}/yr · save ${(meta.monthlyPrice - meta.annualPrice) * 12}/yr</p>
        )}
        {isFree && <p className="text-xs text-gray-400">Free forever</p>}
        {planKey === "business" && <p className="text-xs font-semibold text-emerald-700">2-seat minimum</p>}
      </div>

      <ul className="space-y-1.5 mb-4 flex-1">
        {features.map(f => (
          <li key={f} className="flex items-start gap-2 text-xs text-gray-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0 mt-0.5" />
            {f}
          </li>
        ))}
      </ul>
      {error && <p className="mb-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}

      {isCurrent ? (
        <div className="w-full py-2.5 rounded-xl bg-gray-200 text-gray-500 text-sm font-bold text-center">
          Current Plan
        </div>
      ) : direction === "downgrade" ? (
        <button onClick={handleDowngrade} disabled={loading}
          className="w-full py-2.5 rounded-xl border border-gray-300 bg-white text-gray-600 text-sm font-bold hover:bg-gray-50 transition-all flex items-center justify-center gap-2">
          {loading
            ? <span className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
            : <><ArrowDown className="w-4 h-4" /> Downgrade to {meta.label}</>}
        </button>
      ) : isEnterprise ? (
        <a href="/contact" className="w-full rounded-xl border border-amber-300 bg-white py-2.5 text-center text-sm font-bold text-amber-800 hover:bg-amber-50">Contact sales</a>
      ) : (
        <button onClick={handleCheckout} disabled={loading}
          className={`w-full py-2.5 rounded-xl text-white text-sm font-bold transition-all bg-gradient-to-r ${meta.gradient} hover:opacity-90 active:scale-98 flex items-center justify-center gap-2 shadow-sm`}>
          {loading
            ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            : <>Upgrade to {meta.label} <ArrowRight className="w-4 h-4" /></>}
        </button>
      )}
    </div>
  );
}
