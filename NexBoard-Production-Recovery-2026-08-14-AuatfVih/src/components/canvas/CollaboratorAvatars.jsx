import React, { useState, useRef, useEffect } from "react";
import { Navigation } from "lucide-react";

const MAX_VISIBLE = 5; // show up to 5 avatars, then a +N overflow chip

function initialsOf(u) {
  const src = u.user_name || u.user_email || "?";
  return src.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

// A single avatar with green active glow + hover card (name/email) + click-to-snap
function Avatar({ user, size = 28, onSnap, dropdownMode = false }) {
  const [hovered, setHovered] = useState(false);
  const color = user.user_color || "#8b5cf6";
  const active = !!user.is_active;
  const away = !active && user.status === "away";

  return (
    <div
      className="relative"
      style={{ zIndex: hovered ? 60 : "auto" }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        onClick={() => onSnap?.(user)}
        className="relative rounded-full transition-all duration-200 hover:scale-110 active:scale-95 focus:outline-none"
        style={{
          width: size,
          height: size,
          padding: 2,
          background: active
            ? "linear-gradient(135deg, #22c55e, #16a34a)"
            : "transparent",
          boxShadow: active ? "0 0 0 1px rgba(34,197,94,0.4), 0 0 10px 1px rgba(34,197,94,0.55)" : "none",
        }}
        title=""
      >
        <div
          className="w-full h-full rounded-full overflow-hidden flex items-center justify-center text-white font-bold"
          style={{
            background: user.profile_picture ? "#e5e7eb" : `linear-gradient(135deg, ${color}, ${color}bb)`,
            fontSize: size * 0.4,
            border: active ? "2px solid white" : "2px solid white",
            boxShadow: active ? "none" : "0 0 0 1px rgba(0,0,0,0.06)",
          }}
        >
          {user.profile_picture
            ? <img src={user.profile_picture} alt="" className="w-full h-full object-cover rounded-full" />
            : <span>{initialsOf(user)}</span>}
        </div>
        {/* small solid status dot */}
        {(active || away) && (
          <span
            className="absolute bottom-0 right-0 rounded-full border-2 border-white"
            style={{ width: size * 0.3, height: size * 0.3, background: active ? "#22c55e" : "#f59e0b", boxShadow: active ? "0 0 6px rgba(34,197,94,0.8)" : "none" }}
          />
        )}
      </button>

      {/* Hover card */}
      {hovered && (
        <div
          className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-[70] pointer-events-none"
          style={{ animation: "avatarPop 0.14s cubic-bezier(0.34,1.56,0.64,1)" }}
        >
          <div className="bg-gray-900 text-white rounded-lg px-3 py-2 shadow-xl whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-bold">{user.user_name || "Unknown"}</p>
              <span className={`text-[9px] font-semibold flex items-center gap-1 ${active ? "text-green-400" : "text-amber-300"}`}><span className={`w-1.5 h-1.5 rounded-full inline-block ${active ? "bg-green-400" : "bg-amber-300"}`} />{active ? "active" : "away"}</span>
            </div>
            <p className="text-[10px] text-gray-300">{user.user_email}</p>
            {active && !dropdownMode && (
              <p className="text-[9px] text-purple-300 mt-1 flex items-center gap-1"><Navigation className="w-2.5 h-2.5" /> click to jump to them</p>
            )}
            <div className="absolute left-1/2 -translate-x-1/2 -top-1 w-2 h-2 bg-gray-900 rotate-45" />
          </div>
        </div>
      )}
    </div>
  );
}

export default function CollaboratorAvatars({ users, onSnap }) {
  const [showOverflow, setShowOverflow] = useState(false);
  const overflowRef = useRef(null);

  useEffect(() => {
    const onDoc = (e) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target)) setShowOverflow(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (!users || users.length === 0) return null;

  const unique = Array.from(new Map(users.map((person) => [person.user_id || person.user_email, person])).values());
  // Sort active users first so online people are always visible
  const sorted = unique.sort((a, b) => (b.is_active ? 1 : 0) - (a.is_active ? 1 : 0));
  const visible = sorted.slice(0, MAX_VISIBLE);
  const overflow = sorted.slice(MAX_VISIBLE);
  const overflowActiveCount = overflow.filter(u => u.is_active).length;

  return (
    <div className="flex items-center mr-1">
      <style>{`@keyframes avatarPop { from { opacity:0; transform:translate(-50%, -4px) scale(0.9) } to { opacity:1; transform:translate(-50%, 0) scale(1) } }`}</style>
      <div className="flex items-center -space-x-2">
        {visible.map((u) => (
          <Avatar key={u.user_id || u.user_email} user={u} onSnap={onSnap} />
        ))}

        {overflow.length > 0 && (
          <div className="relative" ref={overflowRef}>
            <button
              onClick={() => setShowOverflow(s => !s)}
              className="relative w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[11px] font-bold text-gray-600 shadow-sm hover:bg-gray-200 hover:scale-110 transition-all"
              style={{ zIndex: 1 }}
              title={`${overflow.length} more collaborator${overflow.length > 1 ? "s" : ""}`}
            >
              +{overflow.length}
              {overflowActiveCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-green-500 border-2 border-white" style={{ boxShadow: "0 0 6px rgba(34,197,94,0.8)" }} />
              )}
            </button>

            {showOverflow && (
              <div
                className="absolute right-0 top-full mt-2 bg-white rounded-2xl border border-gray-200 shadow-2xl p-3 z-[70] w-64"
                style={{ animation: "avatarPop 0.16s ease-out" }}
              >
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <p className="text-xs font-bold text-gray-700">{sorted.length} people here</p>
                  <span className="text-[10px] font-semibold text-green-600 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                    {sorted.filter(u => u.is_active).length} active
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2 max-h-52 overflow-y-auto">
                  {overflow.map((u) => (
                    <div key={u.user_id || u.user_email} className="flex justify-center">
                      <Avatar user={u} size={34} onSnap={(usr) => { onSnap?.(usr); setShowOverflow(false); }} dropdownMode />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
