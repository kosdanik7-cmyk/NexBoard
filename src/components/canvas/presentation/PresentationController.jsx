import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from "lucide-react";

const PresentationContext = createContext(null);

/** @param {{slide: any, editable?: boolean, onChange?: (patch: any) => void}} props */
export function PresentationSlideCanvas({ slide, editable = false, onChange }) {
  const elements = Array.isArray(slide?.elements) ? slide.elements : [];
  const updateElement = (id, patch) => onChange?.({ elements: elements.map((element) => element.id === id ? { ...element, ...patch } : element) });
  return <div className="relative h-full w-full overflow-hidden text-slate-900" style={{ background: slide?.background || "#fff", containerType: "inline-size" }}>
    {elements.length ? elements.map((element) => {
      const style = /** @type {React.CSSProperties} */ ({ position: "absolute", left: `${Number(element.x || 0) / 10}%`, top: `${Number(element.y || 0) / 5.625}%`, width: `${Number(element.w || 100) / 10}%`, height: `${Number(element.h || 50) / 5.625}%`, transform: `rotate(${Number(element.rotation || 0)}deg)`, zIndex: Number(element.zIndex || 0) });
      if (element.type === "image") return <img key={element.id} src={element.src} alt={element.alt || ""} style={style} className="object-contain" />;
      if (element.type === "shape") return <div key={element.id} style={{ ...style, background: element.fill || "#ede9fe", border: `${Number(element.strokeWidth || 1)}px solid ${element.stroke || "#7c3aed"}`, borderRadius: element.shape === "ellipse" ? "999px" : element.shape === "rounded" ? "12px" : 0 }} />;
      if (element.type === "line") return <div key={element.id} style={{ ...style, height: Number(element.strokeWidth || 2), background: element.stroke || "#334155", transform: `rotate(${Number(element.rotation || 0)}deg)`, transformOrigin: "left center" }} />;
      if (element.type === "table") return <table key={element.id} style={style} className="border-collapse text-[clamp(7px,1vw,15px)]">{(element.rows || []).map((row, rowIndex) => <tbody key={rowIndex}><tr>{row.map((cell, cellIndex) => <td key={cellIndex} className="border border-slate-300 p-1">{cell}</td>)}</tr></tbody>)}</table>;
      return editable ? <textarea key={element.id} value={element.text || ""} onChange={(event) => updateElement(element.id, { text: event.target.value })} style={{ ...style, fontSize: `${Number(element.fontSize || 28) / 10}cqw`, color: element.color || "#0f172a", textAlign: element.align || "left", fontWeight: element.bold ? 700 : 400 }} className="resize-none overflow-hidden border border-transparent bg-transparent p-1 outline-none focus:border-violet-300" /> : <div key={element.id} style={{ ...style, fontSize: `${Number(element.fontSize || 28) / 10}cqw`, color: element.color || "#0f172a", textAlign: element.align || "left", fontWeight: element.bold ? 700 : 400, whiteSpace: "pre-wrap" }}>{element.text}</div>;
    }) : <div className="flex h-full w-full flex-col justify-center p-[7%]">
      {editable ? <input value={slide?.title || ""} onChange={(event) => onChange?.({ title: event.target.value })} placeholder="Slide title" className="w-full border-none bg-transparent text-[clamp(18px,3vw,42px)] font-bold outline-none" /> : <h2 className="text-[clamp(18px,3vw,42px)] font-bold">{slide?.title}</h2>}
      {editable ? <textarea value={slide?.body || ""} onChange={(event) => onChange?.({ body: event.target.value })} placeholder="Add content" className="mt-4 min-h-0 flex-1 resize-none border-none bg-transparent text-[clamp(11px,1.4vw,22px)] leading-relaxed outline-none" /> : <p className="mt-4 whitespace-pre-wrap text-[clamp(11px,1.4vw,22px)] leading-relaxed">{slide?.body}</p>}
    </div>}
  </div>;
}

