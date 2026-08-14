import React, { useState, useRef, useEffect } from "react";
import { uploadUserAsset } from "@/lib/userAssets";
import { Circle, Pause, Play, Square, Download, Trash2, PlusSquare, Loader, AlertTriangle } from "lucide-react";

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// Screen recording inside Meeting Mode. Host/presenter only.
// States: idle → requesting → recording ↔ paused → processing → uploading → complete/failed/denied
export default function ScreenRecorder({ isHost, user, plan = "free", workspaceId, projectId, recordings, onSaveRecording, onDeleteRecording, onAddToCanvas, onRecordingActive }) {
  const [status, setStatus] = useState("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => () => { // unmount cleanup
    clearInterval(timerRef.current);
    try { streamRef.current?.getTracks().forEach(t => t.stop()); } catch {}
  }, []);

  const start = async () => {
    setError("");
    setStatus("requesting");
    let stream;
    try {
      // Browser picker lets the user choose screen / window / tab (+ audio where supported)
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch (e) {
      setStatus(e?.name === "NotAllowedError" ? "denied" : "failed");
      setError(e?.name === "NotAllowedError" ? "Screen sharing permission was denied. Allow it in your browser to record." : "Could not start screen capture.");
      return;
    }
    streamRef.current = stream;
    chunksRef.current = [];
    const rec = new MediaRecorder(stream, MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? { mimeType: "video/webm;codecs=vp9" } : undefined);
    recorderRef.current = rec;
    rec.ondataavailable = (e) => { if (e.data?.size) chunksRef.current.push(e.data); };
    rec.onstop = async () => {
      clearInterval(timerRef.current);
      try { stream.getTracks().forEach(t => t.stop()); } catch {}
      onRecordingActive?.(false);
      setStatus("processing");
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      if (!blob.size) { setStatus("failed"); setError("The recording was empty."); return; }
      setStatus("uploading");
      try {
        const file = new File([blob], `meeting-recording-${Date.now()}.webm`, { type: "video/webm" });
        const result = await uploadUserAsset(file, {
          email: user?.email,
          plan,
          workspaceId,
          projectId,
          onStage: (stage, progress) => {
            if (stage === "uploading" && Number.isFinite(progress)) setUploadProgress(Math.round(progress));
          },
        });
        if (result.error || !result.asset?.asset_id) throw new Error(result.error || "The recording could not be stored.");
        await onSaveRecording?.({
          id: `rec_${Date.now()}`, url: result.asset.file_url || "", asset_id: result.asset.asset_id,
          name: `Recording ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
          duration: secondsRef.current, by: user?.email || "",
          created_at: new Date().toISOString(),
        });
        setStatus("complete");
        setUploadProgress(0);
        setSeconds(0);
      } catch (uploadError) {
        setStatus("failed");
        setError(uploadError instanceof Error ? uploadError.message : "Upload failed. The recording could not be saved.");
      }
    };
    // Stop when the user ends sharing via the browser's own UI
    stream.getVideoTracks()[0].onended = () => { if (recorderRef.current?.state !== "inactive") recorderRef.current.stop(); };
    rec.start(1000);
    onRecordingActive?.(true);
    setStatus("recording");
    setSeconds(0);
    timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
  };

  // Keep an always-fresh copy for the async onstop handler
  const secondsRef = useRef(0);
  useEffect(() => { secondsRef.current = seconds; }, [seconds]);

  const pause = () => { recorderRef.current?.pause(); clearInterval(timerRef.current); setStatus("paused"); };
  const resume = () => { recorderRef.current?.resume(); timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000); setStatus("recording"); };
  const stop = () => { if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop(); };

  const isBusy = status === "processing" || status === "uploading";

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      {/* Recorder controls */}
      {isHost ? (
        <div className="p-3 rounded-xl border border-gray-100 bg-gray-50 space-y-2">
          <div className="flex items-center gap-2">
            {(status === "recording" || status === "paused") && (
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-red-500">
                <span className={`w-2 h-2 rounded-full bg-red-500 ${status === "recording" ? "" : "opacity-40"}`}
                  style={status === "recording" ? { animation: "livePulse 1.2s ease-in-out infinite" } : {}} />
                {status === "recording" ? "RECORDING" : "PAUSED"} · <span className="font-mono">{fmt(seconds)}</span>
              </span>
            )}
            {status === "requesting" && <span className="text-[10px] font-semibold text-gray-500 flex items-center gap-1"><Loader className="w-3 h-3 animate-spin" /> Waiting for permission…</span>}
            {status === "processing" && <span className="text-[10px] font-semibold text-gray-500 flex items-center gap-1"><Loader className="w-3 h-3 animate-spin" /> Processing…</span>}
            {status === "uploading" && <span className="text-[10px] font-semibold text-gray-500 flex items-center gap-1"><Loader className="w-3 h-3 animate-spin" /> Uploading{uploadProgress ? ` ${uploadProgress}%` : ""}…</span>}
            {status === "complete" && <span className="text-[10px] font-bold text-green-600">Recording saved</span>}
          </div>
          {(status === "denied" || status === "failed") && (
            <p className="text-[10px] text-red-600 flex items-start gap-1"><AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" /> {error}</p>
          )}
          <div className="flex gap-1.5">
            {(status === "idle" || status === "complete" || status === "failed" || status === "denied") && (
              <button onClick={start} disabled={isBusy}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-[11px] font-bold transition-colors">
                <Circle className="w-3 h-3 fill-current" /> Start recording
              </button>
            )}
            {status === "recording" && (
              <button onClick={pause} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-600 text-[11px] font-bold hover:bg-gray-50">
                <Pause className="w-3 h-3" /> Pause
              </button>
            )}
            {status === "paused" && (
              <button onClick={resume} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-600 text-[11px] font-bold hover:bg-gray-50">
                <Play className="w-3 h-3" /> Resume
              </button>
            )}
            {(status === "recording" || status === "paused") && (
              <button onClick={stop} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-gray-900 text-white text-[11px] font-bold hover:bg-gray-800">
                <Square className="w-3 h-3" /> Stop & save
              </button>
            )}
          </div>
          <p className="text-[9px] text-gray-400">Choose a screen, window or browser tab. System audio is included where your browser supports it.</p>
        </div>
      ) : (
        <p className="text-[10px] text-gray-400 text-center py-2">Only the meeting host can record the screen.</p>
      )}

      {/* Saved recordings */}
      <div>
        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Recordings ({(recordings || []).length})</p>
        {(recordings || []).length === 0 && <p className="text-center text-[10px] text-gray-300 py-4">No recordings yet</p>}
        <div className="space-y-2">
          {(recordings || []).map(r => (
            <div key={r.id} className="p-2.5 rounded-xl border border-gray-100 bg-white space-y-1.5">
              <video src={r.url} controls className="w-full rounded-lg bg-black" style={{ maxHeight: 140 }} />
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold text-gray-600 truncate">{r.name} · {fmt(r.duration || 0)}</p>
                <div className="flex gap-0.5">
                  <button onClick={() => onAddToCanvas?.(r)} title="Add to canvas" className="p-1.5 text-gray-400 hover:text-purple-600"><PlusSquare className="w-3.5 h-3.5" /></button>
                  <a href={r.url} download target="_blank" rel="noreferrer" title="Download" className="p-1.5 text-gray-400 hover:text-gray-700"><Download className="w-3.5 h-3.5" /></a>
                  {isHost && pendingDeleteId !== r.id && (
                    <button onClick={() => setPendingDeleteId(r.id)} title="Delete" className="p-1.5 text-gray-400 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                </div>
              </div>
              {pendingDeleteId === r.id && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-red-50 px-2 py-1.5">
                  <span className="text-[10px] text-red-700">Remove this recording from the meeting?</span>
                  <div className="flex gap-1">
                    <button onClick={() => setPendingDeleteId(null)} className="rounded-md px-2 py-1 text-[10px] font-semibold text-gray-600 hover:bg-white">Cancel</button>
                    <button onClick={() => { onDeleteRecording?.(r.id); setPendingDeleteId(null); }} className="rounded-md bg-red-600 px-2 py-1 text-[10px] font-semibold text-white">Remove</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
