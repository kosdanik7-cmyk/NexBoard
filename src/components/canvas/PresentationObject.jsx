import React, { useMemo, useState } from "react";
import { Copy, Plus, Presentation, Shapes, Trash2, Type } from "lucide-react";
import { PresentationSlideCanvas, usePresentationController } from "./presentation/PresentationController";

const newSlide = (index) => ({ id: `slide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, title: `Slide ${index}`, body: "", notes: "", background: "#ffffff", elements: [] });
const RAIL_ITEM_HEIGHT = 108;

export default function PresentationObject({ object, selected, hovered, onSelect, onUpdate, interactionMode = "object" }) {
  const slides = object.slides?.length ? object.slides : [newSlide(1)];
  const activeId = object.activeSlideId || slides[0].id;
  const activeIndex = Math.max(0, slides.findIndex((slide) => slide.id === activeId));
  const active = slides[activeIndex];
  const [railScrollTop, setRailScrollTop] = useState(0);
  const [dragIndex, setDragIndex] = useState(null);
  const controller = usePresentationController();
  const counter = useMemo(() => `${activeIndex + 1} / ${slides.length}`, [activeIndex, slides.length]);
  const ratio = Number(object.aspectRatio || object.slideAspectRatio || 16 / 9);
  const updateSlide = (patch) => onUpdate?.({ slides: slides.map((slide) => slide.id === active.id ? { ...slide, ...patch } : slide) });
  const choose = (index) => onUpdate?.({ activeSlideId: slides[index].id });
  const add = () => { const slide = newSlide(slides.length + 1); onUpdate?.({ slides: [...slides, slide], activeSlideId: slide.id }); };
  const duplicate = () => { const copy = { ...structuredClone(active), id: `slide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }; const next = [...slides.slice(0, activeIndex + 1), copy, ...slides.slice(activeIndex + 1)]; onUpdate?.({ slides: next, activeSlideId: copy.id }); };
  const remove = () => { if (slides.length === 1) return; const next = slides.filter((slide) => slide.id !== active.id); onUpdate?.({ slides: next, activeSlideId: next[Math.max(0, activeIndex - 1)].id }); };
  const reorder = (from, to) => { if (from == null || from === to || to < 0 || to >= slides.length) return; const next = [...slides]; const [moved] = next.splice(from, 1); next.splice(to, 0, moved); onUpdate?.({ slides: next }); };
  const addElement = (type) => {
    const elements = Array.isArray(active.elements) ? active.elements : [];
    const element = type === "shape" ? { id: `el_${Date.now()}`, type: "shape", shape: "rounded", x: 340, y: 210, w: 320, h: 140, fill: "#ede9fe", stroke: "#7c3aed" } : { id: `el_${Date.now()}`, type: "text", text: "New text", x: 180, y: 160, w: 640, h: 120, fontSize: 32, color: "#0f172a" };
    updateSlide({ elements: [...elements, element] });
  };
  const railHeight = Math.max(120, (object.h || 405) - 40);
  const visibleStart = Math.max(0, Math.floor(railScrollTop / RAIL_ITEM_HEIGHT) - 2);
  const visibleEnd = Math.min(slides.length, visibleStart + Math.ceil(railHeight / RAIL_ITEM_HEIGHT) + 4);

  return <div onClick={(event) => { event.stopPropagation(); onSelect?.(); }} className="absolute flex overflow-hidden rounded-xl border bg-white" style={{ left: object.x, top: object.y, width: object.w || 720, height: object.h || 405, borderColor: selected ? "#7c3aed" : hovered ? "#c4b5fd" : "#e2e8f0", boxShadow: selected ? "0 0 0 2px #7c3aed, 0 14px 34px rgba(15,23,42,.14)" : "0 8px 24px rgba(15,23,42,.1)" }}>
    {interactionMode === "edit" && <aside data-context-ui="true" className="flex w-44 flex-none flex-col border-r border-slate-200 bg-slate-50">
      <div className="flex h-10 items-center gap-1 border-b border-slate-200 px-2"><button type="button" onClick={add} title="Add slide" className="rounded p-1.5 text-slate-500 hover:bg-white"><Plus className="h-3.5 w-3.5" /></button><button type="button" onClick={duplicate} title="Duplicate slide" className="rounded p-1.5 text-slate-500 hover:bg-white"><Copy className="h-3.5 w-3.5" /></button><button type="button" onClick={remove} disabled={slides.length === 1} title="Delete slide" className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto" onScroll={(event) => setRailScrollTop(event.currentTarget.scrollTop)}><div className="relative" style={{ height: slides.length * RAIL_ITEM_HEIGHT }}>{slides.slice(visibleStart, visibleEnd).map((slide, offset) => { const index = visibleStart + offset; return <button type="button" key={slide.id} draggable onDragStart={() => setDragIndex(index)} onDragOver={(event) => event.preventDefault()} onDrop={() => { reorder(dragIndex, index); setDragIndex(null); }} onClick={() => choose(index)} className={`absolute left-2 right-2 overflow-hidden rounded-md border bg-white text-left shadow-sm ${slide.id === active.id ? "border-violet-500 ring-2 ring-violet-200" : "border-slate-200"}`} style={{ top: index * RAIL_ITEM_HEIGHT + 6, height: 96 }}><span className="absolute left-1 top-1 z-10 rounded bg-black/65 px-1 text-[8px] font-bold text-white">{index + 1}</span><div className="pointer-events-none h-full w-full" style={{ aspectRatio: ratio }}><PresentationSlideCanvas slide={slide} /></div></button>; })}</div></div>
    </aside>}
    <section className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-10 flex-shrink-0 items-center gap-2 border-b border-slate-100 px-3"><Presentation className="h-4 w-4 text-orange-600" /><input value={object.title || "Presentation"} readOnly={interactionMode !== "edit"} onChange={(event) => onUpdate?.({ title: event.target.value })} className="min-w-0 flex-1 truncate bg-transparent text-xs font-semibold outline-none" /><span className="text-[10px] text-slate-400">{counter}</span>{interactionMode === "edit" && <><button type="button" onClick={() => addElement("text")} title="Add text element" className="rounded p-1 text-slate-400 hover:bg-slate-100"><Type className="h-3.5 w-3.5" /></button><button type="button" onClick={() => addElement("shape")} title="Add shape element" className="rounded p-1 text-slate-400 hover:bg-slate-100"><Shapes className="h-3.5 w-3.5" /></button></>}{(selected || interactionMode === "edit") && <button type="button" onClick={() => controller.present({ ...object, slides }, { startIndex: activeIndex })} className="rounded-lg bg-orange-600 px-2 py-1 text-[10px] font-bold text-white">Present</button>}</header>
      <div className="min-h-0 flex-1 bg-slate-950/5 p-2"><div className="mx-auto h-full max-w-full overflow-hidden bg-white shadow-sm" style={{ aspectRatio: ratio }}><PresentationSlideCanvas slide={active} editable={interactionMode === "edit"} onChange={updateSlide} /></div></div>
      {interactionMode === "edit" && <input value={active.notes || ""} onChange={(event) => updateSlide({ notes: event.target.value })} placeholder="Speaker notes" className="h-8 flex-none border-t border-slate-100 px-3 text-[10px] text-slate-600 outline-none" />}
    </section>
  </div>;
}
