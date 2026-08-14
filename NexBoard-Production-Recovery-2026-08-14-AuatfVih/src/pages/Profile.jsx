import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { ChevronLeft, User, CreditCard, BarChart2, Receipt, LogOut, HardDrive, Plug } from "lucide-react";
import ProfileTab from "@/components/profile/ProfileTab";
import SubscriptionTab from "@/components/profile/SubscriptionTab";
import BillingTab from "@/components/profile/BillingTab";
import AnalyticsTab from "@/components/profile/AnalyticsTab";
import StorageTab from "@/components/profile/StorageTab";
import IntegrationsTab from "@/components/profile/IntegrationsTab";

const TABS = [
  { id: "profile",      label: "Profile",          icon: User },
  { id: "subscription", label: "Subscription",      icon: CreditCard },
  { id: "billing",      label: "Billing & Invoices", icon: Receipt },
  { id: "storage",      label: "Storage",            icon: HardDrive },
  { id: "analytics",    label: "Analytics",          icon: BarChart2 },
  { id: "integrations", label: "Integrations",       icon: Plug },
];

export default function Profile() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("profile");
  const [loadError, setLoadError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab && TABS.find(t => t.id === tab)) setActiveTab(tab);

    base44.auth.me().then(u => {
      if (!u) return navigate(createPageUrl("Home"));
      setUser(u);
    }).catch((error) => setLoadError(error?.message || "Your profile could not be loaded."));
  }, []);

  if (!user) return (
    <div className="h-screen flex items-center justify-center bg-gray-50">
      {loadError ? <div className="m-5 max-w-sm rounded-2xl border border-red-100 bg-white p-6 text-center shadow-lg"><p className="text-sm text-red-600">{loadError}</p><button onClick={() => window.location.reload()} className="mt-4 rounded-xl bg-gray-900 px-4 py-2 text-xs font-bold text-white">Try again</button></div> : <div className="w-8 h-8 rounded-xl animate-pulse" style={{ background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }} />}
    </div>
  );

  const initials = (user.full_name || user.email || "U").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  const plan = user.subscription_plan || "free";
  const planBadge = { free: "bg-gray-100 text-gray-600", pro: "bg-purple-100 text-purple-700", ultra: "bg-blue-100 text-blue-700" }[plan];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-4 flex items-center gap-2 sm:gap-3">
          <button onClick={() => navigate(createPageUrl("Dashboard"))} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <img src="/nexboard-logo-192.png" alt="NexBoard" className="w-6 h-6 object-contain" />
          <span className="hidden sm:inline font-bold text-gray-900">NexBoard</span>
          <span className="hidden sm:inline text-gray-300">/</span>
          <span className="text-sm font-medium text-gray-600">Settings</span>
          <div className="flex-1" />
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize ${planBadge}`}>{plan}</span>
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold overflow-hidden flex-shrink-0"
            style={{ background: user.profile_picture ? undefined : `linear-gradient(135deg, ${user.profile_color || "#8b5cf6"}, #1e3a5f)` }}>
            {user.profile_picture ? <img src={user.profile_picture} className="w-full h-full object-cover" alt="" /> : initials}
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        {/* Tab Nav */}
        <div className="flex max-w-full gap-1 bg-white border border-gray-200 rounded-xl p-1 mb-6 sm:mb-8 w-fit shadow-sm overflow-x-auto">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${activeTab === tab.id ? "bg-gray-900 text-white shadow-sm" : "text-gray-500 hover:text-gray-700 hover:bg-gray-50"}`}>
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ animation: "fadeUp 0.2s ease" }} key={activeTab}>
          {activeTab === "profile"      && <ProfileTab user={user} onUpdate={setUser} />}
          {activeTab === "subscription" && <SubscriptionTab user={user} onUpdate={setUser} />}
          {activeTab === "billing"      && <BillingTab user={user} />}
          {activeTab === "storage"      && <StorageTab user={user} />}
          {activeTab === "analytics"    && <AnalyticsTab user={user} />}
          {activeTab === "integrations" && <IntegrationsTab user={user} />}
        </div>

        <div className="mt-8 pt-6 border-t border-gray-100 text-center">
          <button
            onClick={() => base44.auth.logout(createPageUrl("Home"))}
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-red-500 transition-colors mx-auto">
            <LogOut className="w-4 h-4" />
            Sign out of NexBoard
          </button>
        </div>
      </div>
    </div>
  );
}
