import React from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { PLAN_CATALOGUE } from "@nexboard/contracts";

const storageLabel = (bytes) => bytes == null ? "Contract-defined storage" : bytes >= 1024 ** 3 ? `${Number((bytes / 1024 ** 3).toFixed(1))} GB storage` : `${Math.round(bytes / 1024 ** 2)} MB storage`;
const plans = ["free", "pro", "ultra"].map((id) => {
  const plan = PLAN_CATALOGUE[id];
  return {
    name: plan.displayName,
    price: plan.monthlyPriceCad ? `$${plan.monthlyPriceCad}` : "Free",
    period: plan.monthlyPriceCad ? " CAD/mo" : "",
    desc: plan.tagline,
    features: [
      `${plan.aiMonthlyRequests} Valentara AI requests/mo`,
      storageLabel(plan.storageBytes),
      plan.projectLimit == null ? "Unlimited projects" : `${plan.projectLimit} projects`,
      `${plan.collaboratorLimit} collaborators`,
      plan.aiFileIngestion ? "AI file analysis" : "Normal file uploads included",
    ],
    cta: id === "free" ? "Get Started" : `See ${plan.displayName}`,
    highlight: id === "pro",
  };
});

export default function PricingSection() {
  return (
    <section id="pricing" className="py-28 bg-gray-50">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-lg text-gray-500">Start free, scale when you're ready.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map(plan => (
            <div key={plan.name} className={`relative rounded-2xl p-8 border transition-all duration-300 ${plan.highlight ? "border-transparent shadow-2xl text-white" : "bg-white border-gray-200 hover:border-gray-300 hover:shadow-md"}`} style={plan.highlight ? {background: "linear-gradient(135deg, #1e3a5f, #7c3aed)"} : {}}>
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white text-purple-700 text-xs font-bold px-4 py-1 rounded-full shadow-md border border-purple-100">
                  Most Popular
                </div>
              )}
              <div className="mb-6">
                <p className={`text-sm font-semibold mb-1 ${plan.highlight ? "text-purple-200" : "text-gray-500"}`}>{plan.name}</p>
                <div className="flex items-baseline gap-1">
                  <span className={`text-4xl font-black ${plan.highlight ? "text-white" : "text-gray-900"}`}>{plan.price}</span>
                  <span className={`text-sm ${plan.highlight ? "text-purple-200" : "text-gray-400"}`}>{plan.period}</span>
                </div>
                <p className={`text-sm mt-2 ${plan.highlight ? "text-purple-100" : "text-gray-500"}`}>{plan.desc}</p>
              </div>

              <ul className="space-y-3 mb-8">
                {plan.features.map(f => (
                  <li key={f} className="flex items-center gap-3 text-sm">
                    <Check className={`w-4 h-4 flex-shrink-0 ${plan.highlight ? "text-purple-200" : "text-purple-600"}`} />
                    <span className={plan.highlight ? "text-purple-50" : "text-gray-600"}>{f}</span>
                  </li>
                ))}
              </ul>

              <Link to="/auth?mode=signup&from=%2FDashboard" className={`block w-full text-center py-3 rounded-xl text-sm font-semibold transition-all ${plan.highlight ? "bg-white text-purple-700 hover:bg-purple-50" : "border border-gray-200 text-gray-700 hover:border-gray-300 bg-white hover:shadow-sm"}`}>
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
