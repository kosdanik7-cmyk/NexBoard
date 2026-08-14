import React, { useState, useCallback, useRef, useEffect } from "react";
import { X, ChevronLeft, ChevronRight, Play, Pause, Monitor, Crosshair, Settings, Video } from "lucide-react";

const TRAIL_MAX = 32;

// Convert ms/s/min fields to total milliseconds
function toMs(min, sec, ms) {
  return (min * 60 * 1000) + (sec * 1000) + ms;
}

export default function PresenterMode({ frames, activeFrameId, onSwitchFrame, onExit, onLaserActiveChange, onOpenMeeting, meetingActive }) {
  const [laserActive, setLaserActive] = useState(false);
  const mouseDownRef = useRef(false);
  const [mouseDown, setMouseDown] = useState(false);
  const [trail, setTrail] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Duration broken into min / sec / ms
  const [durMin, setDurMin] = useState(0);
  const [durSec, setDurSec] = useState(4);
  const [durMs, setDurMs] = useState(0);

  const trailRef = useRef([]);
  const trailTimerRef = useRef(null);
  const playTimerRef = useRef(null);
  const currentIdxRef = useRef(0); // track in ref for interval closure

  const frameIds = frames.map(f => f.id);
  const currentIdx = frameIds.indexOf(activeFrameId);

  // Keep ref in sync
  useEffect(() => { currentIdxRef.current = currentIdx; }, [currentIdx]);

  const goTo = useCallback((idx) => {
    if (idx < 0 || idx >= frames.length) return;
    onSwitchFrame(frames[idx].id);
  }, [frames, onSwitchFrame]);

  const goNext = useCallback(() => goTo(currentIdxRef.current + 1), [goTo]);
  const goPrev = useCallback(() => goTo(currentIdxRef.current - 1), [goTo]);

  const totalMs = toMs(durMin, durSec, durMs);

  // Autoplay — uses ref for idx to avoid stale closure, loops correctly
  const startPlay = useCallback(() => {
    setIsPlaying(true);
    playTimerRef.current = setInterval(() => {
      const nextIdx = (currentIdxRef.current + 1) % frames.length;
      currentIdxRef.current = nextIdx;
      onSwitchFrame(frames[nextIdx].id);
    }, Math.max(100, totalMs));
  }, [frames, onSwitchFrame, totalMs]);

  const stopPlay = useCallback(() => {
    setIsPlaying(false);
    clearInterval(playTimerRef.current);
  }, []);

  const exitPresenter = useCallback(() => {
    stopPlay();
    setLaserActive(false);
    onExit?.();
  }, [onExit, stopPlay]);

  useEffect(() => () => {
    clearInterval(playTimerRef.current);
    clearTimeout(trailTimerRef.current);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      const allowed = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Escape", "l", "L", " "];
      if (!allowed.includes(e.key)) { e.stopPropagation(); return; }
      e.preventDefault(); e.stopPropagation();
      if (e.key === "ArrowRight" || e.key === "ArrowDown") goNext();
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") goPrev();
      if (e.key === "Escape") exitPresenter();
      if (e.key === "l" || e.key === "L") setLaserActive(a => !a);
      if (e.key === " ") { isPlaying ? stopPlay() : startPlay(); }
    };
    window.addEventListener("keydown", handler, { capture: true });
    return () => window.removeEventListener("keydown", handler, { capture: true });
  }, [goNext, goPrev, exitPresenter, isPlaying, startPlay, stopPlay]);

  useEffect(() => { onLaserActiveChange?.(laserActive); }, [laserActive, onLaserActiveChange]);

  // Laser trail
  useEffect(() => {
    if (!laserActive) { trailRef.current = []; setTrail([]); mouseDownRef.current = false; setMouseDown(false); return; }
    const onMove = (e) => {
      if (e.target?.closest?.("[data-presenter-ui]")) return;
      if (!mouseDownRef.current) return;
      e.preventDefault(); e.stopPropagation();
      trailRef.current = [...trailRef.current.slice(-(TRAIL_MAX - 1)), { x: e.clientX, y: e.clientY }];
      setTrail([...trailRef.current]);
    };
    const onDown = (e) => {
      if (e.target?.closest?.("[data-presenter-ui]")) return;
      e.preventDefault(); e.stopPropagation();
      mouseDownRef.current = true; setMouseDown(true);
      trailRef.current = [{ x: e.clientX, y: e.clientY }];
      setTrail([...trailRef.current]);
    };
    const onUp = (e) => {
      if (e.target?.closest?.("[data-presenter-ui]")) return;
      e.stopPropagation();
      mouseDownRef.current = false; setMouseDown(false);
      const fadeOut = () => {
        if (!trailRef.current.length) return;
        trailRef.current = trailRef.current.slice(1);
        setTrail([...trailRef.current]);
        if (trailRef.current.length) trailTimerRef.current = setTimeout(fadeOut, 60 / TRAIL_MAX);
      };
      trailTimerRef.current = setTimeout(fadeOut, 100);
    };
    window.addEventListener("pointermove", onMove, { capture: true });
    window.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointerup", onUp, { capture: true });
    return () => {
      window.removeEventListener("pointermove", onMove, { capture: true });
      window.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointerup", onUp, { capture: true });
    };
  }, [laserActive]);

  const trailPath = trail.length >= 2
    ? trail.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ")
    : null;

  // Duration display for bar
  const durationLabel = totalMs < 1000
    ? `${totalMs}ms`
    : totalMs < 60000
      ? `${(totalMs / 1000).toFixed(totalMs % 1000 === 0 ? 0 : 1)}s`
      : `${durMin}m ${durSec}s`;

  return (
    <>
      {laserActive && trailPath && (
        <svg className="fixed inset-0 pointer-events-none z-[9990]" style={{ width: "100vw", height: "100vh" }}>
          <defs>
            <filter id="laser-glow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          <path d={trailPath} fill="none" stroke="rgba(255,60,60,0.3)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" filter="url(#laser-glow)" />
          <path d={trailPath} fill="none" stroke="rgba(255,80,80,0.85)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d={trailPath} fill="none" stroke="rgba(255,220,220,0.9)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {laserActive && mouseDown && trail.length > 0 && (
        <div className="fixed pointer-events-none z-[9991]" style={{ left: trail[trail.length-1].x - 8, top: trail[trail.length-1].y - 8, width: 16, height: 16 }}>
          <div className="absolute inset-0 rounded-full bg-red-500 opacity-30" style={{ transform: "scale(2.5)", animation: "laserPulse 0.8s ease infinite" }} />
          <div className="absolute inset-1 rounded-full bg-red-500 shadow-lg shadow-red-500/60" />
          <div className="absolute inset-2.5 rounded-full bg-white opacity-90" />
          <style>{`@keyframes laserPulse{0%,100%{opacity:0.3;transform:scale(2.5)}50%{opacity:0.1;transform:scale(3.5)}}`}</style>
        </div>
      )}
      {laserActive && <style>{`*{cursor:crosshair!important}`}</style>}

      {/* Settings panel */}
      {showSettings && (
        <div data-presenter-ui="true" className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9992] bg-gray-900/95 backdrop-blur-md rounded-2xl border border-white/10 p-5 w-72"
          style={{ animation: "slideUp 0.18s ease" }}>
          <p className="text-white text-xs font-bold mb-4">Slide Duration</p>
          <div className="grid grid-cols-3 gap-3">
            {/* Minutes */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-white/50 text-[10px] font-semibold uppercase tracking-wider">Min</span>
              <input
                type="number" min="0" max="59" value={durMin}
                onChange={e => setDurMin(Math.min(59, Math.max(0, parseInt(e.target.value) || 0)))}
                className="w-full bg-white/10 text-white text-center text-sm font-bold rounded-lg py-2 px-1 border border-white/20 focus:outline-none focus:border-purple-400"
              />
              <div className="flex gap-1">
                <button onClick={() => setDurMin(m => Math.max(0, m - 1))} className="flex-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded py-0.5">−</button>
                <button onClick={() => setDurMin(m => Math.min(59, m + 1))} className="flex-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded py-0.5">+</button>
              </div>
            </div>
            {/* Seconds */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-white/50 text-[10px] font-semibold uppercase tracking-wider">Sec</span>
              <input
                type="number" min="0" max="59" value={durSec}
                onChange={e => setDurSec(Math.min(59, Math.max(0, parseInt(e.target.value) || 0)))}
                className="w-full bg-white/10 text-white text-center text-sm font-bold rounded-lg py-2 px-1 border border-white/20 focus:outline-none focus:border-purple-400"
              />
              <div className="flex gap-1">
                <button onClick={() => setDurSec(s => Math.max(0, s - 1))} className="flex-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded py-0.5">−</button>
                <button onClick={() => setDurSec(s => Math.min(59, s + 1))} className="flex-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded py-0.5">+</button>
              </div>
            </div>
            {/* Milliseconds */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-white/50 text-[10px] font-semibold uppercase tracking-wider">Ms</span>
              <input
                type="number" min="0" max="999" step="50" value={durMs}
                onChange={e => setDurMs(Math.min(999, Math.max(0, parseInt(e.target.value) || 0)))}
                className="w-full bg-white/10 text-white text-center text-sm font-bold rounded-lg py-2 px-1 border border-white/20 focus:outline-none focus:border-purple-400"
              />
              <div className="flex gap-1">
                <button onClick={() => setDurMs(m => Math.max(0, m - 100))} className="flex-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded py-0.5">−</button>
                <button onClick={() => setDurMs(m => Math.min(999, m + 100))} className="flex-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded py-0.5">+</button>
              </div>
            </div>
          </div>
          <p className="text-white/40 text-[10px] text-center mt-3">Total: {durationLabel} per slide</p>
        </div>
      )}

      {/* Presenter bar */}
      <div data-presenter-ui="true" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9993]" style={{ animation: "slideUp 0.2s ease" }}>
        <style>{`@keyframes slideUp{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}`}</style>
        <div className="bg-gray-900/95 backdrop-blur-md rounded-2xl border border-white/10 flex items-center gap-1 px-3 py-2">
          <button onClick={exitPresenter}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-all mr-1">
            <X className="w-3.5 h-3.5" /> Exit
          </button>
          <div className="w-px h-5 bg-white/20 mx-1" />

          <button onClick={goPrev} disabled={currentIdx <= 0}
            className="p-2 rounded-lg hover:bg-white/10 text-white disabled:text-white/30 transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-white text-xs font-mono w-20 text-center">
            {frames.length === 0 ? "No frames" : `${currentIdx + 1} / ${frames.length}`}
          </span>
          <button onClick={goNext} disabled={currentIdx >= frames.length - 1}
            className="p-2 rounded-lg hover:bg-white/10 text-white disabled:text-white/30 transition-colors">
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-white/20 mx-1" />
          <button onClick={isPlaying ? stopPlay : startPlay} disabled={frames.length < 2}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-30 ${isPlaying ? "bg-red-500/70 hover:bg-red-500 text-white" : "hover:bg-white/10 text-white/80"}`}>
            {isPlaying ? <><Pause className="w-3.5 h-3.5" /> Stop</> : <><Play className="w-3.5 h-3.5" /> Play ({durationLabel})</>}
          </button>

          <button onClick={() => setShowSettings(s => !s)}
            className={`p-2 rounded-lg transition-all ${showSettings ? "bg-white/20 text-white" : "hover:bg-white/10 text-white/60"}`}
            title="Playback settings">
            <Settings className="w-3.5 h-3.5" />
          </button>

          {onOpenMeeting && (
            <>
              <div className="w-px h-5 bg-white/20 mx-1" />
              <button onClick={onOpenMeeting}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${meetingActive ? "bg-green-500/80 hover:bg-green-500 text-white" : "hover:bg-white/10 text-white/80"}`}
                title="Open the meeting section — chat, Q&A, notes, participants">
                <Video className="w-3.5 h-3.5" />
                {meetingActive ? <>Meeting <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /></> : "Meeting"}
              </button>
            </>
          )}
          <div className="w-px h-5 bg-white/20 mx-1" />
          <button onClick={() => setLaserActive(a => !a)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${laserActive ? "bg-red-500 text-white" : "hover:bg-white/10 text-white/80"}`}
            title="Laser pointer (L)">
            <Crosshair className="w-3.5 h-3.5" />
            {laserActive ? "Laser On" : "Laser (L)"}
          </button>
        </div>
      </div>

      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9993] bg-gray-900/90 text-white text-xs font-bold px-4 py-1.5 rounded-full flex items-center gap-2 pointer-events-none backdrop-blur-sm">
        <Monitor className="w-3 h-3 text-purple-400" /> Presenter Mode · ← → to navigate
        {laserActive && <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse ml-1" />}
      </div>
    </>
  );
}
