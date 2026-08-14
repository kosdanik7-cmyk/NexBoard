import React, { useState, useEffect, useCallback, useRef } from "react";
import { Bell, AlertTriangle, Info, Check, X } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Notification bell for the canvas header. Shows the current user's in-app
// notifications (e.g. storage quota warnings) with an unread badge.
export default function NotificationBell({ user }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  /** @type {React.MutableRefObject<HTMLDivElement | null>} */
  const ref = useRef(null);
  const email = user?.email;

  const load = useCallback(() => {
    if (!email) return;
    base44.entities.Notification.filter({ user_email: email }, "-created_date", 30)
      .then((list) => setItems(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [email]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!email) return;
    const unsub = base44.entities.Notification.subscribe(() => load());
    return unsub;
  }, [email, load]);

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const unread = items.filter((n) => !n.read).length;

  const markAllRead = async () => {
    const toUpdate = items.filter((n) => !n.read);
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    await Promise.all(toUpdate.map((n) => base44.entities.Notification.update(n.id, { read: true }).catch(() => {})));
  };

  const dismiss = async (id, e) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((n) => n.id !== id));
    await base44.entities.Notification.delete(id).catch(() => {});
  };

  const iconFor = (type) =>
    type === "storage_critical" ? <AlertTriangle className="w-4 h-4 text-red-500" />
    : type === "storage_warning" ? <AlertTriangle className="w-4 h-4 text-amber-500" />
    : <Info className="w-4 h-4 text-blue-500" />;

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => { setOpen((o) => !o); if (!open) markAllRead(); }} title="Notifications"
        className={`relative p-2 rounded-lg transition-all hover:scale-110 ${open ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}>
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 bg-red-500 rounded-full text-[8px] font-bold text-white flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 bg-white rounded-xl border border-gray-200 shadow-xl w-80 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <h3 className="text-sm font-bold text-gray-800">Notifications</h3>
            {items.length > 0 && (
              <button onClick={markAllRead} className="text-[11px] text-purple-600 font-semibold flex items-center gap-1">
                <Check className="w-3 h-3" /> Mark read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="text-center text-xs text-gray-400 py-10">You're all caught up.</p>
            ) : (
              items.map((n) => (
                <div key={n.id} className={`flex items-start gap-2.5 px-4 py-3 border-b border-gray-50 ${n.read ? "" : "bg-purple-50/40"}`}>
                  <div className="mt-0.5 flex-shrink-0">{iconFor(n.type)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-800">{n.title}</p>
                    {n.message && <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{n.message}</p>}
                  </div>
                  <button onClick={(e) => dismiss(n.id, e)} className="text-gray-300 hover:text-gray-500 flex-shrink-0">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
