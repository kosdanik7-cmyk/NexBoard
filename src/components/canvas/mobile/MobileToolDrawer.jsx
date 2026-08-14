import React, { useEffect, useRef, useState } from "react";
import { X, Search } from "lucide-react";

// Full-height bottom sheet listing every remaining board tool, with search so
// nothing is unreachable on a phone.
export default function MobileToolDrawer({ actions = [], onClose }) {
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState(() => JSON.parse(localStorage.getItem("nexboard_mobile_favorite_tools") || "[]"));
  const [recent, setRecent] = useState(() => JSON.parse(localStorage.getItem("nexboard_mobile_recent_tools") || "[]"));
  const searchRef = useRef(null);
  const visible = actions.filter((a) => a.label.toLowerCase().includes(query.toLowerCase()));
  const ordered = [...visible].sort((left, right) => Number(favorites.includes(right.label)) - Number(favorites.includes(left.label)) || Number(recent.includes(right.label)) - Number(recent.includes(left.label)));
  const groups = [...new Set(ordered.map((a) => a.group))];
  const run = (action) => {
    action.onSelect();
    const nextRecent = [action.label, ...recent.filter((label) => label !== action.label)].slice(0, 8);
    setRecent(nextRecent); localStorage.setItem("nexboard_mobile_recent_tools", JSON.stringify(nextRecent)); onClose();
  };
  const toggleFavorite = (event, label) => { event.stopPropagation(); const next = favorites.includes(label) ? favorites.filter((item) => item !== label) : [...favorites, label]; setFavorites(next); localStorage.setItem("nexboard_mobile_favorite_tools", JSON.stringify(next)); };

  useEffect(() => {
    searchRef.current?.focus();
    const onKeyDown = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Canvas tools"
        className="w-full max-h-[80vh] bg-white rounded-t-3xl flex flex-col"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 p-3 border-b border-gray-100">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools"
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-200"
            />
          </div>
          <button onClick={onClose} aria-label="Close tools" className="p-2 rounded-xl hover:bg-gray-100 text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-3 space-y-4">
          {groups.map((group) => (
            <div key={group}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">{group}</p>
              <div className="grid grid-cols-3 gap-2">
                {ordered.filter((a) => a.group === group).map((action) => (
                  <button
                    key={action.label}
                    onClick={() => run(action)}
                    className="relative flex flex-col items-center justify-center h-20 rounded-2xl border border-gray-200 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <span role="button" aria-label={`${favorites.includes(action.label) ? "Remove" : "Add"} ${action.label} favourite`} onClick={(event) => toggleFavorite(event, action.label)} className={`absolute right-2 top-1 text-base ${favorites.includes(action.label) ? "text-amber-500" : "text-gray-300"}`}>★</span>
                    <action.Icon className="w-5 h-5 mb-1 text-purple-600" />
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!visible.length && <p className="text-sm text-gray-400 text-center py-8">No tools match “{query}”.</p>}
        </div>
      </div>
    </div>
  );
}
