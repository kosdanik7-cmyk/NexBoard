import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { acceptInvite, declineInvite, leaveProject as leaveProjectApi } from "@/lib/inviteClient";
import { Mail, Check, X, LogOut, ArrowRight, Loader, Users } from "lucide-react";
import { format } from "date-fns";

// "Shared with me": pending invitations (accept / decline) + accepted shared projects.
// Updates in real time via entity subscriptions — no manual refresh needed.
export default function SharedWithMe({ user, onOpen }) {
  const [invites, setInvites] = useState([]);
  const [shared, setShared] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!user?.email) return;
    const [inv, all] = await Promise.all([
      base44.entities.ProjectInvitation.filter({ invited_email: user.email, status: "pending" }, "-created_date").catch(() => []),
      base44.entities.Project.list("-updated_date", 100).catch(() => []),
    ]);
    setInvites(inv || []);
    setShared((all || []).filter(p => p.owner_email !== user.email && (p.collaborators || []).some(c => String(c).split(":")[0] === user.email)));
    setLoading(false);
  }, [user?.email]);

  useEffect(() => {
    load();
    let timer;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(load, 800); };
    const un1 = base44.entities.ProjectInvitation.subscribe(refresh);
    const un2 = base44.entities.Project.subscribe(refresh);
    return () => { un1(); un2(); clearTimeout(timer); };
  }, [load]);

  const respond = async (inv, action) => {
    setBusyId(inv.id);
    setError("");
    let ok = false;
    try {
      if (action === "accept") { await acceptInvite(inv); ok = true; }
      else { await declineInvite(inv); ok = true; }
    } catch (failure) { setError(failure?.message || `The invitation could not be ${action === "accept" ? "accepted" : "declined"}.`); }
    setBusyId(null);
    if (ok) setInvites(prev => prev.filter(i => i.id !== inv.id));
    if (action === "accept" && ok) load();
  };

  const leaveProject = async (proj) => {
    if (!window.confirm(`Leave "${proj.name}"? You'll lose access until you're invited again.`)) return;
    setError("");
    try {
      await leaveProjectApi(proj);
      setShared(prev => prev.filter(p => p.id !== proj.id));
    } catch (failure) {
      setError(failure?.message || "The project could not be left. Your access has not changed.");
    }
  };

  const roleOf = (proj) => {
    try { return JSON.parse(proj.collaborator_roles || "{}")[user.email] || "Editor"; } catch { return "Editor"; }
  };

  if (loading) {
    return <div className="flex justify-center py-16"><Loader className="w-5 h-5 text-purple-400 animate-spin" /></div>;
  }

  return (
    <div className="space-y-10">
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}
      {/* Pending invitations */}
      {invites.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Mail className="w-4 h-4" /> Pending invitations ({invites.length})
          </h2>
          <div className="space-y-3 max-w-2xl">
            {invites.map(inv => (
              <div key={inv.id} className="bg-white border border-purple-100 rounded-2xl p-4 shadow-sm" style={{ animation: "fadeUp 0.2s ease" }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                      style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                      {(inv.owner_name || inv.owner_email || "?")[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-gray-800">
                        <span className="font-bold">{inv.owner_name || inv.owner_email}</span> invited you to <span className="font-bold">"{inv.project_name}"</span>
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        as <span className="font-semibold text-purple-600">{inv.role}</span>
                        {inv.created_date && <> · {format(new Date(inv.created_date), "MMM d, h:mm a")}</>}
                      </p>
                      {expandedId === inv.id && (
                        <div className="mt-2 p-2.5 rounded-xl bg-gray-50 text-[11px] text-gray-600 space-y-1">
                          <p><span className="font-semibold">From:</span> {inv.owner_email}</p>
                          <p><span className="font-semibold">Role:</span> {inv.role}</p>
                          {inv.message && <p><span className="font-semibold">Message:</span> "{inv.message}"</p>}
                        </div>
                      )}
                      <button type="button" onClick={() => setExpandedId(expandedId === inv.id ? null : inv.id)} className="text-[10px] font-semibold text-gray-400 hover:text-gray-600 mt-1">
                        {expandedId === inv.id ? "Hide details" : "View details"}
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button type="button" onClick={() => respond(inv, "accept")} disabled={busyId === inv.id}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-white text-xs font-bold disabled:opacity-50 hover:shadow-md transition-all"
                      style={{ background: "linear-gradient(135deg, #16a34a, #22c55e)" }}>
                      {busyId === inv.id ? <Loader className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Accept
                    </button>
                    <button type="button" onClick={() => respond(inv, "decline")} disabled={busyId === inv.id}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 text-gray-500 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50 transition-colors">
                      <X className="w-3 h-3" /> Decline
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Accepted shared projects */}
      <div>
        <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Users className="w-4 h-4" /> Shared projects
        </h2>
        {shared.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <Users className="w-7 h-7 text-gray-300" />
            </div>
            <p className="text-sm">Nothing shared with you yet.</p>
            <p className="text-xs mt-1">When someone invites you to a project, it will appear here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {shared.map(p => (
              <div key={p.id} className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow group">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-800 truncate">{p.name}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5 truncate">Owner: {p.owner_email}</p>
                    {p.description && <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">{p.description}</p>}
                  </div>
                  <span className="text-[9px] font-bold text-purple-600 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-full flex-shrink-0">
                    {roleOf(p)}
                  </span>
                </div>
                <p className="text-[10px] text-gray-300 mt-2">
                  Updated {p.updated_date ? format(new Date(p.updated_date), "MMM d, h:mm a") : "recently"}
                </p>
                <div className="flex gap-2 mt-3">
                  <button type="button" onClick={() => onOpen(p)}
                    className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-white text-xs font-bold hover:shadow-md transition-all"
                    style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                    Open <ArrowRight className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => leaveProject(p)} title="Leave project"
                    className="p-2 rounded-xl border border-gray-200 text-gray-300 hover:text-red-400 hover:border-red-200 transition-colors">
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
