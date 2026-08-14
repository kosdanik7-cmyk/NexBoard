import React, { useState, useRef, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Send, Loader, X, Paperclip, RotateCcw, Brain, History, Camera, AlertCircle, CheckCircle2, MessageCircle, Wand2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { AI_VERSION, AI_REQUESTS } from "@/components/profile/planConfig";
import { buildCanvasContext } from "./ai/aiContext";
import { buildSystemPrompt, RESPONSE_SCHEMA } from "./ai/aiSchema";
import { computeNextObjects, summarizePlan, countAffected, changeTypesOf } from "./ai/aiApply";
import { loadMemories, rememberMemory, forgetMemory } from "./ai/aiMemory";
import ActionPlanCard from "./ai/ActionPlanCard";
import ClarifyCard from "./ai/ClarifyCard";
import MemoryPanel from "./ai/MemoryPanel";
import ActivityPanel from "./ai/ActivityPanel";
import { parseUndo, applyUndo } from "./ai/aiUndo";
import { exportCanvasBlob } from "./exportCanvas.jsx";

// Valentara emblem — used as the assistant avatar throughout the chat
const VALENTARA_LOGO = "/valentara-logo-transparent.png";

function BotAvatar({ size = 28, className = "" }) {
  return (
    <div className={`rounded-xl overflow-hidden flex-shrink-0 ring-1 ring-black/10 shadow-sm bg-black ${className}`}
      style={{ width: size, height: size }}>
      <img src={VALENTARA_LOGO} alt="Valentara AI" className="w-full h-full object-contain" />
    </div>
  );
}

const getMonthKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const MAX_REQUESTS = AI_REQUESTS;

const WELCOME = "Hi! I'm Valentara AI. I can discuss and summarize everything on your board, build new scenes, edit existing objects, create tasks and code, connect related items, and remember your preferences. Use the camera button whenever you want me to verify the board visually. For big changes I'll show you a plan to approve first.";

export default function ValentaraAIPanelV2({
  project,
  objects,
  selectedIds,
  onClose,
  userPlan,
  onAddObject,
  onUpdateObject,
  onApplyBulkPositions,
  centerCoords,
  user,
  projectId: projectIdProp,
  pan,
  zoom,
  activeTool = "select",
  comments = [],
  meetingMessages = [],
  onTransaction,
  onHighlight,
  bgStyle = "dots",
}) {
  const planKey = userPlan || "free";
  const maxRequests = MAX_REQUESTS[planKey] || 50;
  const monthKey = getMonthKey();

  const [usageRecord, setUsageRecord] = useState(null);
  const [usageLoaded, setUsageLoaded] = useState(false);
  const [convRecord, setConvRecord] = useState(null);
  const [messages, setMessages] = useState([]);
  const [convLoaded, setConvLoaded] = useState(false);
  const [memories, setMemories] = useState({ project: [], global: [] });
  const [relationships, setRelationships] = useState([]);
  const [showMemory, setShowMemory] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [aiMode, setAiMode] = useState("act");

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [attachError, setAttachError] = useState("");
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const inputRef = useRef(null);
  const messagesRef = useRef([]);
  const userEmail = user?.email;
  const projectId = projectIdProp || project?.id;

  useEffect(() => { messagesRef.current = messages; }, [messages]);

  const refreshMemories = useCallback(() => {
    loadMemories(userEmail, projectId).then(setMemories).catch(() => {});
  }, [userEmail, projectId]);

  // Load usage + conversation + memories + relationships on mount
  useEffect(() => {
    if (!userEmail || !projectId) {
      setUsageLoaded(true);
      setConvLoaded(true);
      setMessages([{ role: "assistant", content: WELCOME }]);
      return;
    }

    base44.entities.AIUsage.filter({ user_email: userEmail, month_key: monthKey })
      .then(records => { setUsageRecord(records?.[0] || null); setUsageLoaded(true); })
      .catch(() => setUsageLoaded(true));

    base44.entities.AIConversation.filter({ user_email: userEmail })
      .then(records => {
        const rec = records?.[0] || null;
        setConvRecord(rec);
        if (rec?.messages) {
          try {
            const parsed = JSON.parse(rec.messages);
            if (parsed.length > 0) { setMessages(parsed); setConvLoaded(true); return; }
          } catch {}
        }
        setMessages([{ role: "assistant", content: WELCOME }]);
        setConvLoaded(true);
      })
      .catch(() => { setMessages([{ role: "assistant", content: WELCOME }]); setConvLoaded(true); });

    refreshMemories();
    base44.entities.ObjectRelationship.filter({ project_id: projectId })
      .then(recs => setRelationships(recs || []))
      .catch(() => {});
  }, [userEmail, projectId, monthKey, refreshMemories]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const [pendingUsed, setPendingUsed] = useState(0);
  const requestsUsed = (usageRecord?.requests_used || 0) + pendingUsed;
  const requestsLeft = Math.max(0, maxRequests - requestsUsed);

  const persistMessages = useCallback(async (msgs) => {
    if (!userEmail) return;
    const json = JSON.stringify(msgs);
    try {
      if (convRecord) {
        await base44.entities.AIConversation.update(convRecord.id, { messages: json });
      } else {
        const created = await base44.entities.AIConversation.create({ user_email: userEmail, project_id: "global", messages: json });
        setConvRecord(created);
      }
    } catch {}
  }, [userEmail, convRecord]);

  const incrementUsage = useCallback(async () => {
    if (!userEmail) return;
    setPendingUsed(p => p + 1);
    try {
      const records = await base44.entities.AIUsage.filter({ user_email: userEmail, month_key: monthKey });
      const existing = records?.[0];
      if (existing) {
        const updated = await base44.entities.AIUsage.update(existing.id, { requests_used: (existing.requests_used || 0) + 1 });
        setUsageRecord(updated);
      } else {
        const created = await base44.entities.AIUsage.create({ user_email: userEmail, month_key: monthKey, requests_used: 1 });
        setUsageRecord(created);
      }
      setPendingUsed(0);
    } catch (e) {
      console.error("AIUsage increment failed:", e?.message);
    }
  }, [userEmail, monthKey]);

  const attachFiles = async (files, boardCapture = false) => {
    setAttachError("");
    if (!boardCapture && planKey === "free") {
      setAttachError("File analysis is available on Pro, Ultra, Business, and Enterprise. The board screenshot button works on every plan.");
      return;
    }
    for (const file of files) {
      const localId = `attachment_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
      setAttachedFiles(prev => [...prev, { id: localId, name: file.name, status: "uploading", previewUrl, boardCapture }]);
      try {
        const { file_url, asset_id } = await base44.integrations.Core.UploadFile({ file, ...(boardCapture ? { purpose: "ai_board_capture" } : {}) });
        setAttachedFiles(prev => prev.map(item => item.id === localId ? { ...item, status: "ready", url: file_url, asset_id } : item));
      } catch (error) {
        setAttachedFiles(prev => prev.filter(item => item.id !== localId));
        setAttachError(error?.message || `Could not attach ${file.name}.`);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
      }
    }
  };

  const handleFileAttach = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await attachFiles(files);
  };

  const captureBoard = async () => {
    setAttachError("");
    try {
      const { blob } = await exportCanvasBlob({
        objects,
        bgStyle,
        region: null,
        resolution: 1,
        format: "png",
        quality: 0.9,
        projectName: project?.name || "nexboard",
      });
      const file = new File([blob], `board-${Date.now()}.png`, { type: "image/png" });
      await attachFiles([file], true);
    } catch (error) {
      setAttachError(error?.message || "Valentara could not capture the board.");
    }
  };

  const handleReset = async () => {
    const welcomeMsg = [{ role: "assistant", content: "Chat reset! Tell me what to build or change and I'll take it from there." }];
    setMessages(welcomeMsg);
    setShowResetConfirm(false);
    if (convRecord) await base44.entities.AIConversation.delete(convRecord.id).catch(() => {});
    setConvRecord(null);
  };

  // ─── Execute an action (creations + operations + organize) as one transaction ──
  const runPlan = async (plan) => {
    /** @type {any} */
    let result = null;
    if (onTransaction) {
      onTransaction(prev => {
        result = computeNextObjects({
          prevObjects: prev,
          specs: plan.objects || [],
          groups: plan.groups || [],
          operations: plan.operations || [],
          center: centerCoords,
        });
        return result.next;
      });
    }
    if (!result) throw new Error("Could not apply changes");

    // Persist structured relationships
    for (const r of result.relationships) {
      base44.entities.ObjectRelationship.create({
        project_id: projectId, created_by: userEmail || "", automatic: true, ...r,
      }).then(rec => setRelationships(prev => [...prev, rec])).catch(() => {});
    }
    // Persist memory side effects
    if (result.memoryOps.length) {
      for (const m of result.memoryOps) {
        if (m.op === "remember") await rememberMemory({ userEmail, projectId, content: m.content, scope: m.scope }).catch(() => {});
        if (m.op === "forget") await forgetMemory({ userEmail, projectId, content: m.content }).catch(() => {});
      }
      refreshMemories();
    }
    onHighlight?.([...result.changedIds, ...result.createdIds]);
    return result;
  };

  const appliedNoteFor = (result) => {
    const bits = [];
    if (result.createdIds.length) bits.push(`${result.createdIds.length} created`);
    if (result.changedIds.length) bits.push(`${result.changedIds.length} updated`);
    if (result.deletedIds.length) bits.push(`${result.deletedIds.length} removed`);
    return bits.length ? `Done — ${bits.join(", ")}.` : "Done.";
  };

  const updateAIAction = (actionId, data) => {
    if (actionId) base44.entities.AIAction.update(actionId, data).catch(() => {});
  };

  const createAIAction = async (data) => {
    if (!projectId || !userEmail) return null;
    return base44.entities.AIAction.create({ project_id: projectId, user_email: userEmail, ...data }).catch(() => null);
  };

  const undoDataOf = (result) => {
    try {
      const json = JSON.stringify(result.undo);
      return json.length < 120000 ? json : "";
    } catch { return ""; }
  };

  const setMsgPlan = useCallback((idx, patch) => {
    setMessages(prev => {
      const next = prev.map((m, i) => i === idx && m.plan ? { ...m, plan: { ...m.plan, ...patch } } : m);
      persistMessages(next);
      return next;
    });
  }, [persistMessages]);

  // ─── Plan card actions ─────────────────────────────────────────────────────
  const approvePlan = async (idx) => {
    const msg = messagesRef.current[idx];
    if (!msg?.plan || msg.plan.status !== "proposed") return;
    setMsgPlan(idx, { status: "applying" });
    updateAIAction(msg.plan.actionId, { status: "applying" });
    try {
      const result = await runPlan(msg.plan);
      setMsgPlan(idx, { status: "applied", appliedNote: appliedNoteFor(result) });
      updateAIAction(msg.plan.actionId, {
        status: "complete",
        affected_count: result.changedIds.length + result.createdIds.length + result.deletedIds.length,
        undo_data: undoDataOf(result),
      });
    } catch (e) {
      console.error("AI plan apply failed:", e?.message);
      setMsgPlan(idx, { status: "failed" });
      updateAIAction(msg.plan.actionId, { status: "failed", error: e?.message || "unknown" });
    }
  };

  const cancelPlan = (idx) => {
    const msg = messagesRef.current[idx];
    if (!msg?.plan || msg.plan.status !== "proposed") return;
    setMsgPlan(idx, { status: "cancelled" });
    updateAIAction(msg.plan.actionId, { status: "cancelled" });
  };

  const modifyPlan = (idx) => {
    setInput("Modify the plan: ");
    inputRef.current?.focus();
  };

  // ─── Undo one specific AI action (leaves later manual changes intact) ──────
  const undoAIAction = async (action) => {
    const undo = parseUndo(action);
    if (!undo || !onTransaction) return false;
    let restored = null;
    onTransaction(prev => {
      const r = applyUndo(prev, undo);
      restored = r.restoredIds;
      return r.next;
    });
    if (restored == null) return false;
    onHighlight?.(restored);
    updateAIAction(action.id, { status: "undone" });
    return true;
  };

  const undoPlan = async (idx) => {
    const msg = messagesRef.current[idx];
    const actionId = msg?.plan?.actionId;
    if (!actionId) return;
    const recs = await base44.entities.AIAction.filter({ id: actionId }).catch(() => []);
    const action = recs?.[0];
    if (!action?.undo_data) return;
    const ok = await undoAIAction(action);
    if (ok) setMsgPlan(idx, { status: "undone" });
  };

  const answerClarify = (idx, answerText) => {
    setMessages(prev => {
      const next = prev.map((m, i) => i === idx && m.clarify ? { ...m, clarify: { ...m.clarify, answered: true } } : m);
      persistMessages(next);
      return next;
    });
    sendMessage(answerText);
  };

  // ─── Send a message to Valentara ───────────────────────────────────────────
  const sendMessage = async (userText) => {
    if (!userText.trim() || loading || requestsLeft <= 0) return;

    if (attachedFiles.some(file => file.status === "uploading")) {
      setAttachError("Wait for the board context to finish attaching.");
      return;
    }
    const files = attachedFiles.filter(file => file.status === "ready");
    const newMessages = [...messagesRef.current, { role: "user", content: userText, files }];
    setMessages(newMessages);
    setLoading(true);
    setAttachedFiles([]);

    await incrementUsage();

    try {
      const canvasContext = buildCanvasContext({
        project, objects, selectedIds, pan, zoom, activeTool, comments, meetingMessages, relationships,
        projectMemories: memories.project, globalMemories: memories.global,
      });
      const systemPrompt = buildSystemPrompt(canvasContext);

      const recentHistory = newMessages.slice(-12);
      const historyText = recentHistory.slice(0, -1).map(m => `${m.role === "user" ? "USER" : "ASSISTANT"}: ${m.content}`).join("\n\n");
      const fullPrompt = `${systemPrompt}\n\n${historyText ? `CONVERSATION HISTORY:\n${historyText}\n\n` : ""}USER: ${userText}`;

      const transmissibleFiles = (files || []).filter((file) => file.asset_id);
      const assetIds = transmissibleFiles.map(f => f.asset_id);
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: fullPrompt,
        ...(assetIds.length > 0 ? { asset_ids: assetIds } : {}),
        ...(transmissibleFiles.length > 0 ? { file_kinds: transmissibleFiles.map((file) => file.boardCapture ? "screenshot" : "file") } : {}),
        mode: aiMode,
        response_json_schema: RESPONSE_SCHEMA,
        workspace_id: project?.workspace_id || user?.default_workspace_id,
        project_id: projectId,
      });

      let parsed = null;
      if (response && typeof response === "object") parsed = response;
      else if (typeof response === "string") { try { parsed = JSON.parse(response); } catch {} }
      if (!parsed) parsed = { reply: typeof response === "string" ? response : "Something went wrong.", mode: "chat" };

      const reply = parsed.reply || "";
      const mode = aiMode === "discussion" ? "chat" : (parsed.mode || "chat");
      const questions = Array.isArray(parsed.questions) ? parsed.questions.filter(q => q?.question) : [];
      const operations = aiMode === "discussion" ? [] : (Array.isArray(parsed.operations) ? parsed.operations : []);
      const specs = aiMode === "discussion" ? [] : (Array.isArray(parsed.objects) ? parsed.objects : []);
      const groups = aiMode === "discussion" ? [] : (Array.isArray(parsed.groups) ? parsed.groups : []);
      const boardObjectIds = new Set((objects || []).map((object) => object.id));
      const commentById = new Map((comments || []).map((comment) => [comment.id, comment]));
      const sources = (Array.isArray(parsed.sources) ? parsed.sources : [])
        .map((source) => source?.commentId && !source.objectId ? { ...source, objectId: commentById.get(source.commentId)?.object_id || null } : source)
        .filter((source) => source?.label && ((!source.objectId && source.commentId && commentById.has(source.commentId)) || (source.objectId && boardObjectIds.has(source.objectId))))
        .slice(0, 8)
        .map((source) => ({
          kind: String(source.kind || "object").slice(0, 20), objectId: source.objectId || null, commentId: source.commentId || null,
          page: Number.isFinite(source.page) ? source.page : null, tab: source.tab ? String(source.tab).slice(0, 80) : null,
          range: source.range ? String(source.range).slice(0, 40) : null, slideIndex: Number.isFinite(source.slideIndex) ? source.slideIndex : null,
          itemId: source.itemId ? String(source.itemId).slice(0, 120) : null, label: String(source.label).slice(0, 80),
        }));
      const actionful = operations.length > 0 || specs.length > 0 || groups.length > 0;

      let assistantMsg;

      if (mode === "clarify" && questions.length > 0) {
        // Interactive clarification card
        assistantMsg = { role: "assistant", content: reply || "I need a bit more detail:", sources, clarify: { questions, answered: false } };

      } else if (actionful) {
        const { affected, deletes, converts } = countAffected({ operations, objects: specs, groups });
        const steps = summarizePlan({ operations, objects: specs, groups });
        const needsApproval = mode === "plan" || deletes > 0 || converts > 0 || affected > 3;
        const planObj = {
          title: parsed.plan_title || (needsApproval ? "Valentara AI wants to make these changes" : "Changes"),
          summary: parsed.plan_summary || "",
          steps, operations, objects: specs, groups,
          status: "proposed",
        };

        if (needsApproval) {
          const rec = await createAIAction({
            title: planObj.title, prompt: userText, summary: planObj.summary,
            plan: JSON.stringify({ operations, objects: specs, groups }).slice(0, 100000),
            status: "awaiting_approval", affected_count: affected,
            change_types: changeTypesOf({ operations, objects: specs, groups }),
          });
          planObj.actionId = rec?.id;
          assistantMsg = { role: "assistant", content: reply, sources, plan: planObj };
        } else {
          // Small, harmless action — apply immediately
          try {
            const result = await runPlan(planObj);
            planObj.status = "applied";
            planObj.appliedNote = appliedNoteFor(result);
            const rec = await createAIAction({
              title: planObj.title === "Changes" ? (steps[0] || "Quick change") : planObj.title,
              prompt: userText, summary: planObj.summary, status: "complete",
              affected_count: result.changedIds.length + result.createdIds.length + result.deletedIds.length,
              change_types: changeTypesOf({ operations, objects: specs, groups }),
              undo_data: undoDataOf(result),
              plan: JSON.stringify({ operations, objects: specs, groups }).slice(0, 100000),
            });
            planObj.actionId = rec?.id;
          } catch (e) {
            console.error("AI apply failed:", e?.message);
            planObj.status = "failed";
          }
          assistantMsg = { role: "assistant", content: reply || "Done!", sources, plan: planObj };
        }

      } else {
        assistantMsg = { role: "assistant", content: reply || "Done!", sources };
      }

      const finalMsgs = [...newMessages, assistantMsg];
      setMessages(finalMsgs);
      await persistMessages(finalMsgs);
    } catch (err) {
      console.error("Valentara error:", err?.message);
      const errMsg = { role: "assistant", content: `I couldn't finish that request. ${err?.message || "Please retry in a moment."}` };
      const finalMsgs = [...newMessages, errMsg];
      setMessages(finalMsgs);
      await persistMessages(finalMsgs);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    sendMessage(text);
  };

  const usagePct = Math.min(100, (requestsUsed / maxRequests) * 100);
  const usageColor = usagePct > 85 ? "bg-red-400" : usagePct > 60 ? "bg-amber-400" : "bg-green-400";

  if (!convLoaded || !usageLoaded) {
    return (
      <div className="fixed right-0 top-16 bottom-0 w-[420px] max-w-full bg-white border-l border-gray-200 shadow-2xl flex items-center justify-center z-40">
        <Loader className="w-6 h-6 text-purple-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="fixed right-0 top-16 bottom-0 w-[440px] max-w-full bg-gradient-to-b from-white via-white to-indigo-50/40 border-l border-gray-200/80 shadow-2xl flex flex-col z-40"
      style={{ animation: "vSlideIn 0.28s cubic-bezier(0.22,1,0.36,1)" }}>
      <style>{`
        @keyframes vSlideIn { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes vMsgIn { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        .v-msg { animation: vMsgIn 0.26s cubic-bezier(0.22,1,0.36,1) both; }
      `}</style>

      {/* Header */}
      <div className="relative flex items-center justify-between px-4 py-3.5 border-b border-black/5 bg-gradient-to-r from-[#1a1530] via-[#241a45] to-[#1e1638] flex-shrink-0 overflow-hidden">
        <div className="absolute inset-0 opacity-30" style={{ background: "radial-gradient(circle at 18% 0%, rgba(168,140,255,0.45), transparent 55%)" }} />
        <div className="relative flex items-center gap-2.5">
          <BotAvatar size={34} className="ring-amber-300/40" />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm text-white">Valentara AI</span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-white/20 text-white tracking-wide">{AI_VERSION.replace("Valentara AI ", "")}</span>
            </div>
            <span className={`text-[9px] font-semibold tracking-wide ${planKey === "ultra" ? "text-blue-100" : planKey === "pro" ? "text-purple-100" : "text-white/70"}`}>
              {planKey.toUpperCase()} · {planKey === "free" ? "CORE" : planKey === "pro" ? "ADVANCED" : "FRONTIER"}
            </span>
          </div>
        </div>
        <div className="relative flex items-center gap-1">
          <button onClick={() => setShowActivity(true)} title="AI Activity"
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-colors">
            <History className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setShowMemory(true)} title="AI Memory"
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-colors">
            <Brain className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setShowResetConfirm(true)} title="Reset conversation"
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-colors">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Usage bar */}
      <div className="px-4 py-2.5 border-b border-gray-100 bg-white/60 backdrop-blur flex-shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-medium text-gray-500">Monthly AI requests</span>
          <span className={`text-[10px] font-bold ${requestsLeft === 0 ? "text-red-500" : "text-gray-700"}`}>
            {requestsUsed} <span className="text-gray-400 font-medium">/ {maxRequests}</span>
          </span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-500 ${usageColor}`} style={{ width: `${usagePct}%` }} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" aria-label="Valentara mode">
          <button type="button" onClick={() => setAiMode("act")} className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-bold transition ${aiMode === "act" ? "bg-white text-violet-700 shadow-sm" : "text-gray-500"}`}><Wand2 className="h-3 w-3" /> Create & edit</button>
          <button type="button" onClick={() => setAiMode("discussion")} className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-bold transition ${aiMode === "discussion" ? "bg-white text-violet-700 shadow-sm" : "text-gray-500"}`}><MessageCircle className="h-3 w-3" /> Discussion only</button>
        </div>
      </div>

      {/* Reset confirm */}
      {showResetConfirm && (
        <div className="mx-4 mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl flex-shrink-0">
          <p className="text-xs text-amber-800 font-semibold mb-2">Reset this conversation?</p>
          <p className="text-xs text-amber-600 mb-3">Chat history will be cleared. Your memories and credit usage won't be affected.</p>
          <div className="flex gap-2">
            <button onClick={handleReset} className="flex-1 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 transition-colors">Reset</button>
            <button onClick={() => setShowResetConfirm(false)} className="flex-1 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-700 text-xs font-semibold hover:bg-amber-50 transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-gradient-to-b from-gray-50/40 to-transparent">
        {messages.map((msg, idx) => (
          <div key={idx} className={`v-msg flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            {msg.role === "assistant" && (
              <BotAvatar size={26} className="mr-2 mt-0.5" />
            )}
            <div className={`${msg.plan || msg.clarify ? "flex-1 min-w-0" : "max-w-[80%]"}`}>
              {(msg.content || msg.role === "user") && (
                <div className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm ${
                  msg.role === "user"
                    ? "bg-gradient-to-br from-[#241a45] to-[#3a2a6b] text-white rounded-br-md ml-auto w-fit max-w-full"
                    : "bg-white text-gray-800 border border-gray-100 rounded-bl-md"
                }`}>
                  {msg.role === "assistant" ? (
                    <ReactMarkdown
                      className="prose prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0 prose-headings:my-1"
                      components={{
                        code: ({ className, children }) => className
                          ? <code className={`${className} text-green-300 text-xs font-mono`}>{children}</code>
                          : <code className="px-1 py-0.5 bg-gray-200 rounded text-xs font-mono">{children}</code>,
                        pre: ({ children }) => <pre className="bg-gray-800 rounded-lg p-2 overflow-x-auto my-2">{children}</pre>,
                      }}>
                      {msg.content}
                    </ReactMarkdown>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}
                  {msg.files?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.files.map(f => (
                        f.previewUrl ? (
                          <img key={f.id || f.name} src={f.previewUrl} alt={f.boardCapture ? "Captured NexBoard canvas" : f.name} className="max-h-28 max-w-full rounded-lg border border-white/20 object-contain" />
                        ) : <span key={f.id || f.name} className="text-[10px] bg-white/20 rounded-md px-1.5 py-0.5">{f.name}</span>
                      ))}
                    </div>
                  )}
                  {msg.role === "assistant" && msg.sources?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-gray-100 pt-2" aria-label="Board sources">
                      {msg.sources.map((source) => (
                        <button
                          key={source.objectId}
                          type="button"
                          onClick={() => source.objectId && onHighlight?.([source.objectId])}
                          className="max-w-full truncate rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-700 transition hover:border-violet-300 hover:bg-violet-100 focus:outline-none focus:ring-2 focus:ring-violet-400"
                          title={source.objectId ? `Show ${source.label} on the board` : source.label}
                        >
                          {source.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {msg.clarify && (
                <ClarifyCard clarify={msg.clarify} onSubmit={(txt) => answerClarify(idx, txt)} />
              )}
              {msg.plan && (
                <ActionPlanCard
                  plan={msg.plan}
                  onApprove={() => approvePlan(idx)}
                  onModify={() => modifyPlan(idx)}
                  onCancel={() => cancelPlan(idx)}
                  onUndo={() => undoPlan(idx)}
                />
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="v-msg flex justify-start items-center gap-2">
            <BotAvatar size={26} />
            <div className="bg-white border border-gray-100 shadow-sm rounded-2xl rounded-bl-md px-4 py-3 flex gap-1.5 items-center">
              {[0, 150, 300].map(d => (
                <div key={d} className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Attached files */}
      {attachedFiles.length > 0 && (
        <div className="px-4 pb-2 flex-shrink-0 space-y-1">
          {attachedFiles.map(f => (
            <div key={f.id || f.name} className="flex items-center gap-2 bg-gray-50 rounded-lg px-2.5 py-1.5 text-xs text-gray-600">
              {f.previewUrl ? <img src={f.previewUrl} alt="" className="w-8 h-8 object-cover rounded-md border border-gray-200" /> : null}
              <span className="truncate flex-1">{f.boardCapture ? "Board snapshot" : f.name}</span>
              {f.status === "uploading" ? <Loader className="w-3.5 h-3.5 animate-spin text-indigo-500" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
              <button onClick={() => setAttachedFiles(prev => prev.filter(x => (x.id || x.name) !== (f.id || f.name)))} className="text-gray-400 hover:text-red-500 ml-1 flex-shrink-0">
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      {attachError && (
        <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /> {attachError}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-gray-100 px-4 py-3 flex-shrink-0 bg-white/70 backdrop-blur">
        {requestsLeft === 0 ? (
          <div className="text-center py-3">
            <p className="text-xs text-red-500 font-semibold mb-1">Monthly limit reached</p>
            <p className="text-xs text-gray-400">Upgrade your plan for more AI requests.</p>
          </div>
        ) : (
          <>
          {messages.length <= 2 && (
            <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
              {["Summarize my board", "Let's discuss this board", "Organize my board"].map(suggestion => (
                <button key={suggestion} onClick={() => setInput(suggestion)} className="whitespace-nowrap rounded-full border border-indigo-100 bg-indigo-50/70 px-2.5 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100">
                  {suggestion}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2 items-end bg-white rounded-2xl border border-gray-200 p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-300 focus-within:border-indigo-300 transition-all">
            <button type="button" onClick={() => planKey === "free" ? setAttachError("File analysis is available on Pro, Ultra, Business, and Enterprise. Use the camera for a board screenshot on Free.") : fileInputRef.current?.click()} title={planKey === "free" ? "File analysis requires Pro or higher" : "Attach file"}
              className={`p-2 rounded-xl transition-colors flex-shrink-0 ${planKey === "free" ? "text-gray-300" : "text-gray-400 hover:text-indigo-600 hover:bg-indigo-50"}`}>
              <Paperclip className="w-4 h-4" />
            </button>
            <button onClick={captureBoard} title="Capture the board for Valentara"
              className="p-2 rounded-xl text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors flex-shrink-0">
              <Camera className="w-4 h-4" />
            </button>
            <input ref={fileInputRef} type="file" multiple className="hidden"
              accept="image/*,.pdf,.txt,.csv,.json" onChange={handleFileAttach} />
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              placeholder={aiMode === "discussion" ? "Discuss the board without changing it…" : "Ask Valentara to build or change anything…"}
              rows={1}
              className="flex-1 px-1 py-2 bg-transparent text-sm focus:outline-none resize-none placeholder:text-gray-400"
              style={{ maxHeight: 100, overflowY: "auto" }}
              onInput={e => { const field = e.currentTarget; field.style.height = "auto"; field.style.height = Math.min(field.scrollHeight, 100) + "px"; }}
            />
            <button onClick={handleSend} disabled={loading || !input.trim()}
              className="p-2 rounded-xl bg-gradient-to-br from-[#3a2a6b] to-[#241a45] text-white hover:shadow-md hover:shadow-indigo-300/50 disabled:opacity-40 disabled:shadow-none transition-all flex-shrink-0">
              <Send className="w-4 h-4" />
            </button>
          </div>
          </>
        )}
        <p className="text-[10px] text-gray-400 text-center mt-1.5">Shift + Enter for a new line</p>
      </div>

      {/* Activity overlay */}
      {showActivity && (
        <ActivityPanel
          projectId={projectId}
          objects={objects}
          onClose={() => setShowActivity(false)}
          onUndoAction={undoAIAction}
        />
      )}

      {/* Memory overlay */}
      {showMemory && (
        <MemoryPanel
          userEmail={userEmail}
          projectId={projectId}
          onClose={() => setShowMemory(false)}
          onChanged={refreshMemories}
        />
      )}
    </div>
  );
}
