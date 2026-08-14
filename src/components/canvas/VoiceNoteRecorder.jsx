import React, { useState, useRef, useEffect } from "react";
import { Mic, Square, Upload, X } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function VoiceNoteRecorder({ isOpen, onClose, onSave, projectId, user, userPlan, canvasCoords }) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const maxDuration = userPlan === "free" ? 300 : Infinity; // 5 min for free, unlimited for paid
  const timeLeft = maxDuration - recordingTime;

  useEffect(() => {
    if (isRecording && recordingTime >= maxDuration) {
      stopRecording();
    }
  }, [recordingTime, isRecording, maxDuration]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => chunksRef.current.push(e.data);
      mediaRecorder.onstart = () => {
        setIsRecording(true);
        setRecordingTime(0);
        timerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
      };

      mediaRecorder.start();
    } catch (err) {
      alert("Microphone access denied. Please enable microphone permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setRecordedBlob(blob);
        setIsRecording(false);
      };
      mediaRecorderRef.current.stop();
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach(track => track.stop());
    }
  };

  const handleSave = async () => {
    if (!recordedBlob || !projectId) return;

    setIsUploading(true);
    try {
      const file = new File([recordedBlob], `voice_note_${Date.now()}.webm`, { type: "audio/webm" });
      const { file_url, asset_id } = await base44.integrations.Core.UploadFile({ file });
      await onSave({
        audio_url: file_url,
        asset_id,
        duration: recordingTime,
        canvas_x: canvasCoords?.x || 100,
        canvas_y: canvasCoords?.y || 100,
        recorded_by: user?.email,
      });
      setRecordedBlob(null);
      setRecordingTime(0);
      onClose();
    } catch (err) {
      alert("Failed to upload voice note. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-96 p-8 border border-gray-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-gray-900">Record Voice Note</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recording UI */}
        {!recordedBlob ? (
          <div className="space-y-6">
            {/* Timer */}
            <div className="text-center">
              <div className={`text-5xl font-mono font-bold transition-colors ${
                recordingTime >= maxDuration * 0.8 ? "text-red-600" : isRecording ? "text-purple-600" : "text-gray-600"
              }`}>
                {Math.floor(recordingTime / 60)}:{String(recordingTime % 60).padStart(2, "0")}
              </div>
              {userPlan === "free" && (
                <p className="text-xs text-gray-500 mt-2">Max 5 minutes • {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, "0")} left</p>
              )}
            </div>

            {/* Recording indicator */}
            {isRecording && (
              <div className="flex items-center justify-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span className="text-sm font-medium text-red-600">Recording...</span>
              </div>
            )}

            {/* Buttons */}
            <div className="flex gap-3">
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-red-500 hover:bg-red-600 text-white font-semibold transition-all"
                >
                  <Mic className="w-4 h-4" /> Start Recording
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-gray-900 hover:bg-gray-800 text-white font-semibold transition-all"
                >
                  <Square className="w-4 h-4" /> Stop
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Playback UI */
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-purple-50 to-blue-50 rounded-xl p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-white shadow-md flex items-center justify-center mx-auto mb-3">
                <Mic className="w-6 h-6 text-purple-600" />
              </div>
              <p className="text-sm font-semibold text-gray-700">Recording ready</p>
              <p className="text-xs text-gray-500 mt-1">{Math.floor(recordingTime / 60)}:{String(recordingTime % 60).padStart(2, "0")}</p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setRecordedBlob(null);
                  setRecordingTime(0);
                }}
                className="flex-1 px-4 py-3 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold transition-all"
              >
                Re-record
              </button>
              <button
                onClick={handleSave}
                disabled={isUploading}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-semibold transition-all"
              >
                <Upload className="w-4 h-4" /> {isUploading ? "Saving..." : "Save Note"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
