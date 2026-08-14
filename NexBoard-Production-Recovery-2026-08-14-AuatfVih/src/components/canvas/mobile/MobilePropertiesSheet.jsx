import React, { useEffect, useState } from "react";
import { Lock, LockOpen, X } from "lucide-react";

const numeric = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export default function MobilePropertiesSheet({ object, onUpdate, onClose }) {
  const [draft, setDraft] = useState(/** @type {Record<string, any>} */ ({}));
  useEffect(() => setDraft({ x: object?.x, y: object?.y, w: object?.w, h: object?.h, rotation: object?.rotation || 0, opacity: object?.opacity ?? 1, color: object?.color || object?.backgroundColor || "#ffffff" }), [object]);
  if (!object) return null;
  const update = (key, value) => { const next = { ...draft, [key]: value }; setDraft(next); onUpdate(object.id, { [key]: value }); };
  const numberField = (key, label, min, max) => <label>{label}<input type="number" inputMode="decimal" min={min} max={max} value={draft[key] ?? ""} onChange={(event) => update(key, numeric(event.target.value))} /></label>;
  return <div className="mobile-properties-sheet absolute inset-x-0 bottom-0 z-50 max-h-[68%] overflow-y-auto rounded-t-3xl border border-gray-200 bg-white p-4 shadow-2xl landscape:left-auto landscape:right-0 landscape:top-0 landscape:max-h-none landscape:w-80 landscape:rounded-none landscape:rounded-l-3xl" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
    <div className="mb-4 flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-wider text-violet-600">Properties</p><h3 className="text-base font-black text-gray-900">{object.title || object.type}</h3></div><button onClick={onClose} aria-label="Close properties" className="grid h-10 w-10 place-items-center rounded-xl bg-gray-100 text-gray-500"><X className="h-5 w-5" /></button></div>
    <div className="grid grid-cols-2 gap-3 text-xs font-bold text-gray-500">{numberField("x", "X", -100000, 100000)}{numberField("y", "Y", -100000, 100000)}{numberField("w", "Width", 10, 100000)}{numberField("h", "Height", 10, 100000)}{numberField("rotation", "Rotation", -360, 360)}<label>Layer<input type="number" inputMode="numeric" value={object.zIndex || 0} onChange={(event) => onUpdate(object.id, { zIndex: Math.round(numeric(event.target.value)) })} /></label></div>
    <label className="mt-4 block text-xs font-bold text-gray-500">Opacity · {Math.round(numeric(draft.opacity, 1) * 100)}%<input className="mt-2 w-full accent-violet-600" type="range" min="0.05" max="1" step="0.05" value={draft.opacity ?? 1} onChange={(event) => update("opacity", Number(event.target.value))} /></label>
    <label className="mt-4 flex items-center justify-between text-xs font-bold text-gray-500">Colour<input className="h-10 w-14 rounded-xl border border-gray-200 p-1" type="color" value={draft.color || "#ffffff"} onChange={(event) => update("color", event.target.value)} /></label>
    <button onClick={() => onUpdate(object.id, { locked: !object.locked, __immediate: true })} className={`mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-black ${object.locked ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-700"}`}>{object.locked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}{object.locked ? "Unlock object" : "Lock object"}</button>
    <style>{`.mobile-properties-sheet input[type=number]{margin-top:6px;width:100%;height:42px;border:1px solid #e5e7eb;border-radius:11px;padding:0 10px;color:#111827;outline:none}.mobile-properties-sheet input[type=number]:focus{border-color:#8b5cf6;box-shadow:0 0 0 3px #ede9fe}`}</style>
  </div>;
}
