import React, { useState, useEffect, useCallback } from "react";
import { Loader2, RefreshCw, ExternalLink, Play, Square, CheckCircle2, Circle, Clock } from "lucide-react";
import { integrationClient } from "@/api/backend/integrationClient";

// Live ClickUp dashboard: pick a list, see its tasks with status, priority,
// assignees and a progress bar, start/stop timers and quick-toggle done.
export default function DashboardTab({ connectionId, teamId, listOptions }) {
  const [listId, setListId] = useState(listOptions[0]?.id || "");
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [timerTask, setTimerTask] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await integrationClient.clickupAction(connectionId, "listTasks", { listId: id });
      setTasks(res.tasks || []);
    } catch { setTasks([]); }
    setLoading(false);
  }, [connectionId]);

  useEffect(() => { if (listId) load(listId); }, [listId, load]);

  const doneCount = tasks.filter((t) => t.statusType === "closed" || (t.status || "").toLowerCase().includes("complete") || (t.status || "").toLowerCase().includes("done")).length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  const toggleTimer = async (task) => {
    setBusyId(task.id);
    if (timerTask === task.id) {
      await integrationClient.clickupAction(connectionId, "stopTimer", { teamId });
      setTimerTask(null);
    } else {
      if (timerTask) await integrationClient.clickupAction(connectionId, "stopTimer", { teamId });
      await integrationClient.clickupAction(connectionId, "startTimer", { teamId, taskId: task.id });
      setTimerTask(task.id);
    }
    setBusyId(null);
  };

  const markDone = async (task) => {
    setBusyId(task.id);
    await integrationClient.clickupAction(connectionId, "setStatus", { taskId: task.id, status: "complete" });
    setBusyId(null);
    load(listId);
  };

  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <select value={listId} onChange={(e) => setListId(e.target.value)} className="flex-1 px-3 py-2 text-xs rounded-lg border border-gray-200 bg-white">
          <option value="">Select a list...</option>
          {listOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <button onClick={() => load(listId)} disabled={loading} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-400">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {listId && tasks.length > 0 && (
        <div className="mb-4 p-3 rounded-xl bg-gradient-to-br from-pink-50 via-orange-50 to-indigo-50 border border-pink-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-gray-700">Progress</span>
            <span className="text-xs font-bold text-gray-700">{doneCount}/{tasks.length} · {pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/70 overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: "linear-gradient(90deg, #ec4899, #f97316, #6366f1)" }} />
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 text-gray-400 animate-spin" /></div>
      ) : !listId ? (
        <div className="text-center py-12 text-gray-400 text-xs">Pick a list to see its tasks.</div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-12 text-gray-400 text-xs">No tasks in this list.</div>
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => {
            const isDone = t.statusType === "closed" || (t.status || "").toLowerCase().includes("complete");
            return (
              <div key={t.id} className="rounded-xl border border-gray-100 bg-white p-3 hover:border-gray-200 transition-all">
                <div className="flex items-start gap-2">
                  <button onClick={() => !isDone && markDone(t)} disabled={isDone || busyId === t.id} className="mt-0.5 flex-shrink-0">
                    {isDone ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <Circle className="w-4 h-4 text-gray-300 hover:text-green-500" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold leading-tight ${isDone ? "text-gray-400 line-through" : "text-gray-800"}`}>{t.name}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: t.statusColor }}>{t.status}</span>
                      {t.priority && <span className="text-[10px] font-semibold text-gray-500 capitalize">{t.priority}</span>}
                      {t.dueDate && <span className="text-[10px] text-gray-400">Due {new Date(t.dueDate).toLocaleDateString()}</span>}
                      {t.assignees.slice(0, 3).map((a) => (
                        <span key={a.id} title={a.name} className="w-4 h-4 rounded-full text-[8px] font-bold text-white flex items-center justify-center" style={{ background: a.color || "#8b5cf6" }}>{a.initials}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => toggleTimer(t)} disabled={busyId === t.id} title={timerTask === t.id ? "Stop timer" : "Start timer"}
                      className={`p-1.5 rounded-lg ${timerTask === t.id ? "bg-red-50 text-red-500" : "hover:bg-gray-100 text-gray-400 hover:text-purple-600"}`}>
                      {busyId === t.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : timerTask === t.id ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <a href={t.url} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-purple-600"><ExternalLink className="w-3.5 h-3.5" /></a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {timerTask && (
        <div className="mt-3 flex items-center gap-2 text-[11px] text-purple-600 bg-purple-50 rounded-lg px-3 py-2">
          <Clock className="w-3.5 h-3.5 animate-pulse" /> Timer running on a task — it'll log to ClickUp when stopped.
        </div>
      )}
    </div>
  );
}
