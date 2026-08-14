import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Play, Pause, RotateCcw, Check, Flag, Plus } from "lucide-react";

function pad2(n) { return String(Math.floor(Math.abs(n))).padStart(2, "0"); }
function formatCountdown(totalMs) {
  if (totalMs <= 0) return "00:00:00";
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}
function formatStopwatch(totalMs) {
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = Math.floor((totalMs % 1000) / 10);
  if (h > 0) return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad2(ms)}`;
  return `${pad2(m)}:${pad2(s)}.${pad2(ms)}`;
}

function TimerWidget({ object, onUpdate }) {
  const mode = object.mode || "countdown"; // "countdown" | "stopwatch"
  const targetMs = ((object.hours || 0) * 3600 + (object.minutes || 0) * 60 + (object.seconds || 0)) * 1000;
  const running = object.running || false;
  const elapsedMs = object.elapsedMs || 0;
  const laps = object.laps || [];
  const [settingTime, setSettingTime] = useState(false);
  const [tempH, setTempH] = useState(object.hours || 0);
  const [tempM, setTempM] = useState(object.minutes ?? 0);
  const [tempS, setTempS] = useState(object.seconds || 0);
  const [justFinished, setJustFinished] = useState(false);

  // Time-based tick: we store the wall-clock start time and compute elapsed
  // from Date.now() on every frame — completely immune to frame rate fluctuations.
  const rafRef = useRef(null);
  const startedAtRef = useRef(null);   // wall-clock ms when "running" last became true
  const baseElapsedRef = useRef(0);    // elapsedMs snapshot at that moment

  // Local display state updated every frame (does NOT write to canvas on every frame)
  const [displayMs, setDisplayMs] = useState(elapsedMs);

  useEffect(() => {
    if (running) {
      startedAtRef.current = Date.now();
      baseElapsedRef.current = elapsedMs;

      const tick = () => {
        const wallDelta = Date.now() - startedAtRef.current;
        const newElapsed = baseElapsedRef.current + wallDelta;

        if (mode === "countdown" && newElapsed >= targetMs) {
          setDisplayMs(targetMs);
          onUpdate({ elapsedMs: targetMs, running: false });
          setJustFinished(true);
          setTimeout(() => setJustFinished(false), 2200);
          return; // stop RAF loop
        }

        setDisplayMs(newElapsed);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(rafRef.current);
      setDisplayMs(elapsedMs); // sync display when paused/reset
    }
    return () => cancelAnimationFrame(rafRef.current);
   
  }, [running, elapsedMs]);

  // Use local displayMs for all rendering so the UI is driven by RAF, not React batching
  const display = mode === "countdown" ? Math.max(0, targetMs - displayMs) : displayMs;
  // progress: 1 = full arc, 0 = empty. Driven by displayMs for smooth, time-accurate animation.
  const progress = mode === "countdown"
    ? (targetMs > 0 ? Math.max(0, 1 - displayMs / targetMs) : 0)
    : Math.min(displayMs / Math.max(targetMs, 3600000), 1);
  const finished = mode === "countdown" && displayMs >= targetMs && targetMs > 0;

  const circumference = 2 * Math.PI * 52;
  // dashOffset: full (0) → empty (circumference) as timer counts down
  const dashOffset = circumference * (1 - progress);

  const toggleRun = () => {
    if (finished) { onUpdate({ running: true, elapsedMs: 0 }); return; }
    onUpdate({ running: !running });
  };
  const reset = () => onUpdate({ running: false, elapsedMs: 0, laps: [] });
  const addLap = () => {
    if (!running && mode !== "stopwatch") return;
    onUpdate({ laps: [...laps, { time: display, label: `Lap ${laps.length + 1}` }] });
  };

  const applyTime = () => {
    // Validate: if hours=0 and minutes=0, seconds must be >= 1
    if (tempH === 0 && tempM === 0 && tempS < 1) {
      alert("Please set at least 1 second when hours and minutes are both 0.");
      return;
    }
    onUpdate({ hours: tempH, minutes: tempM, seconds: tempS, running: false, elapsedMs: 0 });
    setSettingTime(false);
  };

  const strokeColor = finished ? "#22c55e" : running ? "#7c3aed" : "#94a3b8";

  return (
    <div className="flex flex-col items-center h-full overflow-hidden" onMouseDown={e => e.stopPropagation()}>
      {/* Mode selector */}
      <div className="flex gap-1 mt-3 mb-2">
        {["countdown", "stopwatch"].map(m => (
          <button key={m} onClick={() => onUpdate({ mode: m, running: false, elapsedMs: 0, laps: [] })}
            className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${mode === m ? "bg-purple-600 text-white shadow" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
            {m === "countdown" ? "Timer" : "Stopwatch"}
          </button>
        ))}
      </div>

      {/* Clock face */}
      <div className="relative flex items-center justify-center my-2 cursor-pointer" onClick={() => mode === "countdown" && !running && setSettingTime(!settingTime)}>
        <svg width="120" height="120" style={{ filter: running ? "drop-shadow(0 0 8px rgba(124,58,237,0.4))" : "none", transition: "filter 0.3s" }}>
          {/* Track */}
          <circle cx="60" cy="60" r="52" fill="none" stroke="#f1f5f9" strokeWidth="7" />
          {/* Progress arc - starts at top (−90°), fills clockwise, shrinks as timer counts down */}
          <circle cx="60" cy="60" r="52" fill="none"
            stroke={justFinished ? "#22c55e" : strokeColor} strokeWidth="7" strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 60 60)"
            style={{ transition: running ? "none" : "stroke-dashoffset 0.35s ease, stroke 0.3s" }}
          />
          {/* Finish burst rings */}
          {justFinished && (
            <>
              <circle cx="60" cy="60" r="52" fill="none" stroke="#22c55e" strokeWidth="3" opacity="0.5" style={{ animation: "timerBurst 0.7s ease-out forwards" }} />
              <circle cx="60" cy="60" r="40" fill="none" stroke="#22c55e" strokeWidth="2" opacity="0.3" style={{ animation: "timerBurst 0.9s ease-out 0.1s forwards" }} />
            </>
          )}
        </svg>
        <style>{`
          @keyframes timerBurst {
            from { r: 20; opacity: 0.8; }
            to { r: 70; opacity: 0; }
          }
          @keyframes timerFinishBounce {
            0% { transform: scale(1); }
            30% { transform: scale(1.25); }
            60% { transform: scale(0.92); }
            80% { transform: scale(1.08); }
            100% { transform: scale(1); }
          }
        `}</style>
        <div className="absolute flex flex-col items-center" style={justFinished ? { animation: "timerFinishBounce 0.7s cubic-bezier(0.34,1.56,0.64,1)" } : {}}>
          <span className={`font-black font-mono tabular-nums tracking-tight ${mode === "stopwatch" ? "text-base" : "text-xl"}`}
            style={{ color: justFinished ? "#22c55e" : finished ? "#22c55e" : "#1e293b", transition: "color 0.3s" }}>
            {mode === "stopwatch" ? formatStopwatch(display) : formatCountdown(display)}
          </span>
          {mode === "countdown" && !running && !finished && (
            <span className="text-[9px] text-gray-400 mt-0.5">tap to set time</span>
          )}
          {(finished || justFinished) && <span className="text-[10px] text-green-600 font-bold mt-0.5" style={{ animation: "popIn 0.2s ease-out" }}>Done</span>}
        </div>
      </div>

      {/* Time picker for countdown */}
      {settingTime && mode === "countdown" && (
        <div className="flex items-center gap-1 mb-2 bg-gray-50 rounded-xl px-3 py-2 border border-gray-200">
          {[{ label: "h", val: tempH, set: setTempH, max: 23 }, { label: "m", val: tempM, set: setTempM, max: 59 }, { label: "s", val: tempS, set: setTempS, max: 59 }].map(({ label, val, set, max }, i) => (
            <React.Fragment key={label}>
              {i > 0 && <span className="text-gray-400 font-bold text-sm">:</span>}
              <div className="flex flex-col items-center">
                <button onClick={() => set(v => Math.min(max, v + 1))} className="text-gray-400 hover:text-purple-600 text-base leading-none">▲</button>
                <input type="number" value={val} min={0} max={max}
                  onChange={e => set(Math.max(0, Math.min(max, Number(e.target.value))))}
                  className="w-8 text-center text-sm font-bold text-gray-800 outline-none bg-transparent" />
                <button onClick={() => set(v => Math.max(0, v - 1))} className="text-gray-400 hover:text-purple-600 text-base leading-none">▼</button>
                <span className="text-[8px] text-gray-400">{label}</span>
              </div>
            </React.Fragment>
          ))}
          <button onClick={applyTime} className="ml-2 px-2 py-1.5 rounded-lg bg-purple-600 text-white text-[10px] font-bold hover:bg-purple-700 transition-colors">Set</button>
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center gap-2 mb-2">
        <button onClick={toggleRun}
          className="w-10 h-10 rounded-full flex items-center justify-center text-white transition-all hover:scale-110 active:scale-95 shadow-md"
          style={{ background: running ? "linear-gradient(135deg,#ef4444,#dc2626)" : "linear-gradient(135deg,#7c3aed,#1e3a5f)" }}>
          {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>
        <button onClick={reset}
          className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition-all hover:scale-110">
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        {mode === "stopwatch" && (
          <button onClick={addLap} disabled={!running}
            className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-500 hover:bg-indigo-100 transition-all disabled:opacity-40 hover:scale-110">
            <Flag className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Laps */}
      {laps.length > 0 && (
        <div className="w-full px-3 flex-1 overflow-y-auto" style={{ maxHeight: 120 }}>
          <div className="border-t border-gray-100 pt-1">
            {[...laps].reverse().map((lap, i) => (
              <div key={i} className="flex items-center justify-between py-0.5 text-[10px] border-b border-gray-50">
                <span className="text-gray-400 font-medium">{lap.label}</span>
                <span className="font-mono font-bold text-gray-700">{formatStopwatch(lap.time)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PollWidget({ object, onUpdate }) {
  const question = object.question || "What do you think?";
  // Always read options live from `object` so real-time updates from other collaborators render instantly
  const options = object.options || [{ id: "o1", text: "Option A", votes: 0 }, { id: "o2", text: "Option B", votes: 0 }];
  const closed = object.closed || false;
  const userVotes = object.userVotes || {}; // Track who voted for what
  const [currentUser] = useState(() => `user_${Date.now()}_${Math.random()}`); // Simple user ID
  const totalVotes = options.reduce((s, o) => s + (o.votes || 0), 0);
  const currentUserVote = Object.entries(userVotes).find(([_, v]) => v === currentUser)?.[0];

  const vote = (id) => {
    if (closed) return;
    const newUserVotes = { ...userVotes };
    
    // Toggle: clicking same option deselects it
    if (currentUserVote === id) {
      const optIdx = options.findIndex(o => o.id === id);
      newUserVotes[id] = null;
      onUpdate({
        options: options.map((o, i) => i === optIdx ? { ...o, votes: Math.max(0, (o.votes || 0) - 1) } : o),
        userVotes: newUserVotes,
        __immediate: true
      });
    } else {
      // New vote or switching vote
      if (currentUserVote) {
        const oldOptIdx = options.findIndex(o => o.id === currentUserVote);
        options[oldOptIdx].votes = Math.max(0, (options[oldOptIdx].votes || 0) - 1);
        newUserVotes[currentUserVote] = null;
      }
      newUserVotes[id] = currentUser;
      onUpdate({
        options: options.map(o => o.id === id ? { ...o, votes: (o.votes || 0) + 1 } : o),
        userVotes: newUserVotes,
        __immediate: true
      });
    }
  };
  const addOption = () => onUpdate({ options: [...options, { id: Date.now().toString(), text: `Option ${options.length + 1}`, votes: 0 }] });
  const removeOption = (id) => onUpdate({ options: options.filter(o => o.id !== id) });
  const updateText = (id, text) => onUpdate({ options: options.map(o => o.id === id ? { ...o, text } : o) });

  return (
    <div className="flex flex-col h-full p-3 gap-2" onMouseDown={e => e.stopPropagation()}>
      <input value={question} onChange={e => onUpdate({ question: e.target.value })}
        className="text-sm font-bold text-gray-800 outline-none bg-transparent border-b-2 border-purple-100 pb-1 focus:border-purple-400 transition-colors" placeholder="Poll question..." />
      <div className="flex-1 space-y-1.5 overflow-y-auto">
         {options.map(opt => {
           const pct = totalVotes > 0 ? (opt.votes / totalVotes) * 100 : 0;
           const isCurrentUserVote = currentUserVote === opt.id;
           return (
             <div key={opt.id} className={`relative rounded-xl border-2 overflow-hidden transition-all cursor-pointer ${isCurrentUserVote ? "border-purple-400" : closed ? "border-gray-100" : "border-gray-200 hover:border-purple-300"}`}
               onClick={() => !closed && vote(opt.id)}>
               <div className="absolute inset-y-0 left-0 transition-all duration-700 rounded-xl"
                 style={{ width: `${pct}%`, background: isCurrentUserVote ? "#7c3aed22" : "#f8fafc" }} />
               <div className="relative flex items-center gap-2 px-3 py-2">
                 {!closed ? (
                   <>
                     <div className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 transition-colors ${isCurrentUserVote ? "border-purple-500 bg-purple-500" : "border-gray-300"}`} />
                     <input value={opt.text} onChange={e => { e.stopPropagation(); updateText(opt.id, e.target.value); }}
                       onClick={e => e.stopPropagation()}
                       className="flex-1 text-xs text-gray-700 outline-none bg-transparent" />
                     <button onClick={e => { e.stopPropagation(); removeOption(opt.id); }} className="text-gray-300 hover:text-red-400">
                       <X className="w-3 h-3" />
                     </button>
                   </>
                 ) : (
                   <>
                     {isCurrentUserVote ? <Check className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" /> : <div className="w-3.5 h-3.5 rounded-full border-2 border-gray-200 flex-shrink-0" />}
                     <span className="flex-1 text-xs font-medium text-gray-700">{opt.text}</span>
                     <span className="text-[10px] font-bold text-gray-400">{Math.round(pct)}%</span>
                   </>
                 )}
               </div>
             </div>
           );
         })}
       </div>
       <div className="flex items-center justify-between flex-shrink-0">
         <span className="text-[10px] text-gray-400 font-medium">{totalVotes} vote{totalVotes !== 1 ? "s" : ""}</span>
         <div className="flex gap-1.5">
           {!closed && (
             <button onClick={addOption}
               className="flex items-center gap-1 text-[10px] text-purple-600 hover:text-purple-800 font-semibold bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-lg transition-colors">
               <Plus className="w-2.5 h-2.5" /> option
             </button>
           )}
           <button onClick={() => { onUpdate({ closed: !closed }); }}
             className={`text-[10px] font-semibold px-2.5 py-1 rounded-lg transition-all ${closed ? "bg-gray-100 text-gray-600 hover:bg-gray-200" : "bg-red-50 text-red-500 hover:bg-red-100"}`}>
             {closed ? "Reopen" : "Close"}
           </button>
         </div>
       </div>
    </div>
  );
}

