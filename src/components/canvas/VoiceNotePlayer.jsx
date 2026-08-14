import React, { useState, useRef, useEffect } from "react";
import { Play, Pause, Volume2, VolumeX, X, Loader, FileText, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useTheme } from "@/lib/ThemeContext";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export default function VoiceNotePlayer({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd, presenterMode = false }) {
  const { isDark } = useTheme();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [volume, setVolume] = useState(1);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const audioRef = useRef(null);
  const volumeSliderRef = useRef(null);
  const volumeHideTimerRef = useRef(null);

  const duration = object.duration || 0;
  const speed = SPEEDS[speedIdx];
  const hasTranscript = !!object.transcript;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  const handlePointerDown = (e) => {
    // In presenter mode, allow media interaction but prevent object dragging
    if (presenterMode) {
      if (e.target.tagName === "BUTTON" || e.target.closest("button")) return; // Allow button clicks
      return; // Don't start drag in presenter mode
    }
    if (locked) return;
    if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
    e.stopPropagation();
    onSelect();
    onDragStart?.();

    const startX = e.clientX, startY = e.clientY;
    const startObjX = object.x, startObjY = object.y;

    const onMove = (mv) => {
      onUpdate({
        x: startObjX + (mv.clientX - startX) / zoom,
        y: startObjY + (mv.clientY - startY) / zoom,
      });
    };
    const onUp = () => {
      onDragEnd?.();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const cycleSpeed = () => {
    setSpeedIdx((i) => (i + 1) % SPEEDS.length);
  };

  const handleVolumeChange = (e) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    if (audioRef.current) {
      audioRef.current.volume = newVolume;
    }
  };

  const startHideTimer = () => {
    volumeHideTimerRef.current = setTimeout(() => setShowVolumeSlider(false), 1000);
  };

  const cancelHideTimer = () => {
    if (volumeHideTimerRef.current) clearTimeout(volumeHideTimerRef.current);
  };

  const handleVolumeButtonClick = () => {
    if (isMuted) {
      setIsMuted(false);
      if (audioRef.current) audioRef.current.muted = false;
    } else {
      setIsMuted(true);
      if (audioRef.current) audioRef.current.muted = true;
    }
  };

  const handleTranscribe = async () => {
    if (!object.audio_url || isTranscribing) return;
    setIsTranscribing(true);
    setPanelOpen(true);
    try {
      const res = await base44.functions.invoke('transcribeVoiceNote', {
        audio_url: object.audio_url,
        voice_note_id: object.voice_note_id || null,
      });
      onUpdate({ transcript: res.data.transcript || "", summary: res.data.summary || "" });
    } catch (err) {
      console.error('Transcription failed:', err);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  // Theme-aware colors
  const cardBg = isDark
    ? "linear-gradient(135deg, #241f3a 0%, #1c2438 100%)"
    : "linear-gradient(135deg, #f5f3ff 0%, #eff6ff 100%)";
  const cardBorder = selected && !presenterMode
    ? "2px solid #7c3aed"
    : isDark ? "1px solid #3a3357" : "1px solid #e9d5ff";
  const titleColor = isDark ? "#e2e8f0" : "#374151";
  const subColor = isDark ? "#94a3b8" : "#6b7280";
  const progressTrack = isDark ? "#2a3346" : "#e5e7eb";
  const btnBg = isDark ? "#1c2438" : "#fff";
  const btnBorder = isDark ? "#3a3357" : "#e5e7eb";
  const btnText = isDark ? "#cbd5e1" : "#374151";
  const panelBg = isDark ? "#161d2e" : "#eff6ff";
  const panelBorder = isDark ? "#2a3346" : "#dbeafe";
  const panelText = isDark ? "#cbd5e1" : "#475569";
  const panelHeading = isDark ? "#a5b4fc" : "#1e3a8a";

  const summaryBullets = (object.summary || "")
    .split("\n")
    .map((l) => l.replace(/^[•\-*]\s*/, "").trim())
    .filter(Boolean);

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      style={{
        position: "absolute",
        left: object.x,
        top: object.y,
        width: object.w || 300,
        background: cardBg,
        cursor: presenterMode ? "default" : locked ? "not-allowed" : "grab",
        boxShadow: selected && !presenterMode
          ? "0 0 0 2px #7c3aed, 0 8px 24px rgba(124,58,237,0.15)"
          : hovered && !presenterMode ? "0 0 0 1.5px #a78bfa, 0 4px 16px rgba(124,58,237,0.1)"
          : "0 4px 16px rgba(0,0,0,0.08)",
        borderRadius: "16px",
        zIndex: selected && !presenterMode ? 10 : 1,
        userSelect: "none",
        overflow: "hidden",
        border: cardBorder,
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      <audio
        ref={audioRef}
        src={object.audio_url}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={togglePlay}
            disabled={locked}
            className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center text-white hover:shadow-lg hover:scale-110 transition-all disabled:opacity-50 flex-shrink-0"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate" style={{ color: titleColor }}>Voice Note</p>
            <p className="text-[10px]" style={{ color: subColor }}>{formatTime(currentTime)} / {formatTime(duration)}</p>
          </div>
        </div>
        <button
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onDelete?.(); }}
          disabled={locked}
          className="relative z-30 p-1.5 rounded-lg hover:bg-red-500/10 text-red-400 hover:text-red-500 transition-colors disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 rounded-full overflow-hidden cursor-pointer group" style={{ background: progressTrack }}
        onClick={(e) => {
          if (audioRef.current && duration > 0) {
            const rect = e.currentTarget.getBoundingClientRect();
            const percent = (e.clientX - rect.left) / rect.width;
            audioRef.current.currentTime = percent * duration;
          }
        }}>
        <div className="h-full rounded-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all" style={{ width: `${progressPercent}%` }} />
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={cycleSpeed}
          disabled={locked}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all disabled:opacity-50"
          style={{ background: btnBg, border: `1px solid ${btnBorder}`, color: btnText }}
        >
          {speed}x
        </button>

        <div className="relative">
          <button
            onClick={handleVolumeButtonClick}
            onMouseEnter={() => {
              cancelHideTimer();
              setShowVolumeSlider(true);
            }}
            onMouseLeave={startHideTimer}
            disabled={locked}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-50"
            style={{ color: btnText }}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {showVolumeSlider && (
            <div
              ref={volumeSliderRef}
              onMouseEnter={cancelHideTimer}
              onMouseLeave={startHideTimer}
              className="absolute left-1/2 bottom-full mb-2 -translate-x-1/2 rounded-lg shadow-lg p-2 z-50"
              style={{ background: btnBg, border: `1px solid ${btnBorder}`, animation: "slideUp 0.2s ease-out" }}
            >
              <style>{`@keyframes slideUp { from { opacity: 0; transform: translateY(8px) translateX(-50%); } to { opacity: 1; transform: translateY(0) translateX(-50%); } }`}</style>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={handleVolumeChange}
                className="w-20 h-1.5 cursor-pointer"
                style={{ accentColor: "#a78bfa" }}
              />
            </div>
          )}
        </div>

        <button
          onClick={handleTranscribe}
          disabled={locked || isTranscribing}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-500/10 border border-blue-400/30 text-blue-500 hover:bg-blue-500/20 transition-all disabled:opacity-50 flex items-center gap-1.5"
        >
          {isTranscribing ? (
            <>
              <Loader className="w-3 h-3 animate-spin" />
              Transcribing...
            </>
          ) : hasTranscript ? (
            <>
              <RefreshCw className="w-3 h-3" />
              Re-transcribe
            </>
          ) : (
            <>
              <FileText className="w-3 h-3" />
              Transcribe
            </>
          )}
        </button>
      </div>

      {/* Transcript + Summary panel */}
      {(hasTranscript || isTranscribing) && (
        <div className="rounded-lg overflow-hidden" style={{ background: panelBg, border: `1px solid ${panelBorder}` }}>
          <button
            onClick={(e) => { e.stopPropagation(); setPanelOpen((o) => !o); }}
            className="w-full flex items-center justify-between px-3 py-2 hover:bg-white/5 transition-colors"
          >
            <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: panelHeading }}>
              <FileText className="w-3.5 h-3.5" />
              Transcript &amp; Summary
            </span>
            {panelOpen ? <ChevronUp className="w-4 h-4" style={{ color: panelText }} /> : <ChevronDown className="w-4 h-4" style={{ color: panelText }} />}
          </button>

          {panelOpen && (
            <div className="px-3 pb-3 space-y-2.5 max-h-52 overflow-y-auto">
              {isTranscribing && !hasTranscript && (
                <p className="text-xs flex items-center gap-1.5" style={{ color: panelText }}>
                  <Loader className="w-3 h-3 animate-spin" /> Processing audio…
                </p>
              )}

              {summaryBullets.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide mb-1" style={{ color: panelHeading }}>Summary</p>
                  <ul className="space-y-1">
                    {summaryBullets.map((b, i) => (
                      <li key={i} className="text-xs flex gap-1.5" style={{ color: panelText }}>
                        <span style={{ color: "#a78bfa" }}>•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {hasTranscript && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide mb-1" style={{ color: panelHeading }}>Transcript</p>
                  <p className="text-xs leading-relaxed" style={{ color: panelText }}>{object.transcript}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
