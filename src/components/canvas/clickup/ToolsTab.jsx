import React, { useState } from "react";
import { Loader2, Paperclip, MessageSquarePlus, Check, FileUp } from "lucide-react";
import { integrationClient } from "@/api/backend/integrationClient";
import { assetClient } from "@/api/backend/assetClient";
import { exportCanvasBlob } from "../exportCanvas.jsx";

// Quick power-tools: attach a canvas export to a ClickUp task, or post a progress
// comment. Needs a target task id (pasted or picked from the dashboard).
export default function ToolsTab({ connectionId, project, objects, settings }) {
  const [taskId, setTaskId] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState(null);
  const [error, setError] = useState("");

  const flash = (key) => { setDone(key); setTimeout(() => setDone(null), 1800); };

  const attachExport = async () => {
    if (!taskId.trim()) { setError("Paste a ClickUp task ID first."); return; }
    setBusy("attach"); setError("");
    try {
      // Render the canvas to a PNG blob and upload it to get a public URL.
      const { blob } = await exportCanvasBlob({ objects, bgStyle: settings?.bgStyle, region: null, resolution: "1080p", format: "png", quality: 0.92, projectName: project?.name || "nexboard" });
      const file = new File([blob], `${project?.name || "canvas"}.png`, { type: "image/png" });
      const asset = await assetClient.upload(file, { workspaceId: project.workspace_id, projectId: project.id });
      await integrationClient.clickupAction(connectionId, "attachAsset", { taskId: taskId.trim(), assetId: asset.id || asset.asset_id });
      flash("attach");
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to attach export.");
    }
    setBusy(null);
  };

  const postComment = async () => {
    if (!taskId.trim() || !comment.trim()) { setError("Need a task ID and a comment."); return; }
    setBusy("comment"); setError("");
    try {
      await integrationClient.clickupAction(connectionId, "comment", { taskId: taskId.trim(), text: comment.trim() });
      setComment(""); flash("comment");
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to post comment.");
    }
    setBusy(null);
  };

  return (
    <div className="p-4 space-y-4">
      <div>
        <label className="text-[11px] font-semibold text-gray-500">Target ClickUp task ID</label>
        <input value={taskId} onChange={(e) => setTaskId(e.target.value)} placeholder="e.g. 86abc123"
          className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-200" />
        <p className="text-[10px] text-gray-400 mt-1">Tip: open a task from the Dashboard tab and copy its ID from the URL.</p>
      </div>

      <div className="rounded-xl border border-gray-100 p-3">
        <div className="flex items-center gap-2 mb-1">
          <FileUp className="w-4 h-4 text-purple-500" />
          <span className="text-xs font-bold text-gray-700">Attach canvas export</span>
        </div>
        <p className="text-[11px] text-gray-400 mb-2">Render this board as an image and attach it to the task as a comment.</p>
        <button onClick={attachExport} disabled={busy === "attach"}
          className="w-full py-2 rounded-lg text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          style={{ background: "linear-gradient(135deg, #ec4899, #6366f1)" }}>
          {busy === "attach" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : done === "attach" ? <Check className="w-3.5 h-3.5" /> : <Paperclip className="w-3.5 h-3.5" />}
          {done === "attach" ? "Attached!" : "Attach to task"}
        </button>
      </div>

      <div className="rounded-xl border border-gray-100 p-3">
        <div className="flex items-center gap-2 mb-1">
          <MessageSquarePlus className="w-4 h-4 text-purple-500" />
          <span className="text-xs font-bold text-gray-700">Post a progress update</span>
        </div>
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="e.g. Wireframes approved, moving to hi-fi…"
          className="w-full px-3 py-2 text-xs rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-200 resize-none mb-2" />
        <button onClick={postComment} disabled={busy === "comment"}
          className="w-full py-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
          {busy === "comment" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : done === "comment" ? <Check className="w-3.5 h-3.5 text-green-500" /> : <MessageSquarePlus className="w-3.5 h-3.5" />}
          {done === "comment" ? "Posted!" : "Post comment"}
        </button>
      </div>

      {error && <div className="text-[11px] text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
    </div>
  );
}
