import React, { memo, useEffect, useRef } from "react";

/** @param {{user: any, zoom: number, pan: {x: number, y: number}}} props */
function LiveCursorComponent({ user, zoom, pan }) {
  const elementRef = useRef(null);
  const targetRef = useRef({ x: user.cursor_x * zoom + pan.x, y: user.cursor_y * zoom + pan.y });
  const currentRef = useRef({ ...targetRef.current });
  const rafRef = useRef(null);
  const color = user.user_color || "#8b5cf6";
  const name = user.user_name || user.user_email?.split("@")[0] || "User";

  useEffect(() => {
    targetRef.current = { x: user.cursor_x * zoom + pan.x, y: user.cursor_y * zoom + pan.y };
    if (rafRef.current) return;
    const tick = () => {
      const current = currentRef.current;
      const target = targetRef.current;
      const dx = target.x - current.x;
      const dy = target.y - current.y;
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        currentRef.current = target;
        if (elementRef.current) elementRef.current.style.transform = `translate3d(${target.x}px,${target.y}px,0)`;
        rafRef.current = null;
        return;
      }
      currentRef.current = { x: current.x + dx * 0.35, y: current.y + dy * 0.35 };
      if (elementRef.current) elementRef.current.style.transform = `translate3d(${currentRef.current.x}px,${currentRef.current.y}px,0)`;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [user.cursor_x, user.cursor_y, zoom, pan.x, pan.y]);

  return (
    <div ref={elementRef} className="absolute left-0 top-0 pointer-events-none z-50" style={{ transform: `translate3d(${currentRef.current.x}px,${currentRef.current.y}px,0)`, willChange: "transform" }}>
      <svg width="20" height="24" viewBox="0 0 20 24">
        <path d="M3 2 L18 11 L11 13 L8.5 20 Z" fill={color} stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <div className="absolute left-5 top-0 px-2 py-0.5 rounded-full text-white font-semibold whitespace-nowrap" style={{ background: color, fontSize: 11, lineHeight: "18px" }}>{name}</div>
    </div>
  );
}

const LiveCursor = memo(LiveCursorComponent);

/** @param {{users: any[], zoom: number, pan: {x: number, y: number}, currentUserId?: string}} props */
function PresenceCursors({ users, zoom, pan, currentUserId }) {
  if (!users?.length) return null;
  return users.map((user) => user.user_id !== currentUserId && user.cursor_x != null && user.cursor_y != null
    ? <LiveCursor key={user.user_id || user.user_email} user={user} zoom={zoom} pan={pan} />
    : null);
}

export default memo(PresenceCursors);
