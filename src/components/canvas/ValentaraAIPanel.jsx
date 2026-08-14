import React, { useState, useRef, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { X, Send, Sparkles, Loader2 } from "lucide-react";
import UpgradeModal from "./UpgradeModal";

const PLAN_AI_LIMITS = { free: 50, pro: 500, ultra: 2500, enterprise: Infinity };
const AI_USAGE_KEY = "nexboard_ai_usage";

function getAIUsage() {
  try {
    const raw = localStorage.getItem(AI_USAGE_KEY);
    if (!raw) return { count: 0, month: new Date().toISOString().slice(0, 7) };
    const data = JSON.parse(raw);
    const currentMonth = new Date().toISOString().slice(0, 7);
    if (data.month !== currentMonth) return { count: 0, month: currentMonth };
    return data;
  } catch { return { count: 0, month: new Date().toISOString().slice(0, 7) }; }
}
function incrementAIUsage() {
  const usage = getAIUsage();
  const updated = { ...usage, count: usage.count + 1 };
  localStorage.setItem(AI_USAGE_KEY, JSON.stringify(updated));
  return updated.count;
}



function buildContext(project, objects, selectedIds) {
  const name = project?.name || "Untitled Project";
  const scope = selectedIds?.length > 0 ? objects.filter(o => selectedIds.includes(o.id)) : objects;
  const textContent = scope
    .filter(o => o.text || o.title || o.content)
    .slice(0, 40)
    .map(o => {
      if (o.type === "sticky") return `[Sticky] ${o.text || ""}`;
      if (o.type === "textbox") return `[Text] ${o.text || ""}`;
      if (o.type === "doc") return `[Doc: ${o.title || "Untitled"}] ${(o.content || "").replace(/<[^>]+>/g, " ").slice(0, 300)}`;
      if (o.type === "sheet") return `[Sheet: ${o.title || "Spreadsheet"}] rows: ${(o.rows || []).slice(0, 3).map(r => r.join(", ")).join(" | ")}`;
      if (o.type === "checklist") return `[Checklist: ${o.title || ""}] ${(o.items || []).map(i => `${i.done ? "✓" : "○"} ${i.text}`).join(", ")}`;
      if (o.type === "timeline") return `[Timeline: ${o.title || ""}] milestones: ${(o.milestones || []).map(m => `${m.title} (${m.date})`).join(", ")}`;
      return null;
    })
    .filter(Boolean)
    .join("\n");
  return `Project: "${name}" | Objects: ${scope.length} (${selectedIds?.length > 0 ? "selection" : "full board"})\n\n${textContent || "(Canvas is empty)"}`;
}

const SYSTEM_PROMPT = `You are Valentara AI 2.1, the intelligence layer embedded in NexBoard. You understand canvas content, documents, spreadsheets, timelines, graphs, and collaboration context. Be concise, practical, and professional. Use markdown formatting. Reference actual content from the workspace when you can.`;

function parseMarkdown(text) {
  if (!text) return null;
  const parts = text.split(/(\*\*.*?\*\*|`[^`]+`|\n)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`")) return <code key={i} className="bg-gray-100 px-1 rounded text-purple-700 font-mono text-[10px]">{p.slice(1, -1)}</code>;
    if (p === "\n") return <br key={i} />;
    return p;
  });
}

function AIMessage({ msg }) {
  if (msg.role === "user") return (
    <div className="flex justify-end">
      <div className="max-w-[88%] bg-gray-900 text-white rounded-2xl rounded-tr-sm px-3 py-2 text-xs leading-relaxed">{msg.content}</div>
    </div>
  );
  return (
    <div className="flex gap-2 items-start">
      <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
        <Sparkles className="w-2.5 h-2.5 text-white" />
      </div>
      <div className="max-w-[88%] text-gray-700 text-xs leading-relaxed bg-gray-50 rounded-2xl rounded-tl-sm border border-gray-100 px-3 py-2.5">
        {parseMarkdown(msg.content)}
      </div>
    </div>
  );
}