function PresentationPortal({ session, setSession, meetingBridge }) {
  const slides = session?.object?.slides || [];
  const index = Math.max(0, Math.min(slides.length - 1, session?.index || 0));
  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    if (session?.sharedByHost) void meetingBridge?.broadcast?.({ active: false, objectId: null, slideIndex: 0 });
    setSession(null);
  }, [meetingBridge, session?.sharedByHost, setSession]);
  useEffect(() => {
    if (!session) return undefined;
    const keydown = (event) => {
      if (event.key === "Escape") close();
      if (["ArrowRight", "PageDown", " "].includes(event.key)) { event.preventDefault(); setSession((value) => value ? { ...value, index: Math.min(slides.length - 1, value.index + 1) } : value); }
      if (["ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); setSession((value) => value ? { ...value, index: Math.max(0, value.index - 1) } : value); }
    };
    window.addEventListener("keydown", keydown); return () => window.removeEventListener("keydown", keydown);
  }, [close, session, setSession, slides.length]);
  useEffect(() => {
    if (!session?.sharedByHost || !session.object?.id) return;
    void meetingBridge?.broadcast?.({ active: true, objectId: session.object.id, slideIndex: index });
  }, [index, meetingBridge, session?.object?.id, session?.sharedByHost]);
  if (!session || !slides.length) return null;
  const ratio = Number(session.object.aspectRatio || session.object.slideAspectRatio || 16 / 9);
  return createPortal(<div data-presentation-player="true" className="fixed inset-0 z-[10000] grid place-items-center bg-black p-3" role="dialog" aria-modal="true" aria-label={`${session.object.title || "Presentation"} player`}>
    <div className="relative max-h-full max-w-full overflow-hidden bg-white shadow-2xl" style={{ aspectRatio: ratio, width: `min(100vw, calc(100vh * ${ratio}))`, height: `min(100vh, calc(100vw / ${ratio}))` }}><PresentationSlideCanvas slide={slides[index]} /></div>
    <button type="button" onClick={close} className="fixed right-4 top-4 z-[10001] flex items-center gap-2 rounded-xl bg-black/75 px-4 py-2 text-sm font-bold text-white hover:bg-black"><X className="h-4 w-4" />Exit</button>
    <button type="button" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()} className="fixed right-32 top-4 z-[10001] rounded-xl bg-black/75 p-2.5 text-white" aria-label="Toggle fullscreen">{document.fullscreenElement ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
    {meetingBridge?.isHost && meetingBridge?.joined && <button type="button" onClick={() => { if (session.sharedByHost) void meetingBridge.broadcast?.({ active: false, objectId: null, slideIndex: 0 }); setSession((value) => value ? { ...value, sharedByHost: !value.sharedByHost } : value); }} className={`fixed left-4 top-4 z-[10001] rounded-xl px-4 py-2 text-sm font-bold text-white ${session.sharedByHost ? "bg-emerald-600" : "bg-violet-700"}`}>{session.sharedByHost ? "Stop presenting to meeting" : "Present to meeting"}</button>}
    <div className="fixed bottom-5 left-1/2 z-[10001] flex -translate-x-1/2 items-center gap-2 rounded-xl bg-black/75 p-2 text-white"><button type="button" disabled={index === 0 || session.following} onClick={() => setSession((value) => ({ ...value, index: Math.max(0, value.index - 1) }))} className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button><span className="min-w-24 text-center text-sm font-semibold">{index + 1} / {slides.length}{session.following ? " · Following" : ""}</span><button type="button" disabled={index === slides.length - 1 || session.following} onClick={() => setSession((value) => ({ ...value, index: Math.min(slides.length - 1, value.index + 1) }))} className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button></div>
  </div>, document.body);
}

export function PresentationProvider({ children }) {
  const [session, setSession] = useState(null);
  const [meetingBridge, setMeetingBridge] = useState(null);
  const present = useCallback((object, options = {}) => {
    setSession({ object, index: Number(options.startIndex || 0), meeting: Boolean(options.meeting), following: false, sharedByHost: false });
    if (options.fullscreen !== false) void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  const follow = useCallback((object, index) => setSession((current) => current?.object?.id === object.id && current.following
    ? { ...current, object, index: Number(index || 0) }
    : { object, index: Number(index || 0), meeting: true, following: true, sharedByHost: false }), []);
  const stopFollowing = useCallback(() => setSession((current) => current?.following ? null : current), []);
  const configureMeeting = useCallback((bridge) => setMeetingBridge(bridge || null), []);
  const value = useMemo(() => ({ present, follow, stopFollowing, configureMeeting, close: () => setSession(null), session }), [configureMeeting, follow, present, session, stopFollowing]);
  return <PresentationContext.Provider value={value}>{children}<PresentationPortal session={session} setSession={setSession} meetingBridge={meetingBridge} /></PresentationContext.Provider>;
}

export function usePresentationController() {
  const context = useContext(PresentationContext);
  if (!context) throw new Error("PresentationProvider is missing.");
  return context;
}
