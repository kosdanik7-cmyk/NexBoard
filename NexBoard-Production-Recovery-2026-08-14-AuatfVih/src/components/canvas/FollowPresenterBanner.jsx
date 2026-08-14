import React, { useState, useEffect } from "react";
import { X } from "lucide-react";

// Shows when a collaborator starts presenting: offers to follow their viewport
// live. While following, every presence update mirrors the presenter's view.
export default function FollowPresenterBanner({ presenceUsers, currentUserEmail, onFollowView, onJoinMeeting, onLeaveMeeting }) {
  const [followingEmail, setFollowingEmail] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  const presenter = presenceUsers.find(p => p.presenting && p.user_email !== currentUserEmail);

  useEffect(() => {
    if (!followingEmail) return;
    const p = presenceUsers.find(u => u.user_email === followingEmail && u.presenting);
    if (!p) { setFollowingEmail(null); return; } // presenter stopped
    if (p.view_zoom != null && p.view_cx != null) onFollowView(p);
  }, [presenceUsers, followingEmail, onFollowView]);

  useEffect(() => { if (!presenter) setDismissed(false); }, [!!presenter]);

  if (!presenter) return null;

  const name = (presenter.user_name || presenter.user_email || "Someone").split(" ")[0];

  if (followingEmail) {
    return (
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 bg-gray-900/95 text-white text-xs font-semibold pl-3.5 pr-2 py-2 rounded-full shadow-xl backdrop-blur-sm"
        style={{ animation: "popIn 0.18s ease" }}>
        <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: presenter.user_color || "#a78bfa" }} />
        Following {name}'s presentation
        <button onClick={() => { setFollowingEmail(null); onLeaveMeeting?.(); }}
          className="ml-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-bold transition-colors">
          Leave
        </button>
      </div>
    );
  }

  // Compact persistent Live badge after dismissing — the user can still join later
  if (dismissed) {
    return (
      <button onClick={() => setDismissed(false)}
        className="absolute top-4 right-4 z-40 flex items-center gap-1.5 bg-gray-900/90 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-full shadow-lg backdrop-blur-sm hover:bg-gray-900"
        title={`${name} is presenting — click for details`}>
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" /> LIVE
      </button>
    );
  }

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 bg-white border border-gray-200 rounded-2xl shadow-2xl pl-2.5 pr-2 py-2"
      style={{ animation: "popIn 0.18s ease" }}>
      <span className="flex items-center gap-1 text-[9px] font-bold text-red-500 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" /> LIVE
      </span>
      <div className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
        style={{ background: presenter.user_color || "#7c3aed" }}>
        {name[0]?.toUpperCase()}
      </div>
      <span className="text-xs font-semibold text-gray-700">{name} started presenting</span>
      <button onClick={() => { setFollowingEmail(presenter.user_email); onJoinMeeting?.(); }}
        className="px-3 py-1.5 rounded-xl text-white text-[11px] font-bold transition-all hover:shadow-md"
        style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
        Join presentation
      </button>
      <button onClick={() => setDismissed(true)}
        className="px-2.5 py-1.5 rounded-xl border border-gray-200 text-gray-500 text-[10px] font-semibold hover:bg-gray-50 transition-colors">
        Continue editing
      </button>
      <button onClick={() => setDismissed(true)} className="p-1 rounded-lg text-gray-300 hover:text-gray-600 hover:bg-gray-100 transition-colors">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}