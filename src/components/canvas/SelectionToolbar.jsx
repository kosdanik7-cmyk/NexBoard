import React from "react";
import { Group, Copy, Trash2, EyeOff, X, Focus } from "lucide-react";

// Floating multi-selection toolbar: shows the selection count and the most
// useful bulk actions. Positioned above the frame strip so it never covers content.
export default function SelectionToolbar({ count, onGroup, onDuplicate, onDelete, onToggleHiddenFromOthers, onFocus, onClear }) {
  const Btn = ({ icon: Icon, label, onClick, danger = false }) => (
    <button onClick={onClick} title={label}
      className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[9px] font-bold transition-colors ${danger ? "text-red-500 hover:bg-red-50" : "text-gray-600 hover:bg-gray-100"}`}>
      <Icon className="w-3 h-3" /> {label}
    </button>
  );

  return (
    <div className="absolute bottom-24 sm:bottom-20 left-1/2 -translate-x-1/2 z-40 bg-white border border-gray-200 rounded-2xl shadow-2xl px-2 py-1 flex items-center gap-0.5 max-w-[calc(100vw-16px)] overflow-x-auto"
      style={{ animation: "popIn 0.15s ease" }}>
      <span className="px-2 text-[9px] font-black text-purple-700 bg-purple-50 rounded-full py-0.5">{count} selected</span>
      <Btn icon={Group} label="Group" onClick={onGroup} />
      <Btn icon={Focus} label="Focus" onClick={onFocus} />
      <Btn icon={Copy} label="Duplicate" onClick={onDuplicate} />
      <Btn icon={EyeOff} label="Hide from others" onClick={onToggleHiddenFromOthers} />
      <Btn icon={Trash2} label="Delete" onClick={onDelete} danger />
      <button onClick={onClear} className="p-1 rounded-lg text-gray-300 hover:text-gray-600" title="Clear selection"><X className="w-3 h-3" /></button>
    </div>
  );
}
