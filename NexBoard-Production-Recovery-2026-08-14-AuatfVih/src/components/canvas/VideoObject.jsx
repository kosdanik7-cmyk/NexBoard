import React, { useRef, useState, useEffect, useCallback } from "react";
import { X, Play, Pause, VolumeX, Volume2, Maximize2, Minimize2, GripHorizontal } from "lucide-react";

function formatTime(secs) {
  if (!secs || isNaN(secs)) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function VideoObject({ object, selected, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [speed, setSpeed] = useState(1);

  // Drag via the top grip bar
  const handleGripPointerDown = useCallback((e) => {
    if (locked || e.button === 2) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    onDragStart?.();

    const startX = e.clientX, startY = e.clientY;
    const originX = object.x, originY = object.y;
    const node = e.currentTarget;
    node.setPointerCapture?.(e.pointerId);

    const onMove = (mv) => {
      if (mv.pointerId !== e.pointerId) return;
      onUpdate({ x: originX + (mv.clientX - startX) / zoom, y: originY + (mv.clientY - startY) / zoom });
    };
    const onUp = (up) => {
      if (up.pointerId !== e.pointerId) return;
      onDragEnd?.();
      node.releasePointerCapture?.(e.pointerId);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
    };
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
  }, [locked, object.x, object.y, zoom, onSelect, onDragStart, onDragEnd, onUpdate]);

  const togglePlay = (e) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    if (playing) { videoRef.current.pause(); setPlaying(false); }
    else { videoRef.current.play().catch(() => {}); setPlaying(true); }
  };

  const toggleMute = (e) => {
    e.stopPropagation();
    const next = !muted;
    if (videoRef.current) videoRef.current.muted = next;
    setMuted(next);
  };

  const handleVolumeChange = (e) => {
    e.stopPropagation();
    const v = parseFloat(e.target.value);
    setVolume(v);
    if (videoRef.current) { videoRef.current.volume = v; videoRef.current.muted = v === 0; }
    setMuted(v === 0);
  };

  const handleSeek = (e) => {
    e.stopPropagation();
    const t = parseFloat(e.target.value);
    if (videoRef.current) videoRef.current.currentTime = t;
    setCurrentTime(t);
  };

  const handleSpeedChange = (e) => {
    e.stopPropagation();
    const s = parseFloat(e.target.value);
    setSpeed(s);
    if (videoRef.current) videoRef.current.playbackRate = s;
  };

  const toggleFullscreen = (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  // Off-screen videos stop decoding, and the decoder is released on unmount —
  // otherwise a media-heavy board keeps every player alive in memory.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !el.paused) el.pause();
    }, { threshold: 0 });
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.pause();
      el.removeAttribute("src");
      el.load?.();
    };
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
      style={{
        position: "absolute", left: object.x, top: object.y,
        width: object.w, height: object.h,
        outline: selected ? "2px solid #7c3aed" : "none",
        outlineOffset: "2px", borderRadius: "10px", overflow: "hidden",
        boxShadow: selected ? "0 0 0 2px #7c3aed44, 0 4px 20px rgba(124,58,237,0.2)" : "0 4px 20px rgba(0,0,0,0.25)",
        zIndex: selected ? 10 : 2, background: "#000",
        display: "flex", flexDirection: "column",
      }}
    >
      {/* Drag handle bar */}
      <div
        onPointerDown={handleGripPointerDown}
        className="flex items-center justify-between px-2 py-1 flex-shrink-0"
        style={{
          background: "linear-gradient(to bottom, rgba(0,0,0,0.7), rgba(0,0,0,0))",
          cursor: locked ? "default" : "grab",
          touchAction: "none",
          position: "absolute", top: 0, left: 0, right: 0, zIndex: 10,
          opacity: (showControls || selected) ? 1 : 0, transition: "opacity 0.2s",
        }}
      >
        <GripHorizontal className="w-4 h-4 text-white/60" />
        {selected && (
          <button
            onMouseDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); onDelete(); }}
            className="w-6 h-6 bg-red-500/80 rounded-full flex items-center justify-center text-white hover:bg-red-600 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Video element */}
      <video
        ref={videoRef}
        src={object.src}
        style={{ width: "100%", flex: 1, objectFit: "contain", display: "block", minHeight: 0 }}
        onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
        onEnded={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        preload="metadata"
        playsInline
      />

      {/* Controls overlay */}
      <div
        className="absolute bottom-0 left-0 right-0"
        style={{
          background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.4) 70%, transparent 100%)",
          padding: "20px 10px 8px",
          opacity: (showControls || selected) ? 1 : 0,
          transition: "opacity 0.2s",
        }}
        onMouseDown={e => e.stopPropagation()}
      >
        {/* Seek bar */}
        <div className="flex items-center gap-2 mb-1.5">
          <span className="text-white text-[10px] font-mono flex-shrink-0">{formatTime(currentTime)}</span>
          <div className="flex-1 relative h-3 flex items-center">
            <div className="w-full h-1 bg-white/30 rounded-full overflow-hidden">
              <div className="h-full bg-purple-400 rounded-full" style={{ width: `${progress}%` }} />
            </div>
            <input
              type="range" min="0" max={duration || 0} step="0.1" value={currentTime}
              onChange={handleSeek}
              onClick={e => e.stopPropagation()}
              className="absolute inset-0 w-full opacity-0 cursor-pointer h-3"
              style={{ margin: 0 }}
            />
          </div>
          <span className="text-white/60 text-[10px] font-mono flex-shrink-0">{formatTime(duration)}</span>
        </div>

        {/* Buttons row */}
        <div className="flex items-center gap-2">
          <button onClick={togglePlay} className="text-white hover:text-purple-300 transition-colors flex-shrink-0">
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button onClick={toggleMute} className="text-white hover:text-purple-300 flex-shrink-0">
            {muted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
            onChange={handleVolumeChange}
            onClick={e => e.stopPropagation()}
            className="w-14 accent-purple-400 flex-shrink-0"
          />
          <div className="flex-1" />
          <select
            value={speed} onChange={handleSpeedChange} onClick={e => e.stopPropagation()}
            className="text-[10px] bg-black/60 text-white border border-white/20 rounded px-1 py-0.5 flex-shrink-0"
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map(s => <option key={s} value={s}>{s}x</option>)}
          </select>
          <button onClick={toggleFullscreen} className="text-white/70 hover:text-white flex-shrink-0">
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Center play icon when paused and no controls showing */}
      {!playing && !showControls && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-14 h-14 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
            <Play className="w-7 h-7 text-white/90 ml-1" />
          </div>
        </div>
      )}

    </div>
  );
}