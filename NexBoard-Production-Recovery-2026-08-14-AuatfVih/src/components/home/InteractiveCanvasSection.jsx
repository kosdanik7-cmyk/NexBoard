import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckSquare, Circle, FileText, Highlighter, MousePointer2, Pencil, RectangleHorizontal, RotateCcw, Shapes, Sheet, StickyNote, Timer, Type } from "lucide-react";

/** @typedef {{id:string,type:string,x:number,y:number,w:number,h:number,text?:string,color?:string,done?:boolean,shapeKind?:string,seconds?:number,running?:boolean}} MiniObject */

const TOOL_GROUPS = [
  { label: "DRAW", tools: [
    { id: "select", title: "Select", color: "#6d28d9", icon: MousePointer2, body: "Select and edit objects. Drag an object to move it; drag its corner to resize it." },
    { id: "pen", title: "Pen", color: "#ea580c", icon: Pencil, body: "Sketch a freehand path directly on the board." },
    { id: "highlighter", title: "Highlighter", color: "#d97706", icon: Highlighter, body: "Add a translucent emphasis stroke without covering the work below." },
  ] },
  { label: "SHAPES", tools: [{ id: "shape", title: "Shapes", color: "#db2777", icon: Shapes, body: "Choose a shape, then drag on the board to set its exact size." }] },
  { label: "OBJECTS", tools: [
    { id: "sticky", title: "Sticky Note", color: "#ca8a04", icon: StickyNote, body: "Place a note, type inline, move it, and resize it like a real canvas object." },
    { id: "text", title: "Text", color: "#2563eb", icon: Type, body: "Add a heading or explanation and edit it directly on the board." },
    { id: "doc", title: "Document", color: "#2563eb", icon: FileText, body: "Keep written work next to the files, tasks, and decisions it supports." },
  ] },
  { label: "DATA", tools: [
    { id: "sheet", title: "Spreadsheet", color: "#15803d", icon: Sheet, body: "Place a compact editable-data preview on the same canvas." },
    { id: "task", title: "Task", color: "#059669", icon: CheckSquare, body: "Turn an idea into a task and mark it complete without leaving the board." },
  ] },
  { label: "WIDGETS", tools: [{ id: "timer", title: "Timer", color: "#7c3aed", icon: Timer, body: "Add a lightweight focus timer for workshops and live planning." }] },
];
const TOOLS = TOOL_GROUPS.flatMap((group) => group.tools);
const SHAPES = ["rectangle", "rounded", "circle", "diamond"];
/** @type {MiniObject[]} */
const INITIAL_OBJECTS = [
  { id: "note", type: "sticky", x: 130, y: 74, w: 172, h: 120, text: "Confirm launch scope", color: "#fef3c7" },
  { id: "heading", type: "text", x: 346, y: 46, w: 238, h: 64, text: "Product launch" },
  { id: "task", type: "task", x: 372, y: 150, w: 218, h: 116, text: "Review onboarding flow", done: false },
  { id: "doc", type: "doc", x: 86, y: 246, w: 250, h: 150, text: "Review notes\nKeep feedback and decisions together." },
  { id: "sheet", type: "sheet", x: 384, y: 305, w: 252, h: 150, text: "Launch metrics" },
];
/** @returns {MiniObject[]} */
const cloneObjects = () => INITIAL_OBJECTS.map((object) => ({ ...object }));
const defaultObject = (type, point, shapeKind) => {
  const size = type === "text" ? [210, 66] : type === "doc" || type === "sheet" ? [250, 150] : type === "timer" ? [190, 150] : [178, 118];
  return { id: `${type}-${Date.now()}`, type, x: point.x - size[0] / 2, y: point.y - size[1] / 2, w: size[0], h: size[1],
    text: type === "sticky" ? "Type a note" : type === "text" ? "New heading" : type === "task" ? "New task" : type === "doc" ? "Untitled document\nStart writing here." : type === "sheet" ? "Untitled spreadsheet" : "",
    color: type === "sticky" ? "#fef3c7" : "#ffffff", done: false, shapeKind, seconds: 300, running: false };
};

