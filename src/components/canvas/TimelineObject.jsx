import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Cloud, Diamond, Filter, Flag, GripVertical, Loader2, Milestone, Plus, RefreshCw, Search, Trash2,
} from "lucide-react";
import { integrationClient } from "@/api/backend/integrationClient";

const DAY = 86_400_000;
const ROW_HEIGHT = 42;
const HEADER_HEIGHT = 38;
const SCALE = {
  day: { label: "Day", pxPerDay: 44, tickDays: 1 },
  week: { label: "Week", pxPerDay: 15, tickDays: 7 },
  month: { label: "Month", pxPerDay: 4.2, tickDays: 30 },
  quarter: { label: "Quarter", pxPerDay: 1.7, tickDays: 91 },
  year: { label: "Year", pxPerDay: 0.62, tickDays: 365 },
};
const STATUSES = ["planned", "in-progress", "blocked", "review", "done"];
const PRIORITIES = ["low", "normal", "high", "critical"];
const STATUS_STYLE = {
  planned: { label: "Planned", color: "#64748b", background: "#f1f5f9" },
  "in-progress": { label: "In progress", color: "#2563eb", background: "#eff6ff" },
  blocked: { label: "Blocked", color: "#b91c1c", background: "#fef2f2" },
  review: { label: "Review", color: "#a16207", background: "#fefce8" },
  done: { label: "Done", color: "#15803d", background: "#f0fdf4" },
};
const PRIORITY_STYLE = {
  low: { label: "Low", color: "#64748b" }, normal: { label: "Normal", color: "#475569" },
  high: { label: "High", color: "#c2410c" }, critical: { label: "Critical", color: "#b91c1c" },
};

const iso = (value) => {
  const parsed = value ? new Date(`${String(value).slice(0, 10)}T12:00:00Z`) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};
const dateString = (value) => new Date(value).toISOString().slice(0, 10);
const addDays = (value, days) => dateString(iso(value).getTime() + days * DAY);
const daysBetween = (a, b) => Math.max(0, Math.round((iso(b).getTime() - iso(a).getTime()) / DAY));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function normaliseItems(object) {
  const sourceItems = Array.isArray(object.projectPlanItems) ? object.projectPlanItems : object.roadmapItems;
  if (Array.isArray(sourceItems)) return sourceItems.map((item, index) => ({
    id: item.id || `roadmap_${index}`,
    title: item.title || "Untitled item",
    description: item.description || "",
    type: ["phase", "task", "milestone"].includes(item.type) ? item.type : "task",
    owner: item.owner || "",
    status: STATUSES.includes(item.status) ? item.status : "planned",
    priority: PRIORITIES.includes(item.priority) ? item.priority : "normal",
    progress: clamp(Number(item.progress) || 0, 0, 100),
    startDate: item.startDate || item.date || object.startDate || dateString(Date.now()),
    endDate: item.endDate || item.date || item.startDate || object.startDate || dateString(Date.now()),
    milestoneDate: item.milestoneDate || item.date || item.startDate || object.startDate || dateString(Date.now()),
    tags: Array.isArray(item.tags) ? item.tags : [],
    dependencyIds: Array.isArray(item.dependencyIds) ? item.dependencyIds : [],
    parentId: item.parentId || null,
    collapsed: Boolean(item.collapsed),
    linkedTaskId: item.linkedTaskId || null,
  }));
  return (object.milestones || []).map((item, index) => ({
    id: item.id || `milestone_${index}`, title: item.title || "Milestone", description: "", type: "milestone",
    owner: "", status: item.status || "planned", priority: "normal", progress: item.status === "done" ? 100 : 0,
    startDate: item.date, endDate: item.date, milestoneDate: item.date, tags: [], dependencyIds: [], parentId: null,
    collapsed: false, linkedTaskId: null,
  }));
}

