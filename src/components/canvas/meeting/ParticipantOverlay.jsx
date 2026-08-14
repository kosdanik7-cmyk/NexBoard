import React, { useState } from "react";
import { Crown, Hand, WifiOff } from "lucide-react";

const MAX_SHOWN = 6;

// Subtle Discord-style vertical participant list along the right edge of the
// screen, shown while the user is joined to a live meeting. The independent
// meeting participant rows are authoritative for membership and hand state.
export default function ParticipantOverlay({ participants, meeting, joined, hostReconnecting }) {
  const [expanded, setExpanded] = useState(false);
  if (!meeting || !joined) return null;

  const inMeeting = participants || [];
  if (!inMeeting.length) return null;
  // Host first
  const sorted = [...inMeeting].sort((a, b) =>
    Number(b.email === meeting.host_email) - Number(a.email === meeting.host_email));
  const shown = expanded ? sorted : sorted.slice(0, MAX_SHOWN);
  const extra = sorted.length - MAX_SHOWN;

  return (
    <div className="fixed right-3 top-28 z-40 flex flex-col gap-1.5 items-end pointer-events-auto">
      {hostReconnecting && (
        <div className="flex items-center gap-1.5 bg-amber-500/90 backdrop-blur-sm rounded-full px-3 py-1 shadow-lg">
          <WifiOff className="w-3 h-3 text-white" />
          <span className="text-[9px] font-bold text-white">Host reconnecting…</span>
        </div>
      )}
      {shown.map(p => (
        <div key={p.userId || p.email}
          className="flex items-center gap-2 bg-gray-900/80 backdrop-blur-sm rounded-full pl-1 pr-3 py-1 shadow-lg"
          style={{ animation: "fadeSlideIn 0.15s ease" }}>
          <div className="relative flex-shrink-0">
            <div className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[9px] font-bold overflow-hidden"
              style={{ background: p.color || "#7c3aed" }}>
              {p.picture
                ? <img src={p.picture} className="w-full h-full object-cover" alt="" />
                : (p.name || p.email || "?")[0].toUpperCase()}
            </div>
            <span className={`absolute -bottom-px -right-px w-2 h-2 rounded-full border border-gray-900 ${Date.now() - new Date(p.last_seen_at || 0).getTime() < 35_000 ? "bg-green-400" : "bg-amber-400"}`}
              title={Date.now() - new Date(p.last_seen_at || 0).getTime() < 35_000 ? "Connected" : "Away"} />
          </div>
          <span className="text-[10px] font-semibold text-white/90 max-w-[110px] truncate">
            {(p.name || p.email).split(" ")[0]}
          </span>
          {p.email === meeting.host_email && <span title="Host"><Crown className="w-3 h-3 text-amber-300 flex-shrink-0" /></span>}
          {p.hand_raised && <span title="Hand raised"><Hand className="w-3 h-3 text-amber-400 flex-shrink-0" style={{ animation: "livePulse 1.2s ease-in-out infinite" }} /></span>}
        </div>
      ))}
      {!expanded && extra > 0 && (
        <button onClick={() => setExpanded(true)}
          className="text-[10px] font-bold text-white/90 bg-gray-900/80 backdrop-blur-sm rounded-full px-3 py-1.5 shadow-lg hover:bg-gray-900 transition-colors">
          +{extra}
        </button>
      )}
      {expanded && sorted.length > MAX_SHOWN && (
        <button onClick={() => setExpanded(false)}
          className="text-[10px] font-semibold text-white/70 bg-gray-900/80 backdrop-blur-sm rounded-full px-3 py-1.5 shadow-lg hover:bg-gray-900 transition-colors">
          Show less
        </button>
      )}
    </div>
  );
}
