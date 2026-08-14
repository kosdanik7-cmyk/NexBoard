import React, { useState } from "react";
import { Link2, RefreshCw, Unlink, ArrowRight, ArrowLeft } from "lucide-react";
import { KIND_LABELS, parseLinkMeta } from "./liveLinks";

const objName = (o) => (o?.title || o?.text?.slice(0, 24) || o?.question?.slice(0, 24) || o?.type || "object");

// Small connection indicators on live-linked objects + compact relationship panel
export default function LinkBadges({ objects, links, pan, zoom, onSyncNow, onDisconnect }) {
  const [openId, setOpenId] = useState(null);
  const live = (links || []).filter(l => l.relationship_type === "live_link");
  if (!live.length) return null;

  const byId = {};
  objects.forEach(o => { byId[o.id] = o; });

  const linkMap = {};
  live.forEach(l => {
    [l.source_object_id, l.target_object_id].forEach(id => {
      if (byId[id] && byId[id].x != null) (linkMap[id] = linkMap[id] || []).push(l);
    });
  });

  return (
    <>
      {Object.entries(linkMap).map(([id, ls]) => {
        const o = byId[id];
        const sx = (o.x + Math.abs(o.w || 100)) * zoom + pan.x - 10;
        const sy = o.y * zoom + pan.y - 10;
        const open = openId === id;
        return (
          <div key={id} className="absolute z-30" style={{ left: sx, top: sy }}>
            <button
              onClick={e => { e.stopPropagation(); setOpenId(open ? null : id); }}
              onPointerDown={e => e.stopPropagation()}
              title="Linked object — click to manage"
              className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-md ring-2 ring-white hover:scale-110 transition-transform">
              <Link2 className="w-2.5 h-2.5" />
            </button>

            {open && (
              <div className="absolute top-6 right-0 w-64 bg-white border border-gray-200 rounded-2xl shadow-2xl p-2.5 space-y-2"
                onPointerDown={e => e.stopPropagation()}
                style={{ animation: "popIn 0.15s ease" }}>
                {ls.map(l => {
                  const meta = parseLinkMeta(l);
                  const isSource = l.source_object_id === id;
                  const other = byId[isSource ? l.target_object_id : l.source_object_id];
                  return (
                    <div key={l.id} className="p-2 rounded-xl bg-gray-50 border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-700">{KIND_LABELS[meta.kind] || "Live link"}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5 flex items-center gap-1">
                        {isSource ? <ArrowRight className="w-2.5 h-2.5 flex-shrink-0" /> : <ArrowLeft className="w-2.5 h-2.5 flex-shrink-0" />}
                        {isSource ? "updates" : "updated by"} <span className="font-semibold truncate">"{objName(other)}"</span>
                      </p>
                      <p className="text-[9px] text-gray-400 mt-0.5">
                        {meta.refresh === "auto" ? "Automatic refresh" : "Manual refresh"}
                        {l.updated_date ? ` · updated ${new Date(l.updated_date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}
                      </p>
                      <div className="flex gap-1.5 mt-1.5">
                        <button onClick={() => onSyncNow(l)}
                          className="flex-1 py-1 rounded-lg bg-indigo-600 text-white text-[9px] font-semibold hover:bg-indigo-700 transition-colors flex items-center justify-center gap-1">
                          <RefreshCw className="w-2.5 h-2.5" /> Sync now
                        </button>
                        <button onClick={() => { onDisconnect(l); setOpenId(null); }}
                          className="flex-1 py-1 rounded-lg border border-gray-200 text-gray-500 text-[9px] font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center gap-1">
                          <Unlink className="w-2.5 h-2.5" /> Disconnect
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}