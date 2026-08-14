import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { X, Send, MessageCircle } from "lucide-react";

export default function ChatPanel({ projectId, user, onClose }) {
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    loadMessages();
    const unsub = base44.entities.ChatMessage.subscribe(() => loadMessages());
    return () => unsub();
  }, [projectId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadMessages = async () => {
    const msgs = await base44.entities.ChatMessage.filter({ project_id: projectId }, "created_date", 100).catch(() => []);
    setMessages(msgs || []);
    setLoading(false);
  };

  const sendMessage = async () => {
    if (!newMsg.trim()) return;
    const text = newMsg.trim();
    setNewMsg("");
    await base44.entities.ChatMessage.create({
      project_id: projectId,
      message: text,
      user_name: user?.full_name || user?.email || "Anonymous",
      user_email: user?.email || "",
      user_color: user?.profile_color || "#8b5cf6",
    }).catch(() => {});
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return "just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const groupedMessages = messages.reduce((groups, msg) => {
    const last = groups[groups.length - 1];
    if (last && last.email === msg.user_email && last.messages.length < 5) {
      last.messages.push(msg);
    } else {
      groups.push({ email: msg.user_email, name: msg.user_name, color: msg.user_color, messages: [msg] });
    }
    return groups;
  }, []);

  return (
    <div className="canvas-side-panel w-72 flex flex-col bg-white border-l border-gray-100 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0" style={{ background: "linear-gradient(to right, #faf5ff, #f5f8ff)" }}>
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-purple-500" />
          <span className="text-sm font-bold text-gray-800">Team Chat</span>
          {messages.length > 0 && (
            <span className="text-xs text-gray-400">({messages.length})</span>
          )}
        </div>
        <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors" aria-label="Close team chat">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {loading ? (
          <div className="text-xs text-gray-400 text-center py-4">Loading messages...</div>
        ) : groupedMessages.length === 0 ? (
          <div className="text-center py-10">
            <MessageCircle className="w-10 h-10 text-gray-200 mx-auto mb-2" />
            <p className="text-xs text-gray-400 leading-relaxed">No messages yet.<br />Start the conversation!</p>
          </div>
        ) : groupedMessages.map((group, gi) => {
          const isMe = group.email === user?.email;
          return (
            <div key={gi} className={`flex gap-2 ${isMe ? "flex-row-reverse" : ""}`}>
              <div className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold mt-0.5 shadow-sm"
                style={{ background: group.color || "#8b5cf6" }}>
                {(group.name || "?")[0].toUpperCase()}
              </div>
              <div className={`flex flex-col gap-0.5 max-w-[78%] ${isMe ? "items-end" : "items-start"}`}>
                {!isMe && <p className="text-[10px] text-gray-400 ml-1 font-medium">{group.name}</p>}
                {group.messages.map((msg, mi) => (
                  <div key={mi} className={`px-3 py-2 rounded-2xl text-xs text-gray-800 max-w-full break-words ${isMe ? "rounded-tr-sm" : "rounded-tl-sm"}`}
                    style={{ background: isMe ? "linear-gradient(135deg, #ede9fe, #dbeafe)" : "#f3f4f6" }}>
                    {msg.message}
                  </div>
                ))}
                <p className="text-[9px] text-gray-300 mx-1">{formatTime(group.messages[group.messages.length - 1].created_date)}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex items-center gap-2 p-3 border-t border-gray-100 flex-shrink-0">
        <input
          ref={inputRef}
          value={newMsg}
          onChange={e => setNewMsg(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
          placeholder="Message team..."
          className="flex-1 text-xs px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-300"
        />
        <button
          onClick={sendMessage}
          disabled={!newMsg.trim()}
          className="p-2 rounded-xl text-white transition-all hover:shadow-md disabled:opacity-40 flex-shrink-0"
          style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
