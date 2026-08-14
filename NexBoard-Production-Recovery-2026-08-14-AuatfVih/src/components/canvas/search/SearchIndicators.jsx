import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { edgeIndicatorPosition } from "./searchOverlayGeometry";

// Search result indicators, rendered INSIDE the board container (absolute
// positioning, like comment indicators) so they always align with the canvas.
// Off-screen results get directional edge arrows that scale with distance and
// track panning; the current visible result gets a marker + highlight ring.

const MIN_SIZE = 26;
const MAX_SIZE = 46;
function Arrow({ cx, cy, W, H, isCurrent, onJump }) {
  const vcx = W / 2, vcy = H / 2;
  const dx = cx - vcx, dy = cy - vcy;
  const dist = Math.sqrt(dx * dx + dy * dy);

  const closeness = Math.max(0, Math.min(1, 1 - dist / 3200));
  const size = MIN_SIZE + (MAX_SIZE - MIN_SIZE) * closeness;
  const { x: ex, y: ey } = edgeIndicatorPosition({ cx, cy, width: W, height: H, size });
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

  return (
    <button
      onClick={onJump}
      onPointerDown={e => e.stopPropagation()}
      title={isCurrent ? "Current result — click to glide to it" : "Search result — click to glide to it"}
      className="absolute pointer-events-auto hover:scale-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300"
      style={{ left: ex - size / 2, top: ey - size / 2, width: size, height: size, transition: "left 0.12s linear, top 0.12s linear, width 0.15s ease, height 0.15s ease" }}
    >
      <div className="w-full h-full rounded-full flex items-center justify-center shadow-lg ring-2 ring-white"
        style={{ background: isCurrent ? "linear-gradient(135deg, #6d28d9, #4f46e5)" : "rgba(100,116,139,0.85)" }}>
        <svg viewBox="0 0 24 24" style={{ width: size * 0.5, height: size * 0.5, transform: `rotate(${angle}deg)` }}>
          <path d="M4 12h12M12 6l8 6-8 6" stroke="white" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </button>
  );
}

export default function SearchIndicators({ results, current, pan, zoom, onJump }) {
  const el = document.querySelector("[data-canvas-bg]");
  const rect = el?.getBoundingClientRect();
  if (!rect || !results.length) return null;
  const W = rect.width, H = rect.height;

  const items = results.map((o, i) => {
    const w = Math.abs(o.w || 100) * zoom;
    const h = Math.abs(o.h || 60) * zoom;
    const left = o.x * zoom + pan.x;
    const top = o.y * zoom + pan.y;
    const cx = left + w / 2, cy = top + h / 2;
    const visible = cx > 8 && cx < W - 8 && cy > 8 && cy < H - 8;
    return { o, i, left, top, w, h, cx, cy, visible };
  });

  const cur = items[current];
  const offscreenOthers = items.filter(it => !it.visible && it.i !== current).slice(0, 9);

  return createPortal(
    <div className="fixed pointer-events-none" aria-label="Off-screen search result directions" style={{ left: rect.left, top: rect.top, width: W, height: H, zIndex: 45 }}>
      {offscreenOthers.map(it => (
        <Arrow key={"arr_" + it.o.id} cx={it.cx} cy={it.cy} W={W} H={H} isCurrent={false} onJump={() => onJump(it.o, it.i)} />
      ))}
      {cur && !cur.visible && (
        <Arrow cx={cur.cx} cy={cur.cy} W={W} H={H} isCurrent onJump={() => onJump(cur.o, current)} />
      )}
      {cur && cur.visible && (
        <>
          <div className="absolute z-30 pointer-events-none rounded-xl"
            style={{
              left: cur.left - 5, top: cur.top - 5, width: cur.w + 10, height: cur.h + 10,
              border: "2.5px solid #6d28d9",
              boxShadow: "0 0 0 4px rgba(109,40,217,0.18), 0 0 24px rgba(109,40,217,0.35)",
            }} />
          <div className="absolute z-40 pointer-events-none flex flex-col items-center"
            style={{ left: cur.cx - 14, top: Math.max(4, cur.top - 34) }}>
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg ring-2 ring-white flex items-center justify-center"
              style={{ animation: "searchBounce 1.1s ease-in-out infinite" }}>
              <ChevronDown className="w-4 h-4 text-white" />
            </div>
          </div>
          <style>{`@keyframes searchBounce { 0%,100% { transform: translateY(0) } 50% { transform: translateY(5px) } }`}</style>
        </>
      )}
    </div>,
    document.body,
  );
}
