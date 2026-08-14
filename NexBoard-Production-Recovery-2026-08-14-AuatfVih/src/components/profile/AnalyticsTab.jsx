import React from "react";
import { FolderOpen, Star, Users, Sparkles, HardDrive, TrendingUp, Activity, Image as ImageIcon, Brain } from "lucide-react";
import { PLAN_LIMITS, PLAN_META, AI_MODEL, AI_VERSION } from "./planConfig";
import { useUsageStats, formatStorage } from "./useUsageStats";

// Small horizontal usage meter (used / limit) with a colored fill.
function UsageMeter({ label, used, limit, format = (v) => v, icon: Icon }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  const barColor = pct >= 90 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-gradient-to-r from-violet-500 to-blue-500";
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="flex items-center gap-1.5 text-sm text-gray-500">
          {Icon && <Icon className="w-3.5 h-3.5 text-gray-400" />} {label}
        </span>
        <span className="text-sm font-bold text-gray-900">
          {format(used)} <span className="text-gray-400 font-medium">/ {format(limit)}</span>
        </span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-gray-400 mt-1">{Math.round(pct)}% used · {format(Math.max(0, limit - used))} remaining</p>
    </div>
  );
}

export default function AnalyticsTab({ user }) {
  const plan = user.subscription_plan || "free";
  const { stats, loading, error } = useUsageStats(user, plan);
  const limits = PLAN_LIMITS[plan] || PLAN_LIMITS.free;
  const meta = PLAN_META[plan] || PLAN_META.free;

  const memberSinceDate = user.created_date ? new Date(user.created_date) : null;
  const memberSince = memberSinceDate ? memberSinceDate.toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "N/A";
  const daysSince = memberSinceDate ? Math.floor((Date.now() - memberSinceDate.getTime()) / 86400000) : null;

  const recent = stats?.projects?.length
    ? [...stats.projects].sort((a, b) => Date.parse(b.updated_date || "") - Date.parse(a.updated_date || ""))[0]
    : null;

  const cards = [
    { label: "Workspaces", value: stats?.totalWorkspaces ?? 0, icon: FolderOpen, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Projects", value: stats?.totalProjects ?? 0, icon: Activity, color: "text-violet-600", bg: "bg-violet-50" },
    { label: "Starred Boards", value: stats?.starredProjects ?? 0, icon: Star, color: "text-amber-500", bg: "bg-amber-50" },
    { label: "Shared Boards", value: stats?.sharedProjects ?? 0, icon: Users, color: "text-green-600", bg: "bg-green-50" },
    { label: "Uploaded Assets", value: stats?.totalAssets ?? 0, icon: ImageIcon, color: "text-rose-600", bg: "bg-rose-50" },
  ];

  return (
    <div className="space-y-6">
      {/* Live usage — the most important, must always be accurate */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-500" /> This Month's Usage
          </h3>
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize bg-gradient-to-r ${meta.gradient} text-white`}>
            {meta.label} plan
          </span>
        </div>
        {loading ? (
          <div className="space-y-5">
            {[1, 2].map(i => <div key={i} className="h-12 bg-gray-100 rounded-xl animate-pulse" />)}
          </div>
        ) : (
          <div className="space-y-5">
            <UsageMeter
              label={`${AI_MODEL[plan]} requests`}
              icon={Brain}
              used={stats.aiUsed}
              limit={stats.aiLimit}
            />
            <UsageMeter
              label="Storage"
              icon={HardDrive}
              used={stats.storageMb}
              limit={stats.storageLimitMb}
              format={formatStorage}
            />
          </div>
        )}
        <p className="text-[11px] text-gray-400 mt-4 flex items-center gap-1.5">
          <Brain className="w-3 h-3" /> Powered by {AI_MODEL[plan]} — all models are {AI_VERSION}. AI requests reset on the 1st of each month.
        </p>
      </div>

      {/* Quick stat cards */}
      {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {cards.map(s => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-5`}>
            <div className="w-9 h-9 rounded-xl bg-white/70 flex items-center justify-center mb-3">
              <s.icon className={`w-5 h-5 ${s.color}`} />
            </div>
            <p className="text-2xl font-black text-gray-900">{loading ? "—" : s.value}</p>
            <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Account overview */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Activity className="w-4 h-4 text-gray-400" /> Account Overview
          </h3>
          <div className="space-y-3">
            {[
              { label: "Member Since", value: memberSince },
              { label: "Days Active", value: daysSince !== null ? `${daysSince} days` : "N/A" },
              { label: "Current Plan", value: meta.label },
              { label: "AI Model", value: AI_MODEL[plan] },
              { label: "Chat Messages Sent", value: loading ? "—" : stats.totalMessages },
              { label: "Account Role", value: (user.role || "user").charAt(0).toUpperCase() + (user.role || "user").slice(1) },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between text-sm py-1 border-b border-gray-50 last:border-0">
                <span className="text-gray-400">{label}</span>
                <span className="font-semibold text-gray-900">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Plan entitlements — pulled from the shared config */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-gray-400" /> Your {meta.label} Entitlements
          </h3>
          <div className="space-y-3">
            {[
              { label: "AI Requests / month", value: limits.aiRequests.toLocaleString() },
              { label: "AI Context", value: limits.aiContext },
              { label: "Collaborators", value: `${limits.collaborators}` },
              { label: "Storage", value: limits.storageLabel },
              { label: "Workspaces", value: limits.workspacesLabel },
              { label: "Version History", value: limits.history },
              { label: "Export Quality", value: limits.export },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between text-sm py-1 border-b border-gray-50 last:border-0">
                <span className="text-gray-400">{label}</span>
                <span className="font-semibold text-gray-900">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent workspace */}
      {recent && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-gray-400" /> Most Recently Updated
          </h3>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-gray-900">{recent.name}</p>
              <p className="text-xs text-gray-400 mt-0.5">
                Last edited {new Date(recent.updated_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                {recent.shared && " · Shared with you"}
              </p>
            </div>
            <a href={`/Canvas?id=${recent.id}`}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg,#7c3aed,#1e3a5f)" }}>
              Open
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