function tickLabel(date, scale) {
  if (scale === "day") return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (scale === "week") return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (scale === "month") return date.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
  if (scale === "quarter") return `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
  return String(date.getUTCFullYear());
}

function itemDepth(item, byId) {
  let depth = 0;
  let parent = item.parentId;
  const seen = new Set([item.id]);
  while (parent && byId.has(parent) && !seen.has(parent) && depth < 4) {
    seen.add(parent); depth += 1; parent = byId.get(parent).parentId;
  }
  return depth;
}

function wouldCreateCycle(items, itemId, dependencyId) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const visit = (id, seen = new Set()) => {
    if (id === itemId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (byId.get(id)?.dependencyIds || []).some((next) => visit(next, seen));
  };
  return visit(dependencyId);
}

export default function TimelineObject({ object, selected, hovered, onSelect, onUpdate, onDelete, interactionMode = "object", projectId = null, workspaceId = null }) {
  const width = object.w || 960;
  const height = object.h || 540;
  const [selectedIds, setSelectedIds] = useState([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [scrollTop, setScrollTop] = useState(0);
  const [draftTransform, setDraftTransform] = useState(null);
  const [calendarAnchor, setCalendarAnchor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarIntegration, setCalendarIntegration] = useState({ connection: null, calendars: [], binding: null, events: [], conflicts: 0 });
  const [calendarBusy, setCalendarBusy] = useState("");
  const [calendarError, setCalendarError] = useState("");
  const leftScrollRef = useRef(null);
  const timeScrollRef = useRef(null);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const syncingRef = useRef(false);
  const items = useMemo(() => normaliseItems(object), [object]);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const viewMode = object.projectPlanView || "timeline";
  const calendarMode = object.projectPlanCalendarMode || "month";
  const updateItems = useCallback((next) => onUpdate?.({ projectPlanVersion: 2, projectPlanItems: next }), [onUpdate]);
  const updateItem = useCallback((id, patch) => updateItems(items.map((item) => item.id === id ? { ...item, ...patch } : item)), [items, updateItems]);

  const visibleItems = useMemo(() => {
    const hidden = new Set();
    items.forEach((item) => {
      let parent = item.parentId;
      const seen = new Set();
      while (parent && byId.has(parent) && !seen.has(parent)) {
        if (byId.get(parent).collapsed) hidden.add(item.id);
        seen.add(parent); parent = byId.get(parent).parentId;
      }
    });
    const needle = query.trim().toLowerCase();
    return items.filter((item) => !hidden.has(item.id))
      .filter((item) => statusFilter === "all" || item.status === statusFilter)
      .filter((item) => priorityFilter === "all" || item.priority === priorityFilter)
      .filter((item) => !needle || [item.title, item.description, item.owner, ...(item.tags || [])].join(" ").toLowerCase().includes(needle));
  }, [byId, items, priorityFilter, query, statusFilter]);

  const range = useMemo(() => {
    const dates = items.flatMap((item) => item.type === "milestone" ? [item.milestoneDate] : [item.startDate, item.endDate]).filter(Boolean).map(iso);
    const configuredStart = iso(object.startDate || dateString(Date.now() - 14 * DAY));
    const configuredEnd = iso(object.endDate || dateString(Date.now() + 180 * DAY));
    const min = new Date(Math.min(configuredStart.getTime(), ...dates.map((date) => date.getTime())) - 7 * DAY);
    const max = new Date(Math.max(configuredEnd.getTime(), ...dates.map((date) => date.getTime())) + 14 * DAY);
    return { start: min, end: max, days: Math.max(30, daysBetween(min, max)) };
  }, [items, object.endDate, object.startDate]);

  const scaleId = object.projectPlanScale || object.roadmapScale || ({ days: "day", weeks: "week", months: "month", quarters: "quarter", years: "year" }[object.scale] || object.scale) || "month";
  const fitPx = Math.max(0.55, (width - 390) / Math.max(30, range.days));
  const pxPerDay = scaleId === "fit" ? fitPx : (SCALE[scaleId] || SCALE.month).pxPerDay;
  const timelineWidth = Math.max(width - 330, range.days * pxPerDay + 120);
  const xForDate = (date) => daysBetween(range.start, date) * pxPerDay + 52;
  const todayX = xForDate(new Date());
  const tickDays = scaleId === "fit" ? Math.max(7, Math.ceil(range.days / 8)) : (SCALE[scaleId] || SCALE.month).tickDays;
  const ticks = useMemo(() => {
    const result = [];
    for (let day = 0; day <= range.days && result.length < 240; day += tickDays) result.push(new Date(range.start.getTime() + day * DAY));
    return result;
  }, [range.days, range.start, tickDays]);

  const viewportRows = Math.max(4, Math.ceil((height - 126) / ROW_HEIGHT));
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 4);
  const endIndex = Math.min(visibleItems.length, startIndex + viewportRows + 8);
  const virtualItems = visibleItems.slice(startIndex, endIndex).map((item, offset) => ({ item, index: startIndex + offset }));
  const bodyHeight = visibleItems.length * ROW_HEIGHT;

  const syncScroll = (source, targetRef) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    if (targetRef.current) targetRef.current.scrollTop = source.scrollTop;
    setScrollTop(source.scrollTop);
    requestAnimationFrame(() => { syncingRef.current = false; });
  };

  const addItem = (type, requestedDate = null) => {
    const today = requestedDate || dateString(Date.now());
    const id = `roadmap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const parent = type !== "phase" ? items.find((item) => selectedIds.includes(item.id) && item.type === "phase") : null;
    updateItems([...items, {
      id, title: type === "phase" ? "New phase" : type === "milestone" ? "New milestone" : "New task",
      description: "", type, owner: "", status: "planned", priority: "normal", progress: 0,
      startDate: today, endDate: addDays(today, type === "phase" ? 30 : 7), milestoneDate: today,
      tags: [], dependencyIds: [], parentId: parent?.id || null, collapsed: false, linkedTaskId: null,
    }]);
    setSelectedIds([id]);
  };

  const loadCalendar = useCallback(async (preferredBindingId = object.googleCalendarBindingId) => {
    if (!projectId || !workspaceId) return;
    setCalendarBusy((value) => value || "loading");
    try {
      const connectionResult = await integrationClient.googleCalendarConnections();
      const connection = (connectionResult.connections || []).find((item) => item.workspace_id === workspaceId) || null;
      if (!connection) { setCalendarIntegration({ connection: null, calendars: [], binding: null, events: [], conflicts: 0 }); setCalendarError(""); return; }
      const [calendarResult, bindingResult] = await Promise.all([integrationClient.googleCalendarCalendars(connection.id), integrationClient.googleCalendarBindings(connection.id)]);
      const projectBindings = (bindingResult.bindings || []).filter((item) => item.project_id === projectId && item.enabled !== false);
      const binding = projectBindings.find((item) => item.id === preferredBindingId) || projectBindings[0] || null;
      const [eventResult, conflictResult] = binding ? await Promise.all([integrationClient.googleCalendarEvents(binding.id), integrationClient.googleCalendarConflicts(binding.id)]) : [{ events: [] }, { conflicts: [] }];
      setCalendarIntegration({ connection, calendars: calendarResult.calendars || [], binding, events: eventResult.events || [], conflicts: (conflictResult.conflicts || []).length });
      if (binding && binding.id !== object.googleCalendarBindingId) onUpdateRef.current?.({ googleCalendarBindingId: binding.id });
      setCalendarError("");
    } catch (error) { setCalendarError(error?.message || "Google Calendar could not be loaded."); }
    finally { setCalendarBusy(""); }
  }, [object.googleCalendarBindingId, projectId, workspaceId]);

  useEffect(() => {
    if (viewMode === "calendar" && interactionMode === "edit") void loadCalendar();
  }, [interactionMode, loadCalendar, viewMode]);

  const connectCalendar = async () => {
    setCalendarBusy("connect"); setCalendarError("");
    try { const result = await integrationClient.connect("google_calendar", workspaceId, `${window.location.pathname}${window.location.search}`); window.location.assign(result.url); }
    catch (error) { setCalendarError(error?.message || "Google Calendar could not be connected."); setCalendarBusy(""); }
  };
  const bindCalendar = async (calendarId) => {
    const calendar = calendarIntegration.calendars.find((item) => item.id === calendarId); if (!calendar || !calendarIntegration.connection) return;
    setCalendarBusy("bind"); setCalendarError("");
    try {
      const result = await integrationClient.googleCalendarBind(calendarIntegration.connection.id, { projectId, calendarId: calendar.id, calendarName: calendar.name, timeZone: calendar.timeZone || undefined });
      onUpdateRef.current?.({ googleCalendarBindingId: result.binding.id });
      await integrationClient.googleCalendarSync(result.binding.id);
      await loadCalendar(result.binding.id);
    } catch (error) { setCalendarError(error?.message || "This calendar could not be selected."); }
    finally { setCalendarBusy(""); }
  };
  const refreshCalendar = async () => {
    if (!calendarIntegration.binding) return;
    setCalendarBusy("sync"); setCalendarError("");
    try { await integrationClient.googleCalendarSync(calendarIntegration.binding.id); await loadCalendar(calendarIntegration.binding.id); }
    catch (error) { setCalendarError(error?.message || "Calendar refresh failed."); }
    finally { setCalendarBusy(""); }
  };

  const moveSelected = (direction) => {
    if (selectedIds.length !== 1) return;
    const index = items.findIndex((item) => item.id === selectedIds[0]);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    updateItems(next);
  };

  const indentSelected = (direction) => {
    if (selectedIds.length !== 1) return;
    const current = items.find((item) => item.id === selectedIds[0]);
    if (!current) return;
    if (direction < 0) return updateItem(current.id, { parentId: current.parentId ? byId.get(current.parentId)?.parentId || null : null });
    const index = items.findIndex((item) => item.id === current.id);
    const previousPhase = [...items.slice(0, index)].reverse().find((item) => item.type === "phase");
    if (previousPhase) updateItem(current.id, { parentId: previousPhase.id });
  };

  const deleteSelected = () => {
    if (!selectedIds.length) return;
    const removed = new Set(selectedIds);
    updateItems(items.filter((item) => !removed.has(item.id)).map((item) => ({
      ...item,
      parentId: removed.has(item.parentId) ? null : item.parentId,
      dependencyIds: (item.dependencyIds || []).filter((id) => !removed.has(id)),
    })));
    setSelectedIds([]);
  };

  const startBarTransform = (event, item, mode) => {
    if (interactionMode !== "edit") return;
    event.preventDefault(); event.stopPropagation();
    const startClientX = event.clientX;
    const original = { startDate: item.startDate, endDate: item.endDate, milestoneDate: item.milestoneDate };
    let latest = original;
    const move = (nextEvent) => {
      const deltaDays = Math.round((nextEvent.clientX - startClientX) / Math.max(pxPerDay, 0.1));
      if (item.type === "milestone") latest = { ...original, milestoneDate: addDays(original.milestoneDate, deltaDays) };
      else if (mode === "move") latest = { ...original, startDate: addDays(original.startDate, deltaDays), endDate: addDays(original.endDate, deltaDays) };
      else if (mode === "start") latest = { ...original, startDate: addDays(original.startDate, Math.min(deltaDays, daysBetween(original.startDate, original.endDate))) };
      else latest = { ...original, endDate: addDays(original.endDate, Math.max(deltaDays, -daysBetween(original.startDate, original.endDate))) };
      setDraftTransform({ id: item.id, patch: latest });
    };
    const finish = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", finish); window.removeEventListener("pointercancel", finish);
      setDraftTransform(null);
      if (latest !== original) updateItem(item.id, latest);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", finish); window.addEventListener("pointercancel", finish);
  };

  const jumpToday = () => {
    if (timeScrollRef.current) timeScrollRef.current.scrollTo({ left: Math.max(0, todayX - timeScrollRef.current.clientWidth / 2), behavior: "smooth" });
  };

  const selectRow = (event, id) => {
    event.stopPropagation();
    setSelectedIds((current) => event.ctrlKey || event.metaKey || event.shiftKey
      ? current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
      : [id]);
  };

  const activeItem = items.find((item) => selectedIds.length === 1 && item.id === selectedIds[0]);
  const calendarDays = useMemo(() => {
    const anchor = new Date(calendarAnchor);
    if (calendarMode === "day") return [anchor];
    const first = calendarMode === "week" ? new Date(anchor) : new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    first.setDate(first.getDate() - first.getDay());
    return Array.from({ length: calendarMode === "week" ? 7 : 42 }, (_, index) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + index));
  }, [calendarAnchor, calendarMode]);
  const calendarEntries = useMemo(() => [
    ...items.map((item) => ({ source: "local", id: item.id, title: item.title, start: item.type === "milestone" ? item.milestoneDate : item.startDate, end: item.type === "milestone" ? item.milestoneDate : item.endDate, allDay: true, item })),
    ...calendarIntegration.events.map((event) => ({ source: "google", id: event.event_link_id, title: event.title, start: event.start_at, end: event.due_at, allDay: Boolean(event.custom_fields?.googleCalendar?.allDay), event })),
  ], [calendarIntegration.events, items]);
  const entriesForDay = useCallback((day) => {
    const key = dateString(day);
    return calendarEntries.filter((entry) => String(entry.start || "").slice(0, 10) <= key && String(entry.end || entry.start || "").slice(0, 10) >= key);
  }, [calendarEntries]);
  const moveCalendarEntry = async (entry, nextDate) => {
    const next = dateString(nextDate);
    if (entry.source === "local") {
      const duration = entry.item.type === "milestone" ? 0 : daysBetween(entry.item.startDate, entry.item.endDate);
      updateItem(entry.id, entry.item.type === "milestone" ? { milestoneDate: next } : { startDate: next, endDate: addDays(next, duration) });
      return;
    }
    if (!calendarIntegration.binding) return;
    const originalStart = new Date(entry.event.start_at); const originalEnd = new Date(entry.event.due_at);
    const nextStart = new Date(`${next}T${entry.allDay ? "00:00:00.000Z" : originalStart.toISOString().slice(11)}`);
    const nextEnd = new Date(nextStart.getTime() + Math.max(60_000, originalEnd.getTime() - originalStart.getTime()));
    setCalendarBusy("event");
    try { await integrationClient.updateGoogleCalendarEvent(calendarIntegration.binding.id, entry.id, { startAt: nextStart.toISOString(), endAt: nextEnd.toISOString() }); await loadCalendar(calendarIntegration.binding.id); }
    catch (error) { setCalendarError(error?.message || "The Google event could not be moved."); }
    finally { setCalendarBusy(""); }
  };
  const createGoogleEvent = async (day) => {
    if (!calendarIntegration.binding) return;
    const start = new Date(`${dateString(day)}T00:00:00.000Z`); const end = new Date(start.getTime() + DAY);
    setCalendarBusy("event");
    try { await integrationClient.createGoogleCalendarEvent(calendarIntegration.binding.id, { title: "New event", description: "", startAt: start.toISOString(), endAt: end.toISOString(), allDay: true, location: "", attendees: [], recurrence: [] }); await loadCalendar(calendarIntegration.binding.id); }
    catch (error) { setCalendarError(error?.message || "The Google event could not be created."); }
    finally { setCalendarBusy(""); }
  };
  const dropCalendarEntry = (event, day) => {
    event.preventDefault();
    try { const data = JSON.parse(event.dataTransfer.getData("application/x-nexboard-planner")); const entry = calendarEntries.find((candidate) => candidate.source === data.source && candidate.id === data.id); if (entry) void moveCalendarEntry(entry, day); } catch { /* ignored: unrelated drag payload */ }
  };
  const shiftCalendar = (direction) => setCalendarAnchor((current) => {
    const next = new Date(current);
    if (calendarMode === "month") next.setMonth(next.getMonth() + direction);
    else next.setDate(next.getDate() + direction * (calendarMode === "week" ? 7 : 1));
    return next;
  });

  return (
    <div
      className="absolute flex flex-col overflow-hidden rounded-2xl border bg-white text-slate-800"
      style={{ left: object.x, top: object.y, width, height, borderColor: selected ? "#7c3aed" : hovered ? "#c4b5fd" : "#dbe3ef", boxShadow: selected ? "0 0 0 2px #7c3aed,0 18px 48px rgba(15,23,42,.16)" : "0 12px 34px rgba(15,23,42,.10)" }}
      data-tool-scroll-container={interactionMode === "edit" ? "roadmap" : undefined}
      onClick={(event) => { event.stopPropagation(); onSelect?.(); }}
      onKeyDown={(event) => {
        if (interactionMode !== "edit") return;
        const index = visibleItems.findIndex((item) => selectedIds.includes(item.id));
        if (event.key === "ArrowDown" && visibleItems.length) { event.preventDefault(); setSelectedIds([visibleItems[Math.min(visibleItems.length - 1, Math.max(0, index + 1))].id]); }
        if (event.key === "ArrowUp" && visibleItems.length) { event.preventDefault(); setSelectedIds([visibleItems[Math.max(0, index - 1)].id]); }
        if ((event.key === "Delete" || event.key === "Backspace") && event.target === event.currentTarget) { event.preventDefault(); deleteSelected(); }
      }}
      tabIndex={interactionMode === "edit" ? 0 : -1}
    >
      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 bg-slate-950 px-3 text-white" data-context-ui="true">
        <CalendarDays className="h-4 w-4 text-violet-300" />
        <input value={object.title || "Project Plan"} onChange={(event) => onUpdate?.({ title: event.target.value })} className="min-w-24 flex-1 bg-transparent text-sm font-bold outline-none" aria-label="Project Plan title" />
        <div className="hidden items-center gap-1 md:flex">
          <button type="button" onClick={() => addItem("phase")} className="rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-bold hover:bg-white/20"><Plus className="mr-1 inline h-3 w-3" />Phase</button>
          <button type="button" onClick={() => addItem("task")} className="rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-bold hover:bg-white/20"><Plus className="mr-1 inline h-3 w-3" />Task</button>
          <button type="button" onClick={() => addItem("milestone")} className="rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-bold hover:bg-white/20"><Diamond className="mr-1 inline h-3 w-3" />Milestone</button>
        </div>
        <div className="flex rounded-lg border border-white/20 bg-slate-800 p-0.5">{["timeline", "calendar", "list"].map((mode) => <button key={mode} type="button" onClick={() => onUpdate?.({ projectPlanView: mode })} className={`rounded-md px-2 py-1 text-[10px] font-bold capitalize ${viewMode === mode ? "bg-white text-slate-950" : "text-white/70"}`}>{mode}</button>)}</div>
        {viewMode === "timeline" && <select value={scaleId} onChange={(event) => onUpdate?.({ projectPlanScale: event.target.value })} className="rounded-lg border border-white/20 bg-slate-800 px-2 py-1.5 text-[10px] font-bold text-white" aria-label="Timeline scale">
          {Object.entries(SCALE).map(([id, value]) => <option key={id} value={id}>{value.label}</option>)}
          <option value="fit">Fit</option>
        </select>}
        {viewMode === "timeline" && <button type="button" onClick={jumpToday} className="rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-bold hover:bg-white/20">Today</button>}
        <button type="button" onClick={onDelete} className="rounded-lg p-1.5 text-white/55 hover:bg-red-500/20 hover:text-red-200" aria-label="Delete Project Plan"><Trash2 className="h-3.5 w-3.5" /></button>
      </header>

      <div className="flex min-h-11 items-center gap-2 border-b border-slate-200 bg-slate-50 px-3" data-context-ui="true">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5"><Search className="h-3.5 w-3.5 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search project plan" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
        <Filter className="h-3.5 w-3.5 text-slate-400" />
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px]"><option value="all">All status</option>{STATUSES.map((status) => <option key={status} value={status}>{STATUS_STYLE[status].label}</option>)}</select>
        <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px]"><option value="all">All priority</option>{PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_STYLE[priority].label}</option>)}</select>
        <div className="hidden items-center gap-0.5 lg:flex">
          <button type="button" onClick={() => indentSelected(-1)} title="Outdent" className="rounded p-1 text-slate-500 hover:bg-white"><ChevronsLeft className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => indentSelected(1)} title="Indent under previous phase" className="rounded p-1 text-slate-500 hover:bg-white"><ChevronsRight className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => moveSelected(-1)} title="Move row up" className="rounded p-1 text-slate-500 hover:bg-white"><ChevronLeft className="h-3.5 w-3.5 rotate-90" /></button>
          <button type="button" onClick={() => moveSelected(1)} title="Move row down" className="rounded p-1 text-slate-500 hover:bg-white"><ChevronRight className="h-3.5 w-3.5 rotate-90" /></button>
          <button type="button" onClick={deleteSelected} title="Delete selected rows" className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      {viewMode === "calendar" ? <div className="flex min-h-0 flex-1 flex-col bg-white" data-tool-scroll-container="project-plan-calendar">
        <div className="flex min-h-11 flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-1.5" data-context-ui="true">
          <button type="button" onClick={() => shiftCalendar(-1)} className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Previous calendar period"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => setCalendarAnchor(new Date())} className="rounded-md border border-slate-200 px-2 py-1.5 text-[10px] font-bold text-slate-600">Today</button>
          <button type="button" onClick={() => shiftCalendar(1)} className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Next calendar period"><ChevronRight className="h-3.5 w-3.5" /></button>
          <strong className="ml-1 min-w-28 text-xs text-slate-800">{calendarAnchor.toLocaleDateString(undefined, { month: "long", year: "numeric", ...(calendarMode === "day" ? { day: "numeric" } : {}) })}</strong>
          <div className="flex rounded-md bg-slate-100 p-0.5">{["month", "week", "day"].map((mode) => <button key={mode} type="button" onClick={() => onUpdate?.({ projectPlanCalendarMode: mode })} className={`rounded px-2 py-1 text-[9px] font-bold capitalize ${calendarMode === mode ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{mode}</button>)}</div>
          <div className="ml-auto flex min-w-0 items-center gap-1.5">
            {calendarBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />}
            {!calendarIntegration.connection ? <button type="button" onClick={connectCalendar} disabled={!workspaceId || Boolean(calendarBusy)} className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[9px] font-bold text-emerald-800"><Cloud className="h-3 w-3" />Connect Google Calendar</button> : <select value={calendarIntegration.binding?.calendar_id || ""} onChange={(event) => void bindCalendar(event.target.value)} disabled={Boolean(calendarBusy)} className="max-w-44 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[9px] text-slate-600" aria-label="Google Calendar"><option value="">Local calendar only</option>{calendarIntegration.calendars.map((calendar) => <option key={calendar.id} value={calendar.id}>{calendar.name}{calendar.primary ? " (primary)" : ""}</option>)}</select>}
            {calendarIntegration.binding && <button type="button" onClick={refreshCalendar} disabled={Boolean(calendarBusy)} title="Refresh Google Calendar" className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-3 w-3" /></button>}
            {calendarIntegration.conflicts > 0 && <span title="Open Calendar conflicts are preserved until you choose a version" className="rounded-full bg-amber-100 px-2 py-1 text-[9px] font-bold text-amber-800">{calendarIntegration.conflicts} conflict{calendarIntegration.conflicts === 1 ? "" : "s"}</span>}
          </div>
        </div>
        {calendarError && <div className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-[10px] text-red-700">{calendarError}</div>}
        {calendarMode === "month" ? <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-[26px_repeat(6,minmax(54px,1fr))] overflow-hidden">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => <div key={label} className="border-b border-r border-slate-200 bg-slate-50 px-2 py-1 text-[9px] font-bold uppercase text-slate-400">{label}</div>)}
          {calendarDays.map((day) => {
            const dayEntries = entriesForDay(day); const outside = day.getMonth() !== calendarAnchor.getMonth(); const today = dateString(day) === dateString(Date.now());
            return <div key={day.toISOString()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropCalendarEntry(event, day)} onDoubleClick={() => interactionMode === "edit" && addItem("task", dateString(day))} className={`group min-h-0 overflow-hidden border-b border-r border-slate-100 p-1 ${outside ? "bg-slate-50/60" : "bg-white"}`}>
              <div className="flex items-center"><span className={`grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold ${today ? "bg-violet-600 text-white" : outside ? "text-slate-300" : "text-slate-600"}`}>{day.getDate()}</span><div className="ml-auto hidden gap-0.5 group-hover:flex">{calendarIntegration.binding && <button type="button" onClick={() => void createGoogleEvent(day)} className="rounded bg-emerald-50 px-1 text-[8px] font-bold text-emerald-700">G+</button>}<button type="button" onClick={() => addItem("task", dateString(day))} className="rounded bg-violet-50 px-1 text-[8px] font-bold text-violet-700">+</button></div></div>
              <div className="mt-0.5 space-y-0.5">{dayEntries.slice(0, 4).map((entry) => <button key={`${entry.source}_${entry.id}`} type="button" draggable={interactionMode === "edit"} onDragStart={(event) => event.dataTransfer.setData("application/x-nexboard-planner", JSON.stringify({ source: entry.source, id: entry.id }))} onClick={(event) => { event.stopPropagation(); if (entry.source === "local") setSelectedIds([entry.id]); }} className={`block w-full truncate rounded px-1 py-0.5 text-left text-[8px] font-semibold ${entry.source === "google" ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "bg-violet-50 text-violet-800"}`} title={`${entry.source === "google" ? "Google Calendar · " : ""}${entry.title}`}>{entry.source === "google" ? "G · " : ""}{entry.title}</button>)}{dayEntries.length > 4 && <p className="px-1 text-[8px] font-semibold text-slate-400">+{dayEntries.length - 4} more</p>}</div>
            </div>;
          })}
        </div> : <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
          <div className="sticky top-0 z-30 grid border-b border-slate-200 bg-white" style={{ gridTemplateColumns: `52px repeat(${calendarDays.length},minmax(120px,1fr))` }}><div className="border-r border-slate-200" />{calendarDays.map((day) => <div key={day.toISOString()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropCalendarEntry(event, day)} className="border-r border-slate-200 px-2 py-1.5 text-center"><p className="text-[8px] font-bold uppercase text-slate-400">{day.toLocaleDateString(undefined, { weekday: "short" })}</p><p className={`mx-auto mt-0.5 grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold ${dateString(day) === dateString(Date.now()) ? "bg-violet-600 text-white" : "text-slate-700"}`}>{day.getDate()}</p><div className="mt-1 space-y-0.5">{entriesForDay(day).filter((entry) => entry.allDay).slice(0, 3).map((entry) => <button key={`${entry.source}_${entry.id}`} draggable={interactionMode === "edit"} onDragStart={(event) => event.dataTransfer.setData("application/x-nexboard-planner", JSON.stringify({ source: entry.source, id: entry.id }))} className={`block w-full truncate rounded px-1 py-0.5 text-[8px] font-semibold ${entry.source === "google" ? "bg-emerald-50 text-emerald-800" : "bg-violet-50 text-violet-800"}`}>{entry.source === "google" ? "G · " : ""}{entry.title}</button>)}</div></div>)}</div>
          <div className="grid" style={{ gridTemplateColumns: `52px repeat(${calendarDays.length},minmax(120px,1fr))`, minHeight: 24 * 48 }}>
            <div className="relative border-r border-slate-200">{Array.from({ length: 24 }, (_, hour) => <span key={hour} className="absolute right-1 -translate-y-1/2 text-[8px] text-slate-400" style={{ top: hour * 48 }}>{String(hour).padStart(2, "0")}:00</span>)}</div>
            {calendarDays.map((day) => <div key={day.toISOString()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropCalendarEntry(event, day)} onDoubleClick={() => addItem("task", dateString(day))} className="relative border-r border-slate-100" style={{ backgroundImage: "repeating-linear-gradient(to bottom,transparent 0,transparent 47px,#e2e8f0 47px,#e2e8f0 48px)" }}>{entriesForDay(day).filter((entry) => !entry.allDay).map((entry) => { const start = new Date(entry.start); const end = new Date(entry.end || entry.start); const top = (start.getHours() * 60 + start.getMinutes()) / 60 * 48; const eventHeight = Math.max(22, (end.getTime() - start.getTime()) / 3_600_000 * 48); return <button key={`${entry.source}_${entry.id}`} draggable={interactionMode === "edit"} onDragStart={(event) => event.dataTransfer.setData("application/x-nexboard-planner", JSON.stringify({ source: entry.source, id: entry.id }))} className={`absolute left-1 right-1 overflow-hidden rounded border px-1 py-0.5 text-left text-[8px] font-semibold ${entry.source === "google" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-violet-300 bg-violet-50 text-violet-800"}`} style={{ top, height: eventHeight }}>{entry.source === "google" ? "G · " : ""}{entry.title}</button>; })}</div>)}
          </div>
        </div>}
      </div> : viewMode === "list" ? <div className="min-h-0 flex-1 overflow-auto overscroll-contain" data-tool-scroll-container="project-plan-list" onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
        <div className="sticky top-0 z-20 grid h-9 min-w-[780px] grid-cols-[minmax(220px,1fr)_120px_105px_90px_110px_110px_70px] items-center border-b border-slate-200 bg-slate-50 px-3 text-[9px] font-bold uppercase tracking-wide text-slate-400"><span>Work item</span><span>Owner</span><span>Status</span><span>Priority</span><span>Start</span><span>End</span><span>Progress</span></div>
        <div className="relative min-w-[780px]" style={{ height: bodyHeight }}>{virtualItems.map(({ item, index }) => { const depth = itemDepth(item, byId); return <div key={item.id} onClick={(event) => selectRow(event,item.id)} className={`absolute left-0 right-0 grid grid-cols-[minmax(220px,1fr)_120px_105px_90px_110px_110px_70px] items-center border-b border-slate-100 px-3 text-[10px] ${selectedIds.includes(item.id) ? "bg-violet-50" : "hover:bg-slate-50"}`} style={{ top:index*ROW_HEIGHT,height:ROW_HEIGHT }}><div className="flex min-w-0 items-center gap-1" style={{ paddingLeft:depth*14 }}>{item.type === "phase" ? <button type="button" onClick={(event)=>{event.stopPropagation();updateItem(item.id,{collapsed:!item.collapsed});}}><ChevronDown className={`h-3 w-3 ${item.collapsed?"-rotate-90":""}`}/></button> : item.type === "milestone" ? <Diamond className="h-3 w-3 text-violet-500"/> : <Flag className="h-3 w-3 text-blue-500"/>}<input value={item.title} onClick={(event)=>event.stopPropagation()} onChange={(event)=>updateItem(item.id,{title:event.target.value})} className="min-w-0 flex-1 bg-transparent font-semibold outline-none"/></div><input value={item.owner} onChange={(event)=>updateItem(item.id,{owner:event.target.value})} className="bg-transparent outline-none" placeholder="Unassigned"/><select value={item.status} onChange={(event)=>updateItem(item.id,{status:event.target.value,...(event.target.value==="done"?{progress:100}:{})})} className="bg-transparent outline-none">{STATUSES.map((status)=><option key={status} value={status}>{STATUS_STYLE[status].label}</option>)}</select><select value={item.priority} onChange={(event)=>updateItem(item.id,{priority:event.target.value})} className="bg-transparent outline-none">{PRIORITIES.map((priority)=><option key={priority} value={priority}>{PRIORITY_STYLE[priority].label}</option>)}</select><input type="date" value={item.type === "milestone" ? item.milestoneDate : item.startDate} onChange={(event)=>updateItem(item.id,item.type === "milestone"?{milestoneDate:event.target.value}:{startDate:event.target.value})} className="bg-transparent outline-none"/>{item.type === "milestone"?<span className="text-slate-300">—</span>:<input type="date" min={item.startDate} value={item.endDate} onChange={(event)=>updateItem(item.id,{endDate:event.target.value})} className="bg-transparent outline-none"/>}<label><input type="number" min="0" max="100" value={item.progress} onChange={(event)=>updateItem(item.id,{progress:clamp(Number(event.target.value),0,100)})} className="w-9 bg-transparent text-right outline-none"/>%</label></div>; })}</div>
      </div> : <div className="grid min-h-0 flex-1 grid-cols-[330px_minmax(0,1fr)]">
        <section className="min-w-0 border-r border-slate-200 bg-white">
          <div className="grid h-[38px] grid-cols-[minmax(0,1fr)_88px_54px] items-center border-b border-slate-200 bg-slate-50 px-2 text-[9px] font-bold uppercase tracking-wide text-slate-400"><span>Work item</span><span>Status</span><span>Progress</span></div>
          <div ref={leftScrollRef} className="relative overflow-y-auto overscroll-contain" style={{ height: `calc(100% - ${HEADER_HEIGHT}px)` }} onScroll={(event) => syncScroll(event.currentTarget, timeScrollRef)} data-tool-scroll-container="roadmap-table">
            <div style={{ height: bodyHeight, position: "relative" }}>
              {virtualItems.map(({ item, index }) => {
                const active = selectedIds.includes(item.id);
                const status = STATUS_STYLE[item.status] || STATUS_STYLE.planned;
                const depth = itemDepth(item, byId);
                return <div key={item.id} className={`absolute left-0 right-0 grid grid-cols-[minmax(0,1fr)_88px_54px] items-center border-b border-slate-100 px-1.5 ${active ? "bg-violet-50" : "hover:bg-slate-50"}`} style={{ top: index * ROW_HEIGHT, height: ROW_HEIGHT }} onClick={(event) => selectRow(event, item.id)}>
                  <div className="flex min-w-0 items-center gap-1" style={{ paddingLeft: depth * 14 }}>
                    <GripVertical className="h-3 w-3 flex-none text-slate-300" />
                    {item.type === "phase" ? <button type="button" onClick={(event) => { event.stopPropagation(); updateItem(item.id, { collapsed: !item.collapsed }); }} className="rounded p-0.5 hover:bg-slate-200"><ChevronDown className={`h-3 w-3 transition-transform ${item.collapsed ? "-rotate-90" : ""}`} /></button> : item.type === "milestone" ? <Diamond className="h-3 w-3 flex-none text-violet-500" /> : <Flag className="h-3 w-3 flex-none text-blue-500" />}
                    <input value={item.title} onChange={(event) => updateItem(item.id, { title: event.target.value })} onClick={(event) => event.stopPropagation()} className={`min-w-0 flex-1 truncate bg-transparent text-[11px] outline-none ${item.type === "phase" ? "font-bold" : "font-medium"}`} />
                  </div>
                  <select value={item.status} onChange={(event) => updateItem(item.id, { status: event.target.value, ...(event.target.value === "done" ? { progress: 100 } : {}) })} onClick={(event) => event.stopPropagation()} className="w-[82px] rounded-md border-0 px-1 py-1 text-[9px] font-bold outline-none" style={{ color: status.color, background: status.background }}>{STATUSES.map((value) => <option key={value} value={value}>{STATUS_STYLE[value].label}</option>)}</select>
                  <label className="flex items-center gap-1 text-[9px] text-slate-500"><input type="number" min="0" max="100" value={item.progress} onChange={(event) => updateItem(item.id, { progress: clamp(Number(event.target.value), 0, 100) })} className="w-8 bg-transparent text-right outline-none" />%</label>
                </div>;
              })}
            </div>
          </div>
        </section>

        <section className="relative min-w-0 bg-white">
          <div ref={timeScrollRef} className="h-full overflow-auto overscroll-contain" onScroll={(event) => syncScroll(event.currentTarget, leftScrollRef)} data-tool-scroll-container="roadmap-timeline">
            <div style={{ width: timelineWidth, height: bodyHeight + HEADER_HEIGHT, position: "relative" }}>
              <div className="sticky top-0 z-30 h-[38px] border-b border-slate-200 bg-slate-50/95 backdrop-blur">
                {ticks.map((tick) => <div key={tick.toISOString()} className="absolute bottom-0 top-0 border-l border-slate-200 px-1 pt-3 text-[9px] font-semibold text-slate-500" style={{ left: xForDate(tick) }}>{tickLabel(tick, scaleId === "fit" ? "month" : scaleId)}</div>)}
              </div>
              {ticks.map((tick) => <div key={`grid_${tick.toISOString()}`} className="absolute bottom-0 border-l border-slate-100" style={{ left: xForDate(tick), top: HEADER_HEIGHT }} />)}
              {todayX >= 0 && todayX <= timelineWidth && <div className="absolute bottom-0 z-20 w-px bg-violet-500" style={{ left: todayX, top: HEADER_HEIGHT }}><span className="absolute -left-5 top-1 rounded bg-violet-600 px-1.5 py-0.5 text-[8px] font-bold text-white">Today</span></div>}

              <svg className="pointer-events-none absolute inset-0 z-10 overflow-visible" width={timelineWidth} height={bodyHeight + HEADER_HEIGHT} aria-hidden="true">
                {virtualItems.flatMap(({ item, index }) => (item.dependencyIds || []).map((dependencyId) => {
                  const dependency = visibleItems.find((candidate) => candidate.id === dependencyId);
                  if (!dependency) return null;
                  const dependencyIndex = visibleItems.findIndex((candidate) => candidate.id === dependencyId);
                  const fromX = xForDate(dependency.type === "milestone" ? dependency.milestoneDate : dependency.endDate);
                  const toX = xForDate(item.type === "milestone" ? item.milestoneDate : item.startDate);
                  const fromY = HEADER_HEIGHT + dependencyIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
                  const toY = HEADER_HEIGHT + index * ROW_HEIGHT + ROW_HEIGHT / 2;
                  const bend = Math.max(fromX + 14, (fromX + toX) / 2);
                  return <path key={`${item.id}_${dependencyId}`} d={`M${fromX},${fromY} H${bend} V${toY} H${toX}`} fill="none" stroke="#94a3b8" strokeWidth="1.25" markerEnd="url(#roadmapArrow)" />;
                }))}
                <defs><marker id="roadmapArrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#94a3b8" /></marker></defs>
              </svg>

              {virtualItems.map(({ item, index }) => {
                const transformed = draftTransform?.id === item.id ? { ...item, ...draftTransform.patch } : item;
                const y = HEADER_HEIGHT + index * ROW_HEIGHT;
                const status = STATUS_STYLE[item.status] || STATUS_STYLE.planned;
                if (item.type === "milestone") {
                  const x = xForDate(transformed.milestoneDate);
                  return <div key={item.id} className="absolute left-0 right-0 border-b border-slate-100" style={{ top: y, height: ROW_HEIGHT }}><button type="button" title={`${item.title} · ${transformed.milestoneDate}`} onPointerDown={(event) => startBarTransform(event, item, "move")} onClick={(event) => selectRow(event, item.id)} className="absolute top-[13px] h-4 w-4 rotate-45 rounded-[2px] border-2 border-white shadow-sm" style={{ left: x - 8, background: status.color }} aria-label={`Move milestone ${item.title}`} /></div>;
                }
                const startX = xForDate(transformed.startDate);
                const endX = xForDate(transformed.endDate);
                const barWidth = Math.max(10, endX - startX + pxPerDay);
                return <div key={item.id} className="absolute left-0 right-0 border-b border-slate-100" style={{ top: y, height: ROW_HEIGHT }}>
                  <div className="absolute top-[10px] h-[22px] overflow-hidden rounded-md border border-white/60 shadow-sm" style={{ left: startX, width: barWidth, background: status.background, outline: selectedIds.includes(item.id) ? "2px solid #7c3aed" : "1px solid rgba(100,116,139,.18)" }} onPointerDown={(event) => startBarTransform(event, item, "move")} onClick={(event) => selectRow(event, item.id)}>
                    <div className="absolute inset-y-0 left-0 opacity-30" style={{ width: `${item.progress}%`, background: status.color }} />
                    <span className="relative block truncate px-2 text-[9px] font-bold leading-[22px]" style={{ color: status.color }}>{item.title}</span>
                    <button type="button" className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-transparent" onPointerDown={(event) => startBarTransform(event, item, "start")} aria-label={`Change start of ${item.title}`} />
                    <button type="button" className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-transparent" onPointerDown={(event) => startBarTransform(event, item, "end")} aria-label={`Change end of ${item.title}`} />
                  </div>
                </div>;
              })}
            </div>
          </div>
        </section>
      </div>}

      {activeItem && interactionMode === "edit" && (
        <div className="flex min-h-10 items-center gap-2 border-t border-slate-200 bg-white px-3 text-[10px]" data-context-ui="true">
          <Milestone className="h-3.5 w-3.5 text-violet-500" />
          <input value={activeItem.owner} onChange={(event) => updateItem(activeItem.id, { owner: event.target.value })} placeholder="Owner" className="w-24 rounded-md border border-slate-200 px-2 py-1 outline-none" />
          <select value={activeItem.priority} onChange={(event) => updateItem(activeItem.id, { priority: event.target.value })} className="rounded-md border border-slate-200 px-2 py-1" style={{ color: PRIORITY_STYLE[activeItem.priority]?.color }}><option disabled>Priority</option>{PRIORITIES.map((value) => <option key={value} value={value}>{PRIORITY_STYLE[value].label}</option>)}</select>
          <input type="date" value={activeItem.type === "milestone" ? activeItem.milestoneDate : activeItem.startDate} onChange={(event) => updateItem(activeItem.id, activeItem.type === "milestone" ? { milestoneDate: event.target.value } : { startDate: event.target.value })} className="rounded-md border border-slate-200 px-2 py-1" />
          {activeItem.type !== "milestone" && <input type="date" value={activeItem.endDate} min={activeItem.startDate} onChange={(event) => updateItem(activeItem.id, { endDate: event.target.value })} className="rounded-md border border-slate-200 px-2 py-1" />}
          <select value="" onChange={(event) => {
            const dependencyId = event.target.value;
            if (dependencyId && !wouldCreateCycle(items, activeItem.id, dependencyId)) updateItem(activeItem.id, { dependencyIds: [...new Set([...(activeItem.dependencyIds || []), dependencyId])] });
          }} className="min-w-0 max-w-36 rounded-md border border-slate-200 px-2 py-1"><option value="">Add dependency</option>{items.filter((item) => item.id !== activeItem.id && !(activeItem.dependencyIds || []).includes(item.id)).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
          <span className="ml-auto truncate text-slate-400">{visibleItems.length} visible · {items.length} total</span>
        </div>
      )}
    </div>
  );
}
