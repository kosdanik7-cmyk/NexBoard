import React, { useState, useRef, useEffect } from "react";
import { X, Minus, Maximize2, FileText, List, AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import useBufferedValue from "@/hooks/useBufferedValue";
import sanitizeHtml from "@/lib/sanitizeHtml";

const FONTS = ["Inter", "Georgia", "Times New Roman", "Courier New", "Arial", "Verdana", "Comic Sans MS", "Impact"];
const FONT_SIZES = [8, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];

export default function FloatingDoc({ object, selected, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  const [minimized, setMinimized] = useState(object._minimized || false);
  const [title, onTitleChange, flushTitle] = useBufferedValue(object.title || "", (val) => onUpdate({ title: val }));
  const [showFontMenu, setShowFontMenu] = useState(false);
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [currentFont, setCurrentFont] = useState(object._font || "Inter");
  const [currentSize, setCurrentSize] = useState(object._fontSize || 14);
  const editorRef = useRef(null);
  const isInitialized = useRef(false);

  useEffect(() => {
    if (editorRef.current && !isInitialized.current) {
      editorRef.current.innerHTML = sanitizeHtml(object.content || "");
      isInitialized.current = true;
    }
  }, []);

  const handleHeaderPointerDown = (e) => {
    if (locked || e.button === 2) return;
    if (e.target.tagName === "BUTTON" || e.target.closest("button") || e.target.tagName === "INPUT" || e.target.closest("select")) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    onDragStart?.();
    const startX = e.clientX, startY = e.clientY, originX = object.x, originY = object.y;
    const node = e.currentTarget;
    node.setPointerCapture?.(e.pointerId);
    const onMove = (mv) => {
      if (mv.pointerId !== e.pointerId) return;
      onUpdate({ x: originX + (mv.clientX - startX) / zoom, y: originY + (mv.clientY - startY) / zoom });
    };
    const onUp = (up) => {
      if (up.pointerId !== e.pointerId) return;
      node.releasePointerCapture?.(e.pointerId);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
      onDragEnd?.();
    };
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
  };

  const handleMinimize = () => {
    const next = !minimized;
    setMinimized(next);
    onUpdate({ _minimized: next });
  };

  const format = (cmd, val) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val ?? null);
    onUpdate({ content: editorRef.current?.innerHTML });
  };

  const applyFont = (font) => {
    setCurrentFont(font);
    setShowFontMenu(false);
    onUpdate({ _font: font });
    if (editorRef.current) editorRef.current.style.fontFamily = font;
  };

  const applySize = (sz) => {
    setCurrentSize(sz);
    setShowSizeMenu(false);
    onUpdate({ _fontSize: sz });
    // Apply to selection
    editorRef.current?.focus();
    document.execCommand("fontSize", false, "7");
    const els = editorRef.current?.querySelectorAll('font[size="7"]');
    els?.forEach(el => { el.removeAttribute("size"); el.style.fontSize = sz + "px"; });
    onUpdate({ content: editorRef.current?.innerHTML });
  };

  const btnClass = "p-1.5 rounded-lg hover:bg-white text-gray-500 hover:text-gray-800 transition-all text-xs font-semibold";

  return (
    <div
      onClick={e => { e.stopPropagation(); onSelect(); }}
      onPointerDown={e => e.stopPropagation()}
      style={{
        position: "absolute", left: object.x, top: object.y, width: minimized ? Math.max(object.w, 280) : object.w, height: minimized ? "auto" : object.h,
        zIndex: selected ? 20 : 5, borderRadius: "16px", overflow: "hidden",
        boxShadow: selected && !minimized ? "0 0 0 2px #7c3aed, 0 20px 60px rgba(0,0,0,0.15)" : selected && minimized ? "0 0 0 2px #7c3aed, 0 4px 16px rgba(0,0,0,0.1)" : "0 8px 32px rgba(0,0,0,0.12)",
        background: "white", border: "1px solid #e5e7eb",
        display: "flex", flexDirection: "column",
        animation: "docExpand 0.18s cubic-bezier(0.34,1.56,0.64,1)",
      }}
    >
      <div onPointerDown={handleHeaderPointerDown} className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 cursor-grab select-none flex-shrink-0 touch-none" style={{ background: "linear-gradient(to right, #f8faff, #faf8ff)" }}>
        <FileText className="w-4 h-4 text-blue-500 flex-shrink-0" />
        <input value={title} onChange={onTitleChange} onBlur={flushTitle} onMouseDown={e => e.stopPropagation()} className="flex-1 text-sm font-semibold text-gray-800 bg-transparent focus:outline-none min-w-0" placeholder="Document title..." />
        <button onClick={handleMinimize} className="p-1 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 flex-shrink-0">
          {minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
        </button>
        <button onClick={e => { e.stopPropagation(); onDelete(); }} className="p-1 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 flex-shrink-0">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!minimized && (
        <>
          {/* Toolbar */}
          <div className="flex items-center gap-1 px-3 py-1.5 border-b border-gray-100 bg-gray-50/70 flex-shrink-0 flex-wrap overflow-visible">
            {/* Font picker */}
            <div className="relative">
              <button
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); setShowFontMenu(s => !s); setShowSizeMenu(false); }}
                className="px-2 py-1 rounded-lg hover:bg-white border border-gray-200 text-xs text-gray-600 min-w-[90px] text-left"
                style={{ fontFamily: currentFont }}
              >
                {currentFont}
              </button>
              {showFontMenu && (
                <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-50 w-48 py-1 max-h-48 overflow-y-auto">
                  {FONTS.map(f => (
                    <button key={f} onMouseDown={e => { e.preventDefault(); e.stopPropagation(); applyFont(f); }}
                      className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 ${currentFont === f ? "text-purple-600 font-semibold" : "text-gray-700"}`}
                      style={{ fontFamily: f }}>
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Font size picker */}
            <div className="relative">
              <button
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); setShowSizeMenu(s => !s); setShowFontMenu(false); }}
                className="px-2 py-1 rounded-lg hover:bg-white border border-gray-200 text-xs text-gray-600 w-14 text-center"
              >
                {currentSize}px
              </button>
              {showSizeMenu && (
                <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-50 w-20 py-1 max-h-48 overflow-y-auto">
                  {FONT_SIZES.map(sz => (
                    <button key={sz} onMouseDown={e => { e.preventDefault(); e.stopPropagation(); applySize(sz); }}
                      className={`w-full text-center px-3 py-1.5 text-xs hover:bg-gray-50 ${currentSize === sz ? "text-purple-600 font-semibold" : "text-gray-700"}`}>
                      {sz}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-px h-4 bg-gray-200 mx-0.5" />
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("bold"); }} title="Bold" className={btnClass + " font-bold"}>B</button>
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("italic"); }} title="Italic" className={btnClass + " italic"}>I</button>
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("underline"); }} title="Underline" className={btnClass + " underline"}>U</button>
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("strikeThrough"); }} title="Strike" className={btnClass + " line-through"}>S</button>
            <div className="w-px h-4 bg-gray-200 mx-0.5" />
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("insertUnorderedList"); }} title="Bullet List" className={btnClass}><List className="w-3 h-3" /></button>
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("insertOrderedList"); }} title="Numbered List" className={btnClass}><span className="text-xs">1.</span></button>
            <div className="w-px h-4 bg-gray-200 mx-0.5" />
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("justifyLeft"); }} className={btnClass}><AlignLeft className="w-3 h-3" /></button>
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("justifyCenter"); }} className={btnClass}><AlignCenter className="w-3 h-3" /></button>
            <button onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("justifyRight"); }} className={btnClass}><AlignRight className="w-3 h-3" /></button>
            <div className="w-px h-4 bg-gray-200 mx-0.5" />
            {[1, 2, 3].map(h => (
              <button key={h} onMouseDown={e => { e.preventDefault(); e.stopPropagation(); format("formatBlock", `h${h}`); }}
                className="px-1.5 py-1 rounded text-xs font-bold text-gray-500 hover:bg-white hover:text-gray-800">H{h}</button>
            ))}
          </div>

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={e => onUpdate({ content: e.currentTarget.innerHTML })}
            onMouseDown={e => e.stopPropagation()}
            onKeyDown={e => e.stopPropagation()}
            className="flex-1 p-5 text-sm text-gray-700 leading-relaxed focus:outline-none overflow-y-auto"
            style={{ fontFamily: currentFont, fontSize: currentSize, minHeight: 100, userSelect: "text", WebkitUserSelect: "text", cursor: "text" }}
          />
        </>
      )}

    </div>
  );
}
