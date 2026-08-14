import React, { useState, useEffect, useRef } from "react";
import { X, Send, Pin, Trash2, Check, Hand, ThumbsUp, Video, Users, MessageSquare, HelpCircle, FileText, Lock, Clapperboard, WifiOff } from "lucide-react";
import ScreenRecorder from "./ScreenRecorder";

const REACTIONS = ["👍", "👏", "🎉", "✅", "❌", "❓", "😂"];
const TABS = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "qa", label: "Q&A", icon: HelpCircle },
  { id: "notes", label: "Notes", icon: FileText },
  { id: "rec", label: "Rec", icon: Clapperboard },
  { id: "people", label: "People", icon: Users },
];

function Timer({ startedAt }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const mm = Math.floor(s / 60), hh = Math.floor(mm / 60);
  return <span className="font-mono text-[11px] text-white/80 tabular-nums">{hh > 0 ? `${hh}:` : ""}{String(mm % 60).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</span>;
}

const Avatar = ({ p, size = 7 }) => (
  <div className={`w-${size} h-${size} rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0`}
    style={{ background: p.color || "#7c3aed", width: size * 4, height: size * 4 }}>
    {(p.name || p.email || "?")[0].toUpperCase()}
  </div>
);

// Large live meeting interface: chat, Q&A, shared + private notes, participants,
// reactions, timer, host controls. Used by the presenter AND joined participants.
export default function MeetingPanel({ meeting, messages, participants, user, isHost, canEditSharedNotes = false, api, onClose, onEnded = null, onAddRecordingToCanvas }) {
  const [tab, setTab] = useState("chat");
  const [input, setInput] = useState("");
  const [question, setQuestion] = useState("");
  const [handUp, setHandUp] = useState(false);
  const [sendError, setSendError] = useState(false);
  const [summary, setSummary] = useState(null);
  const scrollRef = useRef(null);

  const chatMsgs = messages.filter(m => m.kind === "chat" || m.kind === "system");
  const questions = messages.filter(m => m.kind === "question").sort((a, b) => (b.upvotes?.length || 0) - (a.upvotes?.length || 0));
  const pinned = chatMsgs.filter(m => m.pinned);

  useEffect(() => {
    if (tab === "chat") scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [chatMsgs.length, tab]);

  const send = async () => {
    if (!input.trim()) return;
    const text = input.trim();
    setInput("");
    const ok = await api.sendMessage("chat", text);
    if (!ok) { // restore the message so it isn't lost
      setInput(text);
      setSendError(true);
      setTimeout(() => setSendError(false), 3500);
    }
  };

  const endMeeting = async () => {
    const s = await api.endMeeting();
    if (s) setSummary(s);
    onEnded?.();
  };

  // ── End-of-meeting summary ──
  if (summary) {
    const dur = Math.round((Date.parse(summary.ended_at || "") - Date.parse(summary.started_at || "")) / 60000);
    let ps = [];
    try { ps = JSON.parse(summary.participants || "[]"); } catch {}
    return (
      <div className="fixed right-4 top-16 bottom-20 w-[380px] z-[9994] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden" style={{ animation: "popIn 0.2s ease" }}>
        <div className="px-4 py-3 text-white" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
          <p className="text-sm font-bold">Meeting ended</p>
          <p className="text-[11px] text-white/70">{summary.title}</p>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs text-gray-600">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Duration", `${dur || "<1"} min`], ["People", ps.length], ["Messages", summary.messages?.filter(m => m.kind === "chat").length || 0]].map(([l, v]) => (
              <div key={l} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                <p className="text-base font-bold text-gray-800">{v}</p>
                <p className="text-[9px] font-semibold text-gray-400 uppercase">{l}</p>
              </div>
            ))}
          </div>
          {summary.notes && <div><p className="font-bold text-gray-700 mb-1">Notes</p><p className="whitespace-pre-wrap">{summary.notes}</p></div>}
          {summary.decisions && <div><p className="font-bold text-gray-700 mb-1">Decisions</p><p className="whitespace-pre-wrap">{summary.decisions}</p></div>}
          {summary.action_items && <div><p className="font-bold text-gray-700 mb-1">Action items</p><p className="whitespace-pre-wrap">{summary.action_items}</p></div>}
          <p className="text-[10px] text-gray-400">Notes, chat and participants are saved with this meeting.</p>
        </div>
        <div className="p-3 border-t border-gray-100">
          <button onClick={onClose} className="w-full py-2 rounded-xl bg-gray-900 text-white text-xs font-bold">Close</button>
        </div>
      </div>
    );
  }

  if (!meeting) return null;

  let recordings = [];
  try { recordings = JSON.parse(meeting.recordings || "[]"); } catch {}
  const saveRecording = (rec) => api.updateMeetingFields?.({ recordings: JSON.stringify([...recordings, rec]), recording_active: false });
  const deleteRecording = (id) => api.updateMeetingFields?.({ recordings: JSON.stringify(recordings.filter(r => r.id !== id)) });

  return (
    <div className="fixed right-4 top-16 bottom-20 w-[380px] z-[9994] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden" style={{ animation: "popIn 0.2s ease" }}>
      {/* Header */}
      <div className="px-4 py-3 flex items-center gap-2 text-white flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
        <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold truncate">{meeting.title}</p>
          <p className="text-[10px] text-white/60">Hosted by {meeting.host_name?.split(" ")[0]} · <Timer startedAt={meeting.started_at} /></p>
        </div>
        {meeting.recording_active && (
          <span className="flex items-center gap-1 text-[9px] font-bold bg-red-500/30 border border-red-300/40 px-1.5 py-0.5 rounded-full flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" style={{ animation: "livePulse 1.2s ease-in-out infinite" }} /> REC
          </span>
        )}
        {isHost ? (
          <button onClick={endMeeting} className="px-2.5 py-1.5 rounded-lg bg-red-500/80 hover:bg-red-500 text-[10px] font-bold transition-colors flex-shrink-0">
            End meeting
          </button>
        ) : (
          <button onClick={() => { api.leaveMeeting(); onClose(); }} className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold transition-colors flex-shrink-0">
            Leave
          </button>
        )}
        <button onClick={onClose} className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-colors flex-shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Host connection status */}
      {api.hostReconnecting && (
        <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-100 flex items-center gap-1.5 flex-shrink-0">
          <WifiOff className="w-3 h-3 text-amber-500 flex-shrink-0" />
          <p className="text-[10px] text-amber-800 font-medium">Host connection lost — reconnecting…</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-100 flex-shrink-0">
        {TABS.map(t => {
          const Icon = t.icon;
          const badge = t.id === "people" ? participants.length : t.id === "qa" ? questions.filter(q => !q.answered).length : 0;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex-1 flex items-center justify-center gap-1 py-2 text-[10px] font-bold transition-colors border-b-2 ${
                tab === t.id ? "border-purple-500 text-purple-700" : "border-transparent text-gray-400 hover:text-gray-600"
              }`}>
              <Icon className="w-3 h-3" /> {t.label}
              {badge > 0 && <span className="text-[8px] bg-purple-100 text-purple-700 rounded-full px-1">{badge}</span>}
            </button>
          );
        })}
      </div>

      {/* Chat */}
      {tab === "chat" && (
        <>
          {pinned.length > 0 && (
            <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-100 flex items-center gap-1.5 flex-shrink-0">
              <Pin className="w-3 h-3 text-amber-500 flex-shrink-0" />
              <p className="text-[10px] text-amber-800 truncate font-medium">{pinned[pinned.length - 1].text}</p>
            </div>
          )}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
            {chatMsgs.map(m => m.kind === "system" ? (
              <p key={m.id} className="text-center text-[9px] text-gray-400 py-0.5">{m.text}</p>
            ) : (
              <div key={m.id} className="flex gap-2 group">
                <Avatar p={{ name: m.user_name, color: m.user_color }} />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold text-gray-700">
                    {m.user_name} {m.user_email === meeting.host_email && <span className="text-purple-500">· host</span>}
                    <span className="text-gray-300 font-normal ml-1">{m.created_date ? new Date(m.created_date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""}</span>
                  </p>
                  <p className="text-xs text-gray-600 break-words">{m.text}</p>
                </div>
                {isHost && (
                  <div className="opacity-0 group-hover:opacity-100 flex gap-0.5 flex-shrink-0">
                    <button onClick={() => api.updateMessage(m.id, { pinned: !m.pinned })} className="p-1 text-gray-300 hover:text-amber-500"><Pin className="w-3 h-3" /></button>
                    <button onClick={() => api.updateMessage(m.id, { text: "(removed by host)", kind: "system" })} className="p-1 text-gray-300 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                  </div>
                )}
              </div>
            ))}
            {chatMsgs.length === 0 && <p className="text-center text-[10px] text-gray-300 py-6">No messages yet</p>}
          </div>
          {/* Reactions + input */}
          {meeting.reactions_enabled !== false && (
            <div className="flex items-center gap-1 px-3 py-1.5 border-t border-gray-50 flex-shrink-0">
              {REACTIONS.map(r => (
                <button key={r} onClick={() => api.sendMessage("reaction", r)} className="text-base hover:scale-125 transition-transform">{r}</button>
              ))}
              {isHost && (
                <button onClick={() => api.toggleSetting("reactions_enabled", false)} className="ml-auto text-[9px] text-gray-300 hover:text-gray-500">disable</button>
              )}
            </div>
          )}
          {sendError && (
            <p className="px-3 py-1 text-[10px] text-red-500 bg-red-50 border-t border-red-100 flex-shrink-0">Message failed to send — try again</p>
          )}
          <div className="p-2.5 border-t border-gray-100 flex gap-1.5 flex-shrink-0">
            {meeting.chat_enabled !== false ? (
              <>
                <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()}
                  placeholder="Message the meeting…"
                  className="flex-1 text-xs border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-200" />
                <button onClick={send} disabled={!input.trim()} className="p-2 rounded-xl text-white disabled:opacity-40" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <p className="flex-1 text-center text-[10px] text-gray-400 py-2">Chat is disabled by the host {isHost && <button onClick={() => api.toggleSetting("chat_enabled", true)} className="text-purple-600 font-semibold">— enable</button>}</p>
            )}
            {isHost && meeting.chat_enabled !== false && (
              <button onClick={() => api.toggleSetting("chat_enabled", false)} title="Disable chat" className="p-2 rounded-xl border border-gray-200 text-gray-300 hover:text-gray-500"><Lock className="w-3.5 h-3.5" /></button>
            )}
          </div>
        </>
      )}

      {/* Q&A */}
      {tab === "qa" && (
        <>
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
            {questions.length === 0 && <p className="text-center text-[10px] text-gray-300 py-6">No questions yet — ask away!</p>}
            {questions.map(q => {
              const upvoted = (q.upvotes || []).includes(user?.email);
              return (
                <div key={q.id} className={`p-2.5 rounded-xl border ${q.answered ? "bg-green-50/50 border-green-100" : "bg-gray-50 border-gray-100"}`}>
                  <div className="flex items-start gap-2">
                    <Avatar p={{ name: q.user_name, color: q.user_color }} size={6} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-bold text-gray-700">{q.user_name}</p>
                      <p className="text-xs text-gray-600">{q.text}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <button onClick={() => api.updateMessage(q.id, { upvotes: upvoted ? (q.upvotes || []).filter(e => e !== user?.email) : [...(q.upvotes || []), user?.email] })}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${upvoted ? "bg-purple-100 border-purple-200 text-purple-700" : "border-gray-200 text-gray-400"}`}>
                      <ThumbsUp className="w-2.5 h-2.5" /> {(q.upvotes || []).length}
                    </button>
                    {q.answered && <span className="text-[9px] font-bold text-green-600 flex items-center gap-0.5"><Check className="w-3 h-3" /> Answered</span>}
                    {isHost && !q.answered && (
                      <button onClick={() => api.updateMessage(q.id, { answered: true })} className="ml-auto text-[9px] font-semibold text-green-600 hover:text-green-800">Mark answered</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="p-2.5 border-t border-gray-100 space-y-1.5 flex-shrink-0">
            <div className="flex gap-1.5">
              <input value={question} onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && question.trim()) { api.sendMessage("question", question.trim(), { upvotes: [] }); setQuestion(""); } }}
                placeholder="Ask a question…"
                className="flex-1 text-xs border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-200" />
              <button onClick={() => { if (question.trim()) { api.sendMessage("question", question.trim(), { upvotes: [] }); setQuestion(""); } }}
                disabled={!question.trim()} className="p-2 rounded-xl text-white disabled:opacity-40" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <button onClick={() => {
                const v = !handUp; setHandUp(v); api.setHandRaised?.(v);
                if (v) api.sendMessage("question", "✋ raised their hand", { upvotes: [] });
              }}
              className={`w-full py-1.5 rounded-xl border text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors ${handUp ? "border-amber-300 bg-amber-50 text-amber-700" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}>
              <Hand className="w-3 h-3 text-amber-500" /> {handUp ? "Lower hand" : "Raise hand"}
            </button>
          </div>
        </>
      )}

      {/* Notes */}
      {tab === "notes" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {[["notes", "Shared notes"], ["decisions", "Decisions"], ["action_items", "Action items"]].map(([field, label]) => (
            <div key={field}>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">{label}{!canEditSharedNotes ? " (view only)" : ""}</p>
              <textarea value={meeting[field] || ""} onChange={e => api.saveNotes({ [field]: e.target.value })}
                readOnly={!canEditSharedNotes}
                rows={field === "notes" ? 5 : 3} placeholder={`Add ${label.toLowerCase()}… (autosaves)`}
                className="w-full text-xs border border-gray-200 rounded-xl px-2.5 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-purple-200 read-only:bg-gray-50 read-only:text-gray-500" />
            </div>
          ))}
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1"><Lock className="w-3 h-3" /> My private notes</p>
            <textarea value={meeting.presenter_notes || ""} onChange={e => api.saveNotes({ presenter_notes: e.target.value })}
              rows={4} placeholder="Only you can see these notes…"
              className="w-full text-xs border border-amber-200 bg-amber-50/40 rounded-xl px-2.5 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-amber-200" />
          </div>
        </div>
      )}

      {/* Screen recording */}
      {tab === "rec" && (
        <ScreenRecorder
          isHost={isHost}
          user={user}
          plan={user?.subscription_plan || "free"}
          workspaceId={meeting.workspace_id}
          projectId={meeting.project_id}
          recordings={recordings}
          onSaveRecording={saveRecording}
          onDeleteRecording={deleteRecording}
          onAddToCanvas={onAddRecordingToCanvas}
          onRecordingActive={(v) => api.updateMeetingFields?.({ recording_active: v })}
        />
      )}

      {/* People */}
      {tab === "people" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {participants.map(p => (
            <div key={p.email} className="flex items-center gap-2.5 py-1.5 px-2 rounded-xl hover:bg-gray-50">
              <Avatar p={p} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-gray-700 truncate">{p.name}</p>
                <p className="text-[9px] text-gray-400">Joined {p.joined_at ? new Date(p.joined_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""}</p>
              </div>
              {p.email === meeting.host_email && (
                <span className="text-[9px] font-bold text-purple-600 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-full flex items-center gap-1"><Video className="w-2.5 h-2.5" /> Presenter</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
