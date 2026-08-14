import React, { useState, useEffect, useRef } from "react";

// Briefly floats new meeting reactions up the right side of the screen
export default function FloatingReactions({ messages }) {
  const [floating, setFloating] = useState([]);
  const seenRef = useRef(new Set());

  useEffect(() => {
    const fresh = messages.filter(m =>
      m.kind === "reaction" &&
      !seenRef.current.has(m.id) &&
      m.created_date && (Date.now() - new Date(m.created_date).getTime()) < 8000
    );
    if (!fresh.length) return;
    fresh.forEach(m => seenRef.current.add(m.id));
    setFloating(prev => [...prev, ...fresh.map(m => ({ id: m.id, emoji: m.text, name: m.user_name, left: 10 + Math.random() * 60 }))]);
    const timer = setTimeout(() => {
      setFloating(prev => prev.filter(f => !fresh.some(m => m.id === f.id)));
    }, 2600);
    return () => clearTimeout(timer);
  }, [messages]);

  if (!floating.length) return null;

  return (
    <div className="fixed bottom-24 right-6 w-24 h-72 pointer-events-none z-[9995]">
      <style>{`@keyframes reactFloat { 0% { opacity: 0; transform: translateY(20px) scale(0.6) } 15% { opacity: 1; transform: translateY(0) scale(1.1) } 100% { opacity: 0; transform: translateY(-200px) scale(1) } }`}</style>
      {floating.map(f => (
        <div key={f.id} className="absolute bottom-0 flex flex-col items-center"
          style={{ left: f.left, animation: "reactFloat 2.5s ease-out forwards" }}>
          <span className="text-3xl">{f.emoji}</span>
          <span className="text-[8px] font-bold text-white bg-black/50 rounded-full px-1.5 py-0.5 mt-0.5">{(f.name || "").split(" ")[0]}</span>
        </div>
      ))}
    </div>
  );
}