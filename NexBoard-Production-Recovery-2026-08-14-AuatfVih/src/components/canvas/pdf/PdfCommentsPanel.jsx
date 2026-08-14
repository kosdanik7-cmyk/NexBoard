import React, { useState } from "react";
import { MessageSquare, CheckCircle2, RotateCcw, Trash2, Send, CornerDownRight } from "lucide-react";

const FILTERS = ["All", "Open", "Resolved", "Mine", "This page"];

// Threaded comments panel for the PDF reader (realtime via parent subscription).
export default function PdfCommentsPanel({ annotations, page, user, canComment, onCreate, onUpdate, onDelete, onGoToPage }) {
  const [filter, setFilter] = useState("All");
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [replyDraft, setReplyDraft] = useState("");

  const comments = annotations.filter(a => ["comment", "region", "ai_note"].includes(a.kind) && !a.parent_id);
  const repliesFor = (id) => annotations.filter(a => a.parent_id === id).sort((a, b) => Date.parse(a.created_date || "") - Date.parse(b.created_date || ""));

  const filtered = comments.filter(c => {
    if (filter === "Open") return !c.resolved;
    if (filter === "Resolved") return c.resolved;
    if (filter === "Mine") return c.author_email === user?.email;
    if (filter === "This page") return c.page === page;
    return true;
  }).sort((a, b) => (a.resolved === b.resolved ? (a.page || 0) - (b.page || 0) : a.resolved ? 1 : -1));

  const submit = () => {
    if (!draft.trim()) return;
    onCreate({ kind: "comment", page, text: draft.trim() });
    setDraft("");
  };
  const submitReply = (parent) => {
    if (!replyDraft.trim()) return;
    onCreate({ kind: "reply", page: parent.page, parent_id: parent.id, text: replyDraft.trim() });
    setReplyDraft("");
    setReplyTo(null);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-2 border-b border-gray-100 flex flex-wrap gap-1">
        {FILTERS.map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-2 py-0.5 rounded-full text-[9px] font-bold transition-colors ${filter === f ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
            {f}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {filtered.length === 0 && (
          <div className="text-center py-10">
            <MessageSquare className="w-6 h-6 text-gray-200 mx-auto mb-2" />
            <p className="text-[10px] text-gray-400">No comments {filter !== "All" ? `(${filter.toLowerCase()})` : "yet"}.</p>
            {canComment && <p className="text-[9px] text-gray-300 mt-1">Add one below, or select text in the Text view.</p>}
          </div>
        )}
        {filtered.map(c => (
          <div key={c.id} className={`rounded-xl border p-2 ${c.resolved ? "border-gray-100 bg-gray-50 opacity-70" : "border-gray-200 bg-white"}`}>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-[9px] font-bold text-gray-700 truncate">{c.author_name || c.author_email || "Unknown"}</span>
              <button onClick={() => onGoToPage(c.page)} className="text-[8px] font-mono text-purple-500 hover:underline flex-shrink-0">p.{c.page || "?"}</button>
              <span className="flex-1" />
              {!c.resolved && canComment && (
                <button onClick={() => onUpdate(c.id, { resolved: true })} className="p-0.5 text-gray-300 hover:text-green-600" title="Resolve"><CheckCircle2 className="w-3 h-3" /></button>
              )}
              {c.resolved && canComment && (
                <button onClick={() => onUpdate(c.id, { resolved: false })} className="p-0.5 text-gray-300 hover:text-amber-600" title="Reopen"><RotateCcw className="w-3 h-3" /></button>
              )}
              {c.author_email === user?.email && (
                <button onClick={() => onDelete(c.id)} className="p-0.5 text-gray-300 hover:text-red-500" title="Delete"><Trash2 className="w-3 h-3" /></button>
              )}
            </div>
            {c.quote && <p className="text-[9px] text-gray-400 italic border-l-2 border-purple-200 pl-1.5 mb-1 line-clamp-2">"{c.quote}"</p>}
            <p className="text-[10px] text-gray-600 whitespace-pre-wrap break-words">{c.text}</p>

            {repliesFor(c.id).map(r => (
              <div key={r.id} className="mt-1.5 ml-3 pl-2 border-l border-gray-100">
                <div className="flex items-center gap-1">
                  <CornerDownRight className="w-2.5 h-2.5 text-gray-300" />
                  <span className="text-[8px] font-bold text-gray-500">{r.author_name || r.author_email}</span>
                  {r.author_email === user?.email && (
                    <button onClick={() => onDelete(r.id)} className="p-0.5 text-gray-200 hover:text-red-500"><Trash2 className="w-2.5 h-2.5" /></button>
                  )}
                </div>
                <p className="text-[9px] text-gray-600 whitespace-pre-wrap">{r.text}</p>
              </div>
            ))}

            {canComment && (replyTo === c.id ? (
              <div className="mt-1.5 flex gap-1">
                <input value={replyDraft} onChange={e => setReplyDraft(e.target.value)} autoFocus placeholder="Reply…"
                  onKeyDown={e => e.key === "Enter" && submitReply(c)}
                  className="flex-1 text-[9px] border border-gray-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-purple-200" />
                <button onClick={() => submitReply(c)} className="px-1.5 rounded-lg bg-purple-600 text-white"><Send className="w-2.5 h-2.5" /></button>
              </div>
            ) : (
              <button onClick={() => setReplyTo(c.id)} className="mt-1 text-[8px] font-bold text-purple-500 hover:underline">Reply</button>
            ))}
          </div>
        ))}
      </div>

      {canComment && (
        <div className="p-2 border-t border-gray-100 flex gap-1">
          <input value={draft} onChange={e => setDraft(e.target.value)} placeholder={`Comment on page ${page}…`}
            onKeyDown={e => e.key === "Enter" && submit()}
            className="flex-1 text-[10px] border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-200" />
          <button onClick={submit} disabled={!draft.trim()} className="px-2.5 rounded-lg text-white disabled:opacity-40" style={{ background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}>
            <Send className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
