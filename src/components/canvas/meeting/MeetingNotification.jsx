import React, { useState, useEffect } from "react";
import { X } from "lucide-react";

// Compact popup shown on the NORMAL canvas the moment a meeting starts.
// Sits just under the Presenter Mode icon in the top toolbar.
export default function MeetingNotification({ meeting, joined, user, onJoin }) {
  const [dismissedId, setDismissedId] = useState(null);

  // A new meeting gets a fresh popup even if an older one was dismissed
  useEffect(() => { if (!meeting) setDismissedId(null); }, [meeting?.id]);

  if (!meeting || joined || !user || meeting.host_email === user.email || dismissedId === meeting.id) return null;

  const name = (meeting.host_name || meeting.host_email || "Someone").split(" ")[0];

  return (
    <div className="fixed top-14 right-14 z-[70] flex items-center gap-2.5 bg-white border border-gray-200 rounded-2xl shadow-2xl pl-2.5 pr-1.5 py-2"
      style={{ animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
      <span className="flex items-center gap-1 text-[9px] font-bold text-red-500 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-full flex-shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500" style={{ animation: "livePulse 1.6s ease-in-out infinite" }} /> LIVE
      </span>
      <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 overflow-hidden"
        style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
        {meeting.host_picture
          ? <img src={meeting.host_picture} className="w-full h-full object-cover" alt="" />
          : name[0]?.toUpperCase()}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-700 leading-tight">{name} started a live meeting</p>
        {meeting.title && <p className="text-[10px] text-gray-400 truncate max-w-[170px] leading-tight">{meeting.title}</p>}
      </div>
      <button onClick={onJoin}
        className="px-3 py-1.5 rounded-xl text-white text-[11px] font-bold transition-all hover:shadow-md flex-shrink-0"
        style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
        Join Meeting
      </button>
      <button onClick={() => setDismissedId(meeting.id)}
        className="p-1.5 rounded-lg text-gray-300 hover:text-gray-600 hover:bg-gray-100 transition-colors flex-shrink-0" title="Continue editing">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}