export default function ValentaraAIPanel({ project, objects, selectedIds, onClose, userPlan = "free" }) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: `**Valentara AI 2.1** — I can see your canvas.\n\nAsk me anything: summarize the board, extract action items, build a roadmap, explain a concept, suggest next steps, or just brainstorm.`
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [usageCount, setUsageCount] = useState(() => getAIUsage().count);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  const limit = PLAN_AI_LIMITS[userPlan] ?? 50;

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const sendMessage = useCallback(async (text) => {
    if (!text.trim() || loading) return;
    // Check monthly limit
    const usage = getAIUsage();
    if (usage.count >= limit) {
      setShowUpgrade(true);
      return;
    }
    setMessages(prev => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    const context = buildContext(project, objects, selectedIds);
    try {
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: `${SYSTEM_PROMPT}\n\nWorkspace context:\n${context}\n\nUser: ${text}`
      });
      const newCount = incrementAIUsage();
      setUsageCount(newCount);
      const content = typeof response === "string" ? response : (response?.content || JSON.stringify(response));
      setMessages(prev => [...prev, { role: "assistant", content }]);
      // Warn at 80% of limit
      if (newCount >= Math.floor(limit * 0.8) && newCount < limit) {
        setMessages(prev => [...prev, { role: "assistant", content: `⚠️ You've used ${newCount}/${limit} AI requests this month.` }]);
      }
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Something went wrong. Please try again." }]);
    }
    setLoading(false);
  }, [loading, project, objects, selectedIds, limit]);

  const clearChat = () => setMessages([{ role: "assistant", content: `**Valentara AI 2.1** — Ready. What do you need?` }]);

  return (
    <div className="flex flex-col bg-white border-l border-gray-100 flex-shrink-0 overflow-hidden"
      style={{ width: 320, animation: "slideInRight 0.2s ease" }}>
      <style>{`@keyframes slideInRight { from { opacity:0; transform:translateX(12px) } to { opacity:1; transform:translateX(0) } }`}</style>

      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <div className="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
          <Sparkles className="w-3.5 h-3.5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-gray-900 leading-none">Valentara AI</p>
          <p className="text-[10px] text-violet-500 font-medium mt-0.5 leading-none">
            {selectedIds?.length > 0 ? `${selectedIds.length} objects selected` : `${objects?.length || 0} objects on board`}
          </p>
        </div>
        <button onClick={clearChat} className="text-[10px] text-gray-400 hover:text-gray-600 transition-colors px-1.5 py-0.5 rounded hover:bg-gray-100">
          Clear
        </button>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 flex-shrink-0 transition-colors">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 scroll-smooth">
        {messages.map((msg, i) => <AIMessage key={i} msg={msg} />)}
        {loading && (
          <div className="flex gap-2 items-start">
            <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0"
              style={{ background: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
              <Sparkles className="w-2.5 h-2.5 text-white" />
            </div>
            <div className="bg-gray-50 border border-gray-100 rounded-2xl rounded-tl-sm px-3 py-2.5 flex items-center gap-1.5">
              {[0, 150, 300].map(d => (
                <div key={d} className="w-1.5 h-1.5 rounded-full bg-violet-300 animate-bounce" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-gray-100 flex-shrink-0">
        <div className="flex items-end gap-2 bg-gray-50 rounded-xl border border-gray-200 focus-within:border-violet-300 focus-within:ring-2 focus-within:ring-violet-100 transition-all px-3 py-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
            placeholder="Ask anything about your workspace…"
            rows={1}
            className="flex-1 bg-transparent text-xs text-gray-800 placeholder-gray-400 focus:outline-none resize-none"
            style={{ maxHeight: 80 }}
          />
          <button onClick={() => sendMessage(input)} disabled={!input.trim() || loading}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all flex-shrink-0 disabled:opacity-30 hover:scale-110"
            style={{ background: "linear-gradient(135deg, #7c3aed, #1e3a5f)" }}>
            {loading ? <Loader2 className="w-3 h-3 text-white animate-spin" /> : <Send className="w-3 h-3 text-white" />}
          </button>
        </div>
        <p className="text-[9px] text-gray-300 text-center mt-1.5 font-medium">Shift+Enter for new line · {usageCount}/{limit === Infinity ? "∞" : limit} this month</p>
      </div>
      {showUpgrade && (
        <UpgradeModal
          feature={`More than ${limit} AI requests/month`}
          requiredPlan={userPlan === "free" ? "pro" : "ultra"}
          onClose={() => setShowUpgrade(false)}
        />
      )}
    </div>
  );
}