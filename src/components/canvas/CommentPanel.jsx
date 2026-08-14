import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, ChevronUp, Loader2, MessageCircle, Reply, Send, Trash2, X } from "lucide-react";
import { commentClient } from "@/api/backend/commentClient";

function timeAgo(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1_440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1_440)}d ago`;
}

function Avatar({ comment }) {
  const initial = (comment.author_name || comment.author_email || "?").trim()[0]?.toUpperCase() || "?";
  return comment.avatar_url
    ? <img src={comment.avatar_url} alt="" className="h-7 w-7 flex-none rounded-full object-cover" />
    : <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: comment.profile_colour || "#7c3aed" }}>{initial}</span>;
}

function Composer({ autoFocus = false, label, value, onChange, onSend, onCancel = null, busy, error }) {
  const inputRef = useRef(null);
  useEffect(() => { if (autoFocus) inputRef.current?.focus(); }, [autoFocus]);
  return <div className="space-y-2">
    <textarea ref={inputRef} value={value} onChange={(event) => onChange(event.target.value)} rows={2} placeholder={label}
      onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); onSend(); } if (event.key === "Escape") { event.preventDefault(); onCancel?.(); } }}
      className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
    {error && <p role="alert" className="flex items-center gap-1 text-[10px] text-red-600"><AlertCircle className="h-3 w-3" />{error}</p>}
    <div className="flex justify-end gap-2">
      {onCancel && <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={onCancel} className="rounded-lg px-3 py-1.5 text-[10px] font-bold text-slate-500 hover:bg-slate-100">Cancel</button>}
      <button type="button" onClick={onSend} disabled={!value.trim() || busy} className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-40">{busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}Send</button>
    </div>
  </div>;
}

function Thread({ root, replies, currentUser, object, onReload, onSelectObject, canComment }) {
  const [expanded, setExpanded] = useState(true);
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const owns = currentUser?.id === root.author_id || currentUser?.email === root.author_email;

  const act = async (operation) => {
    setBusy(true); setError("");
    try { await operation(); await onReload(); }
    catch (nextError) { setError(nextError?.message || "The comment could not be updated."); }
    finally { setBusy(false); }
  };
  const sendReply = () => {
    if (!draft.trim()) return;
    void act(async () => { await commentClient.create(root.project_id, { parentId: root.id, body: draft.trim() }); setDraft(""); setReplying(false); });
  };

  return <article className={`rounded-xl border ${root.resolved ? "border-emerald-100 bg-emerald-50/30" : "border-slate-200 bg-white"}`}>
    <div className="p-3">
      <div className="flex items-start gap-2">
        <Avatar comment={root} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><strong className="truncate text-[11px] text-slate-800">{root.author_name || root.author_email}</strong><span className="text-[9px] text-slate-400">{timeAgo(root.created_at)}</span>{root.resolved && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700">Resolved</span>}</div>
          {object && <button type="button" onClick={() => onSelectObject?.(object.id)} className="mt-0.5 block max-w-full truncate text-[9px] font-semibold text-violet-600">On {object.title || object.text?.slice(0, 28) || object.type}</button>}
          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-700">{root.body}</p>
        </div>
        <div className="flex flex-none items-center">
          {!root.resolved && <button type="button" onClick={() => void act(() => commentClient.update(root.project_id, root.id, { resolved: true }))} title="Resolve thread" className="rounded p-1 text-slate-300 hover:bg-emerald-50 hover:text-emerald-600"><Check className="h-3.5 w-3.5" /></button>}
          {owns && <button type="button" onClick={() => void act(() => commentClient.delete(root.project_id, root.id))} title="Delete thread" className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>}
        </div>
      </div>
      <div className="ml-9 mt-2 flex items-center gap-3">
        {canComment && <button type="button" onClick={() => setReplying(true)} className="inline-flex items-center gap-1 text-[9px] font-bold text-violet-600"><Reply className="h-3 w-3" />Reply</button>}
        {replies.length > 0 && <button type="button" onClick={() => setExpanded((value) => !value)} className="inline-flex items-center gap-1 text-[9px] font-semibold text-slate-500">{expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}{replies.length} {replies.length === 1 ? "reply" : "replies"}</button>}
      </div>
      {expanded && replies.length > 0 && <div className="ml-9 mt-2 space-y-2 border-l border-slate-200 pl-3">{replies.map((reply) => <div key={reply.id} className="flex gap-2"><Avatar comment={reply} /><div><div className="flex gap-2"><strong className="text-[10px] text-slate-700">{reply.author_name || reply.author_email}</strong><span className="text-[9px] text-slate-400">{timeAgo(reply.created_at)}</span></div><p className="whitespace-pre-wrap text-[11px] leading-4 text-slate-600">{reply.body}</p></div></div>)}</div>}
      {replying && <div className="ml-9 mt-3"><Composer autoFocus label="Write a reply" value={draft} onChange={setDraft} onSend={sendReply} onCancel={() => setReplying(false)} busy={busy} error={error} /></div>}
      {!replying && error && <p role="alert" className="ml-9 mt-2 text-[10px] text-red-600">{error}</p>}
    </div>
  </article>;
}

export default function CommentPanel({ projectId, user, objects, onClose, onSelectObject = null, comments: externalComments = null, onCommentsChange = null, canComment = true }) {
  const [localComments, setLocalComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [selectedObjectId, setSelectedObjectId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const comments = externalComments || localComments;

  const load = useCallback(async () => {
    if (!projectId) return;
    try {
      const result = await commentClient.list(projectId);
      setLocalComments(result.comments || []);
      onCommentsChange?.(result.comments || []);
    } catch (nextError) { setError(nextError?.message || "Comments could not be loaded."); }
    finally { setLoading(false); }
  }, [onCommentsChange, projectId]);

  useEffect(() => {
    if (!projectId) return undefined;
    if (externalComments) { setLoading(false); return undefined; }
    void load();
    const unsubscribe = commentClient.subscribe(projectId, () => void load());
    const fallback = setInterval(() => { if (!document.hidden) void load(); }, 15_000);
    return () => { unsubscribe(); clearInterval(fallback); };
  }, [externalComments, load, projectId]);

  const roots = useMemo(() => comments.filter((comment) => !comment.parent_id), [comments]);
  const repliesByRoot = useMemo(() => comments.reduce((map, comment) => {
    if (comment.parent_id) map.set(comment.parent_id, [...(map.get(comment.parent_id) || []), comment]);
    return map;
  }, new Map()), [comments]);
  const objectOptions = objects.filter((object) => !["drawing", "pincomment"].includes(object.type) && object.x != null);

  const send = async () => {
    if (!newComment.trim() || !projectId) return;
    setBusy(true); setError("");
    try {
      const target = objects.find((object) => object.id === selectedObjectId);
      await commentClient.create(projectId, {
        body: newComment.trim(),
        objectId: target?.id || null,
        position: target ? {
          anchorKind: "object", localX: 1, localY: 0,
          lastWorldX: Number(target.x || 0) + Math.abs(Number(target.w || 100)), lastWorldY: Number(target.y || 0),
        } : { anchorKind: "canvas", worldX: 0, worldY: 0 },
      });
      setNewComment(""); setSelectedObjectId(""); await load();
    } catch (nextError) { setError(nextError?.message || "The comment could not be sent."); }
    finally { setBusy(false); }
  };

  return <aside className="canvas-side-panel flex w-[min(360px,94vw)] flex-shrink-0 flex-col overflow-hidden border-l border-slate-200 bg-slate-50" aria-label="Comments">
    <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3"><MessageCircle className="h-4 w-4 text-violet-600" /><div className="min-w-0 flex-1"><strong className="block text-xs text-slate-900">Comments</strong><span className="text-[9px] text-slate-400">{roots.length} {roots.length === 1 ? "thread" : "threads"}</span></div><button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close comments"><X className="h-4 w-4" /></button></header>
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">{loading ? <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />Loading comments</div> : roots.length ? roots.map((root) => <Thread key={root.id} root={root} replies={repliesByRoot.get(root.id) || []} currentUser={user} object={objects.find((object) => object.id === root.object_id)} onReload={load} onSelectObject={onSelectObject} canComment={canComment} />) : <div className="py-12 text-center text-xs text-slate-400"><MessageCircle className="mx-auto mb-2 h-7 w-7 opacity-30" />No comments yet.</div>}</div>
    {canComment && <footer className="space-y-2 border-t border-slate-200 bg-white p-3">
      <select value={selectedObjectId} onChange={(event) => setSelectedObjectId(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] text-slate-600"><option value="">General board comment</option>{objectOptions.map((object) => <option key={object.id} value={object.id}>On: {object.title || object.text?.slice(0, 30) || object.type}</option>)}</select>
      <Composer label="Add a comment" value={newComment} onChange={setNewComment} onSend={send} busy={busy} error={error} />
    </footer>}
  </aside>;
}