export default function WidgetObject({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  const widgetType = object.widgetType || "timer";
  const w = object.w || (widgetType === "poll" ? 280 : 260);
  const h = object.h || (widgetType === "poll" ? 280 : 320);

  const handleDrag = useCallback((e) => {
    if (locked) return;
    e.stopPropagation(); e.preventDefault(); onSelect(); onDragStart?.();
    let lx = e.clientX, ly = e.clientY, cx = object.x, cy = object.y;
    const mv = e2 => { cx += (e2.clientX - lx) / zoom; cy += (e2.clientY - ly) / zoom; lx = e2.clientX; ly = e2.clientY; onUpdate({ x: cx, y: cy }); };
    const up = () => { onDragEnd?.(); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }, [locked, zoom, object.x, object.y, onUpdate, onSelect, onDragStart, onDragEnd]);



  const HEADER_GRAD = { timer: "linear-gradient(135deg,#1e3a5f,#7c3aed)", poll: "linear-gradient(135deg,#7c3aed,#ec4899)" };

  return (
    <div data-canvas-obj="true"
      style={{
        position: "absolute", left: object.x, top: object.y, width: w, height: h,
        outline: selected ? "2px solid #7c3aed" : hovered ? "1.5px solid #a78bfa" : "none",
        outlineOffset: 2, borderRadius: 16,
        boxShadow: selected ? "0 0 0 4px #7c3aed18, 0 12px 40px rgba(0,0,0,0.15)" : "0 4px 20px rgba(0,0,0,0.1)",
        background: "#fff", overflow: "hidden", zIndex: selected ? 10 : 2, display: "flex", flexDirection: "column",
        transition: "box-shadow 0.15s",
      }}
      onClick={e => { e.stopPropagation(); onSelect(); }}
    >
      <div onPointerDown={handleDrag}
         className="flex items-center justify-between px-3 flex-shrink-0"
         style={{ height: 34, background: HEADER_GRAD[widgetType] || HEADER_GRAD.timer, cursor: locked ? "default" : "grab" }}>
         <span className="text-xs font-bold text-white tracking-wide truncate max-w-[170px]">{object.title || (widgetType === "timer" ? "Timer / Stopwatch" : "Poll")}</span>
        {!locked && (
          <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onDelete(); }}
            className="p-0.5 rounded text-white/60 hover:text-white transition-colors">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="flex-1 overflow-hidden">
        {widgetType === "timer" && <TimerWidget object={object} onUpdate={onUpdate} />}
        {widgetType === "poll" && <PollWidget object={object} onUpdate={onUpdate} />}
      </div>
    </div>
  );
}
