import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Plus, Trash2, Copy, Paperclip, Loader, CheckSquare, Square } from "lucide-react";
import { TASK_STATUSES, TASK_PRIORITIES } from "./TaskObject";

const Field = ({ label, children }) => (
  <div>
    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">{label}</p>
    {children}
  </div>
);
const inputCls = "w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-white";

export default function TaskDetailsPanel({ task, allObjects, collaborators = [], onUpdate, onDelete, onAddObject, onClose }) {
  const [newSubtask, setNewSubtask] = useState("");
  const [uploading, setUploading] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  if (!task) return null;

  const upd = (changes) => onUpdate(task.id, changes);
  const subtasks = task.subtasks || [];
  const otherTasks = (allObjects || []).filter(o => o.type === "task" && o.id !== task.id);
  const deps = task.dependencies || [];

  const setSubtasks = (list) => {
    const done = list.filter(s => s.done).length;
    upd({ subtasks: list, completion: list.length ? Math.round((done / list.length) * 100) : task.completion || 0 });
  };

  const addSubtask = () => {
    if (!newSubtask.trim()) return;
    setSubtasks([...subtasks, { id: Date.now().toString(36), text: newSubtask.trim(), done: false }]);
    setNewSubtask("");
  };

  const attachFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setAttachmentError("");
    try {
      const { file_url, asset_id } = await base44.integrations.Core.UploadFile({ file });
      upd({ attachments: [...(task.attachments || []), { name: file.name, url: file_url, asset_id }] });
    } catch (error) {
      setAttachmentError(error?.message || "This attachment could not be uploaded. Please retry.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const duplicate = () => {
    onAddObject?.({
      ...JSON.parse(JSON.stringify(task)),
      id: Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7),
      x: (task.x || 0) + 30, y: (task.y || 0) + 30,
      title: `${task.title || "Task"} (copy)`,
    });
  };

  return (
    <div className="fixed right-0 top-16 bottom-0 w-[380px] max-w-full bg-white border-l border-gray-200 shadow-2xl flex flex-col z-50"
      style={{ animation: "fadeSlideIn 0.2s ease" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <p className="text-sm font-bold text-gray-800">Task details</p>
        <div className="flex items-center gap-1">
          <button type="button" onClick={duplicate} title="Duplicate task" className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => onDelete(task.id)} title="Delete task" className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" aria-label="Close task details" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {attachmentError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{attachmentError}</p>}
        <Field label="Title">
          <input value={task.title || ""} onChange={e => upd({ title: e.target.value })} className={inputCls + " font-semibold"} placeholder="Task title…" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <select value={task.status || "not_started"}
              onChange={e => upd({ status: e.target.value, completed: e.target.value === "complete", ...(e.target.value === "complete" ? { completion: 100 } : {}) })}
              className={inputCls}>
              {Object.entries(TASK_STATUSES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
          <Field label="Priority">
            <select value={task.priority || "normal"} onChange={e => upd({ priority: e.target.value })} className={inputCls}>
              {Object.keys(TASK_PRIORITIES).map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Assignee">
          <input value={task.assignee || ""} onChange={e => upd({ assignee: e.target.value })}
            list="task-assignee-options" className={inputCls} placeholder="Name or email…" />
          <datalist id="task-assignee-options">
            {collaborators.map(c => <option key={c.user_email} value={c.user_email}>{c.user_name}</option>)}
          </datalist>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date">
            <input type="date" value={task.start_date || ""} onChange={e => upd({ start_date: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Due date">
            <input type="date" value={task.due_date || ""} onChange={e => upd({ due_date: e.target.value })} className={inputCls} />
          </Field>
        </div>

        <Field label={`Completion — ${task.status === "complete" ? 100 : (task.completion || 0)}%`}>
          <input type="range" min="0" max="100" value={task.status === "complete" ? 100 : (task.completion || 0)}
            onChange={e => upd({ completion: Number(e.target.value) })} className="w-full accent-purple-600" />
        </Field>

        <Field label="Description">
          <textarea value={task.description || ""} onChange={e => upd({ description: e.target.value })}
            rows={3} className={inputCls + " resize-none"} placeholder="Add details…" />
        </Field>

        <Field label={`Subtasks (${subtasks.filter(s => s.done).length}/${subtasks.length})`}>
          <div className="space-y-1.5">
            {subtasks.map((s, i) => (
              <div key={s.id || i} className="flex items-center gap-2 group">
                <button onClick={() => setSubtasks(subtasks.map((x, xi) => xi === i ? { ...x, done: !x.done } : x))}
                  className={s.done ? "text-green-500" : "text-gray-300 hover:text-gray-500"}>
                  {s.done ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                </button>
                <span className={`flex-1 text-xs ${s.done ? "line-through text-gray-400" : "text-gray-700"}`}>{s.text}</span>
                <button onClick={() => setSubtasks(subtasks.filter((_, xi) => xi !== i))}
                  className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            <div className="flex gap-1.5">
              <input value={newSubtask} onChange={e => setNewSubtask(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addSubtask()}
                className={inputCls} placeholder="Add a subtask…" />
              <button onClick={addSubtask} disabled={!newSubtask.trim()}
                className="px-2.5 rounded-xl bg-indigo-600 text-white disabled:opacity-40 hover:bg-indigo-700 transition-colors">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Field>

        <Field label="Tags">
          <input value={(task.tags || []).join(", ")}
            onChange={e => upd({ tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) })}
            className={inputCls} placeholder="tag1, tag2…" />
        </Field>

        {otherTasks.length > 0 && (
          <Field label="Dependencies (blocked by)">
            <div className="space-y-1 max-h-32 overflow-y-auto border border-gray-100 rounded-xl p-2">
              {otherTasks.map(t => {
                const on = deps.includes(t.id);
                return (
                  <button key={t.id}
                    onClick={() => upd({ dependencies: on ? deps.filter(d => d !== t.id) : [...deps, t.id] })}
                    className={`w-full flex items-center gap-2 px-2 py-1 rounded-lg text-left text-xs transition-colors ${on ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-50"}`}>
                    {on ? <CheckSquare className="w-3 h-3 flex-shrink-0" /> : <Square className="w-3 h-3 flex-shrink-0" />}
                    <span className="truncate">{t.title || "Untitled task"}</span>
                  </button>
                );
              })}
            </div>
          </Field>
        )}

        <Field label="Attachments">
          <div className="space-y-1.5">
            {(task.attachments || []).map((a, i) => (
              <div key={i} className="flex items-center gap-2 bg-gray-50 rounded-xl px-2.5 py-1.5 group">
                <Paperclip className="w-3 h-3 text-gray-400 flex-shrink-0" />
                <a href={a.url} target="_blank" rel="noreferrer" className="flex-1 text-xs text-indigo-600 hover:underline truncate">{a.name}</a>
                <button onClick={() => upd({ attachments: (task.attachments || []).filter((_, xi) => xi !== i) })}
                  className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            <label className="flex items-center gap-2 px-2.5 py-1.5 border border-dashed border-gray-200 rounded-xl text-xs text-gray-400 hover:border-indigo-300 hover:text-indigo-500 cursor-pointer transition-colors">
              {uploading ? <Loader className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
              {uploading ? "Uploading…" : "Attach a file"}
              <input type="file" className="hidden" onChange={attachFile} disabled={uploading} />
            </label>
          </div>
        </Field>
      </div>
    </div>
  );
}