export default function InteractiveCanvasSection() {
  const [toolId, setToolId] = useState("select");
  const [shapeKind, setShapeKind] = useState("rounded");
  const [objects, setObjects] = useState(/** @type {MiniObject[]} */ (cloneObjects()));
  const [paths, setPaths] = useState([{ id: "seed", points: [[105, 430], [165, 405], [225, 438], [290, 407]], color: "#ea580c", width: 4, opacity: 1 }]);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState("note");
  const [editingId, setEditingId] = useState(null);
  const gesture = useRef(null); const boardRef = useRef(null);
  const active = useMemo(() => TOOLS.find((tool) => tool.id === toolId) || TOOLS[0], [toolId]);
  useEffect(() => {
    const timer = window.setInterval(() => setObjects((items) => items.map((object) => object.type === "timer" && object.running && object.seconds > 0 ? { ...object, seconds: object.seconds - 1 } : object)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const point = (event) => { const rect = boardRef.current?.getBoundingClientRect(); return { x: event.clientX - (rect?.left || 0) - pan.x, y: event.clientY - (rect?.top || 0) - pan.y }; };
  const chooseTool = (id) => { setToolId(id); setEditingId(null); };
  const beginBoard = (event) => {
    const isPan = event.button === 2 || event.button === 1 || (event.pointerType === "touch" && toolId === "select");
    if (isPan) { event.preventDefault(); gesture.current = { type: "pan", clientX: event.clientX, clientY: event.clientY, origin: pan }; event.currentTarget.setPointerCapture?.(event.pointerId); return; }
    if (event.button !== 0) return;
    const at = point(event); setSelectedId(null); setEditingId(null); event.currentTarget.setPointerCapture?.(event.pointerId);
    if (toolId === "select") return;
    if (["pen", "highlighter"].includes(toolId)) {
      const id = `path-${Date.now()}`; setPaths((items) => [...items, { id, points: [[at.x, at.y]], color: toolId === "highlighter" ? "#facc15" : active.color, width: toolId === "highlighter" ? 14 : 4, opacity: toolId === "highlighter" ? .38 : 1 }]); gesture.current = { type: "draw", id }; return;
    }
    if (toolId === "shape") {
      const created = { ...defaultObject("shape", at, shapeKind), x: at.x, y: at.y, w: 8, h: 8 }; setObjects((items) => [...items, created]); setSelectedId(created.id); gesture.current = { type: "shape", id: created.id, start: at }; return;
    }
    const created = defaultObject(toolId, at, shapeKind); setObjects((items) => [...items, created]); setSelectedId(created.id); setToolId("select"); if (["sticky", "text", "task", "doc"].includes(created.type)) setEditingId(created.id);
  };
  const move = (event) => {
    const current = gesture.current; if (!current) return;
    if (current.type === "pan") { setPan({ x: current.origin.x + event.clientX - current.clientX, y: current.origin.y + event.clientY - current.clientY }); return; }
    const at = point(event);
    if (current.type === "draw") { setPaths((items) => items.map((path) => path.id === current.id ? { ...path, points: [...path.points, [at.x, at.y]].slice(-360) } : path)); return; }
    if (current.type === "shape") { setObjects((items) => items.map((object) => object.id === current.id ? { ...object, x: Math.min(current.start.x, at.x), y: Math.min(current.start.y, at.y), w: Math.max(28, Math.abs(at.x - current.start.x)), h: Math.max(28, Math.abs(at.y - current.start.y)) } : object)); return; }
    if (current.type === "move") setObjects((items) => items.map((object) => object.id === current.id ? { ...object, x: at.x - current.offsetX, y: at.y - current.offsetY } : object));
    if (current.type === "resize") setObjects((items) => items.map((object) => object.id === current.id ? { ...object, w: Math.max(84, at.x - object.x), h: Math.max(54, at.y - object.y) } : object));
  };
  const finish = () => { gesture.current = null; };
  const beginObject = (event, object) => { if (toolId !== "select" || event.button !== 0 || editingId === object.id) return; event.stopPropagation(); setSelectedId(object.id); const at = point(event); gesture.current = { type: "move", id: object.id, offsetX: at.x - object.x, offsetY: at.y - object.y }; boardRef.current?.setPointerCapture?.(event.pointerId); };
  const update = (id, patch) => setObjects((items) => items.map((object) => object.id === id ? { ...object, ...patch } : object));
  const reset = () => { setObjects(cloneObjects()); setPaths([{ id: "seed", points: [[105, 430], [165, 405], [225, 438], [290, 407]], color: "#ea580c", width: 4, opacity: 1 }]); setPan({ x: 0, y: 0 }); setSelectedId("note"); setEditingId(null); setToolId("select"); };
  const shapeStyle = (object) => object.shapeKind === "circle" ? { borderRadius: "999px" } : object.shapeKind === "diamond" ? { transform: "rotate(45deg) scale(.72)" } : object.shapeKind === "rounded" ? { borderRadius: 18 } : {};
  return <section className="border-y border-slate-200 bg-white px-5 py-24 sm:px-6" aria-labelledby="mini-canvas-title">
    <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[minmax(220px,0.25fr)_minmax(0,0.75fr)] lg:items-center">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-slate-500">Try the tools</p><h2 id="mini-canvas-title" className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">A real canvas, in miniature.</h2><div key={active.id} className="mini-tool-copy mt-8 border-l-2 pl-5" style={{ borderColor: active.color }}><h3 className="text-xl font-black" style={{ color: active.color }}>{active.title}</h3><p className="mt-3 text-sm leading-7 text-slate-700">{active.body}</p></div><p className="mt-6 text-xs leading-5 text-slate-500">Right-drag to pan. On touch, drag blank space with Select. Double-click text to edit it inline.</p><button type="button" onClick={reset} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"><RotateCcw className="h-4 w-4" />Reset demo</button></div>
      <div className="flex min-h-[520px] overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-[0_24px_70px_-42px_rgba(15,23,42,.5)]">
        <aside className="z-20 w-[62px] flex-none overflow-y-auto border-r border-slate-200 bg-white py-2" aria-label="Demo canvas tools">{TOOL_GROUPS.map((group) => <div key={group.label} className="mb-2"><p className="px-1 text-center text-[7px] font-bold tracking-wide text-slate-300">{group.label}</p><div className="mt-1 grid place-items-center gap-1">{group.tools.map((tool) => { const Icon = tool.icon; const chosen = tool.id === toolId; return <button key={tool.id} type="button" onClick={() => chooseTool(tool.id)} title={tool.title} aria-pressed={chosen} className="grid h-10 w-10 place-items-center rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-violet-400" style={{ borderColor: chosen ? tool.color : "transparent", background: chosen ? `${tool.color}12` : "transparent", color: chosen ? tool.color : "#64748b" }}><Icon className="h-4 w-4" /></button>; })}</div>{group.label === "SHAPES" && toolId === "shape" && <div className="mx-auto mt-1 grid w-10 grid-cols-2 gap-1">{SHAPES.map((kind) => <button key={kind} type="button" title={kind} onClick={() => setShapeKind(kind)} className={`grid h-4 place-items-center rounded border ${shapeKind === kind ? "border-pink-500 bg-pink-50" : "border-slate-200"}`}>{kind === "circle" ? <Circle className="h-2.5 w-2.5" /> : <RectangleHorizontal className="h-2.5 w-2.5" />}</button>)}</div>}</div>)}</aside>
        <div ref={boardRef} data-mini-canvas className={`relative min-w-0 flex-1 touch-none select-none overflow-hidden ${["pen","highlighter","shape"].includes(toolId) ? "cursor-crosshair" : "cursor-default"}`} style={{ backgroundColor: "#f8fafc", backgroundImage: "radial-gradient(circle,#cbd5e1 1px,transparent 1px)", backgroundSize: "22px 22px" }} onContextMenu={(event) => event.preventDefault()} onWheel={(event) => { event.preventDefault(); setPan((value) => ({ x: value.x - event.deltaX, y: value.y - event.deltaY })); }} onPointerDown={beginBoard} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}>
          <div className="absolute inset-0" style={{ transform: `translate3d(${pan.x}px,${pan.y}px,0)` }}><svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">{paths.map((path) => <polyline key={path.id} points={path.points.map((item) => item.join(",")).join(" ")} fill="none" stroke={path.color} strokeWidth={path.width} opacity={path.opacity} strokeLinecap="round" strokeLinejoin="round" />)}</svg>
            {objects.map((object) => { const selected = selectedId === object.id; const editing = editingId === object.id; return <div key={object.id} data-mini-object={object.type} onPointerDown={(event) => beginObject(event, object)} onDoubleClick={(event) => { event.stopPropagation(); if (["sticky","text","task","doc"].includes(object.type)) setEditingId(object.id); }} className={`absolute overflow-hidden border shadow-sm ${object.type === "text" ? "grid place-items-center border-transparent bg-transparent px-2 text-center shadow-none" : object.type === "shape" ? "border-2 border-pink-400 bg-pink-50/70" : "rounded-xl border-slate-200 bg-white"} ${selected ? "ring-2 ring-violet-600 ring-offset-2" : ""}`} style={{ left: object.x, top: object.y, width: object.w, height: object.h, ...(object.type === "sticky" ? { background: object.color } : {}), ...(object.type === "shape" ? shapeStyle(object) : {}) }}>
              {object.type === "sticky" && <div className="h-full p-3"><p className="text-[9px] font-bold uppercase text-amber-700">Note</p>{editing ? <textarea autoFocus value={object.text} onChange={(event) => update(object.id, { text: event.target.value.slice(0, 180) })} onBlur={() => setEditingId(null)} className="mt-1 h-[calc(100%-18px)] w-full resize-none bg-transparent text-xs font-bold text-amber-950 outline-none" /> : <p className="mt-2 whitespace-pre-wrap text-xs font-bold text-amber-950">{object.text}</p>}</div>}
              {object.type === "text" && (editing ? <input autoFocus value={object.text} onChange={(event) => update(object.id, { text: event.target.value.slice(0, 100) })} onBlur={() => setEditingId(null)} className="w-full bg-transparent text-center text-xl font-black text-slate-900 outline-none" /> : <p className="text-xl font-black text-slate-900">{object.text}</p>)}
              {object.type === "task" && <div className="h-full p-3"><div className="flex items-center gap-2"><button type="button" aria-label={object.done ? "Mark task incomplete" : "Mark task complete"} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); update(object.id, { done: !object.done }); }} className={`grid h-4 w-4 place-items-center rounded border ${object.done ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300"}`}>{object.done && "✓"}</button><span className="text-[9px] font-bold uppercase text-emerald-700">{object.done ? "Done" : "In progress"}</span></div>{editing ? <input autoFocus aria-label="Task title" value={object.text} onChange={(event) => update(object.id, { text: event.target.value.slice(0, 120) })} onBlur={() => setEditingId(null)} className="mt-2 w-full bg-transparent text-xs font-bold text-slate-900 outline-none" /> : <p className={`mt-2 text-xs font-bold text-slate-900 ${object.done ? "line-through opacity-50" : ""}`}>{object.text}</p>}<div className="mt-3 h-1.5 rounded-full bg-emerald-100"><div className={`h-full rounded-full bg-emerald-500 ${object.done ? "w-full" : "w-1/2"}`} /></div></div>}
              {object.type === "doc" && <div className="h-full"><header className="flex items-center gap-2 border-b border-blue-100 bg-blue-50 px-3 py-2 text-[10px] font-bold text-blue-800"><FileText className="h-3.5 w-3.5" />Document</header>{editing ? <textarea autoFocus value={object.text} onChange={(event) => update(object.id, { text: event.target.value.slice(0, 400) })} onBlur={() => setEditingId(null)} className="h-[calc(100%-34px)] w-full resize-none p-3 text-[10px] leading-5 text-slate-700 outline-none" /> : <p className="whitespace-pre-wrap p-3 text-[10px] leading-5 text-slate-700">{object.text}</p>}</div>}
              {object.type === "sheet" && <div className="h-full"><header className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50 px-3 py-2 text-[10px] font-bold text-emerald-800"><Sheet className="h-3.5 w-3.5" />{object.text}</header><div className="grid grid-cols-3 text-[9px] text-slate-600">{["Metric","Target","Now","Signups","800","612","Trials","240","198","Teams","60","47"].map((cell, index) => <span key={index} className={`border-b border-r border-slate-100 px-2 py-1.5 ${index < 3 ? "bg-slate-50 font-bold" : ""}`}>{cell}</span>)}</div></div>}
              {object.type === "timer" && <div className="grid h-full place-items-center bg-slate-950 text-white"><div className="text-center"><Timer className="mx-auto h-5 w-5 text-violet-300" /><p className="mt-2 font-mono text-2xl font-bold">{String(Math.floor(object.seconds / 60)).padStart(2,"0")}:{String(object.seconds % 60).padStart(2,"0")}</p><button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); update(object.id, { running: !object.running }); }} className="mt-2 rounded bg-violet-600 px-3 py-1 text-[9px] font-bold">{object.running ? "Pause" : "Start"}</button></div></div>}
              {selected && object.type !== "shape" && <button type="button" aria-label="Resize object" onPointerDown={(event) => { event.stopPropagation(); gesture.current = { type: "resize", id: object.id }; boardRef.current?.setPointerCapture?.(event.pointerId); }} className="absolute bottom-0 right-0 h-4 w-4 cursor-se-resize rounded-tl bg-violet-600" />}
            </div>; })}
          </div><span className="pointer-events-none absolute bottom-3 right-3 rounded-md border border-slate-200 bg-white/90 px-2 py-1 text-[10px] font-semibold text-slate-500">Local demo · nothing is saved</span>
        </div>
      </div>
    </div>
  </section>;
}
