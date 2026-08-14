import React, { useEffect, useRef, useState } from "react";
import { Sparkles, CheckSquare, Eraser, MessageCircle, Check, Repeat, Link2, Rows3, Columns3, LayoutGrid, Wand2, EyeOff, Layers3, ChevronRight, BringToFront, SendToBack } from "lucide-react";

export default function ContextMenu({ x, y, canvasPos, onAction, onClose, selectedCount = 0, canComment = true }) {
  const ref = useRef(null);
  const [addingComment, setAddingComment] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [layerOpen, setLayerOpen] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  useEffect(() => {
    if (addingComment && inputRef.current) inputRef.current.focus();
  }, [addingComment]);

  const left = Math.min(x, window.innerWidth - 240);
  const top = Math.min(y, window.innerHeight - 330);

  const items = [
    { icon: Sparkles, label: "AI Organize Selection", action: "aiOrganize", accent: true },
    ...(selectedCount >= 1 ? [
      { icon: Repeat, label: "Convert to…", action: "convertTo", accent: true },
      { icon: EyeOff, label: "Hide from others", action: "toggleHiddenFromOthers" },
    ] : []),
    ...(selectedCount === 2 ? [{ icon: Link2, label: "Link objects…", action: "linkObjects", accent: true }] : []),
    ...(selectedCount >= 2 ? [
      { icon: Rows3, label: "Align into a row", action: "arrangeRows" },
      { icon: Columns3, label: "Align into a column", action: "arrangeColumns" },
      { icon: LayoutGrid, label: "Arrange as grid", action: "arrangeGrid" },
      { icon: Wand2, label: "Clean up spacing", action: "arrangeSpacing" },
    ] : []),
    { icon: CheckSquare, label: "Select All", action: "selectAll" },
    { icon: Eraser, label: "Clear Drawings", action: "clearDrawings" },
    ...(canComment ? [{ icon: MessageCircle, label: "Add Comment", action: "addComment", amber: true }] : []),
  ];

  const handleSubmitComment = () => {
    if (!commentText.trim()) return;
    onAction("addComment", { text: commentText.trim(), canvasPos });
    setCommentText("");
    setAddingComment(false);
    onClose();
  };

  return (
    <div
      ref={ref}
      className="absolute z-50 bg-white border border-gray-200 rounded-xl shadow-2xl py-1.5"
      style={{ left, top, animation: "fadeSlideIn 0.1s ease-out", minWidth: 210 }}
      onMouseDown={e => e.stopPropagation()}
    >
      {!addingComment ? (
        <>
        {selectedCount >= 1 && (
          <div className="relative" onMouseEnter={() => setLayerOpen(true)} onMouseLeave={() => setLayerOpen(false)}>
            <button
              type="button"
              onFocus={() => setLayerOpen(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50"
            >
              <Layers3 className="w-3.5 h-3.5" />
              <span className="flex-1 text-left">Layer</span>
              <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            </button>
            {layerOpen && (
              <div className="absolute left-[calc(100%-4px)] top-0 z-[80] min-w-44 rounded-xl border border-gray-200 bg-white py-1.5 shadow-2xl">
                {[
                  { action: "layerFront", Icon: BringToFront, label: "Send to front" },
                  { action: "layerForward", Icon: ChevronRight, label: "Forward one layer" },
                  { action: "layerBackward", Icon: ChevronRight, label: "Back one layer" },
                  { action: "layerBack", Icon: SendToBack, label: "Send to back" },
                ].map(({ action, Icon, label }) => (
                  <button key={action} type="button" onMouseDown={(event) => {
                    event.stopPropagation();
                    onAction(action);
                    onClose();
                  }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-gray-700 hover:bg-violet-50 hover:text-violet-700">
                    <Icon className={`h-3.5 w-3.5 ${action === "layerBackward" ? "rotate-180" : ""}`} />{label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.action}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (item.action === "addComment") {
                  setAddingComment(true);
                } else {
                  onAction(item.action);
                  onClose();
                }
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-gray-50
                ${item.danger ? "text-red-500 hover:bg-red-50" : item.accent ? "text-violet-700 hover:bg-violet-50" : item.amber ? "text-amber-600 hover:bg-amber-50" : "text-gray-700"}`}
            >
              <Icon className="w-3.5 h-3.5 flex-shrink-0" />
              {item.label}
            </button>
          );
        })}
        </>
      ) : (
        <div className="px-3 py-2">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-5 h-5 rounded-full bg-amber-100 flex items-center justify-center">
              <MessageCircle className="w-3 h-3 text-amber-600" />
            </div>
            <span className="text-xs font-semibold text-gray-700">Pin a comment</span>
          </div>
          <textarea
            ref={inputRef}
            value={commentText}
            onChange={e => setCommentText(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmitComment(); }
              if (e.key === "Escape") { setAddingComment(false); setCommentText(""); }
            }}
            placeholder="Type your comment..."
            rows={3}
            className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-amber-200 focus:border-amber-300"
          />
          <div className="flex gap-2 mt-2">
            <button
              onMouseDown={e => e.stopPropagation()}
              onClick={() => { setAddingComment(false); setCommentText(""); }}
              className="flex-1 py-1.5 rounded-lg text-xs text-gray-500 bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
            <button
              onMouseDown={e => e.stopPropagation()}
              onClick={handleSubmitComment}
              disabled={!commentText.trim()}
              className="flex-1 py-1.5 rounded-lg text-xs font-semibold text-white transition-all disabled:opacity-40 flex items-center justify-center gap-1"
              style={{ background: "linear-gradient(135deg, #f59e0b, #d97706)" }}
            >
              <Check className="w-3 h-3" /> Pin
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
