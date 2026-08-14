import React from "react";
import { MessageCircle } from "lucide-react";

function anchorFor(comment, object) {
  const position = comment.position || {};
  if (!object) return {
    x: Number(position.worldX ?? position.lastWorldX ?? 0),
    y: Number(position.worldY ?? position.lastWorldY ?? 0),
  };
  const rawW = Number(object.w || 100), rawH = Number(object.h || 60);
  const left = Math.min(Number(object.x || 0), Number(object.x || 0) + rawW);
  const top = Math.min(Number(object.y || 0), Number(object.y || 0) + rawH);
  const width = Math.abs(rawW), height = Math.abs(rawH);
  const point = { x: left + Number(position.localX ?? 1) * width, y: top + Number(position.localY ?? 0) * height };
  const rotation = Number(object.rotation || 0) * Math.PI / 180;
  if (!rotation) return point;
  const cx = left + width / 2, cy = top + height / 2;
  const dx = point.x - cx, dy = point.y - cy;
  return { x: cx + dx * Math.cos(rotation) - dy * Math.sin(rotation), y: cy + dx * Math.sin(rotation) + dy * Math.cos(rotation) };
}

export default function CommentIndicators({ comments, objects, pan, zoom, onOpen }) {
  // Group comments by object_id
  const byObject = {};
  for (const c of comments) {
    if (c.parent_id || c.resolved) continue;
    const key = c.object_id || `canvas:${c.id}`;
    if (!byObject[key]) byObject[key] = [];
    byObject[key].push(c);
  }

  return (
    <>
      {Object.entries(byObject).map(([key, threadComments]) => {
        const first = threadComments[0];
        const obj = first.object_id ? objects.find(o => o.id === first.object_id) : null;
        const anchor = anchorFor(first, obj);
        const screenX = anchor.x * zoom + pan.x;
        const screenY = anchor.y * zoom + pan.y;
        return (
          <button
            type="button"
            key={key}
            onClick={onOpen}
            className="absolute pointer-events-auto flex items-center gap-0.5 rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-200"
            aria-label={`Open ${threadComments.length} comment ${threadComments.length === 1 ? "thread" : "threads"}`}
            style={{
              left: screenX - 10,
              top: screenY - 10,
              zIndex: 60,
              transform: "translate(0, -50%)",
            }}
          >
            <div className="flex items-center gap-0.5 bg-amber-400 text-white rounded-full px-1.5 py-0.5 shadow-md"
              style={{ fontSize: 9, fontWeight: 700, minWidth: 20, justifyContent: "center" }}>
              <MessageCircle style={{ width: 8, height: 8 }} />
              {threadComments.length > 1 ? threadComments.length : ""}
            </div>
          </button>
        );
      })}
    </>
  );
}
