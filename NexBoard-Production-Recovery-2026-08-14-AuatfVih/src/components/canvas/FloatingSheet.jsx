import React, { useState, useRef, useEffect } from "react";
import { X, Minus, Maximize2, Table2, Plus } from "lucide-react";
import useBufferedValue from "@/hooks/useBufferedValue";

function colLetter(n) {
  let s = "";
  n++;
  while (n > 0) { n--; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26); }
  return s;
}

// Small arithmetic parser for formulas. It deliberately accepts only numbers,
// parentheses and arithmetic operators; spreadsheet content is never executed
// as JavaScript.
function evaluateArithmetic(source) {
  const compact = String(source).replace(/\s+/g, "");
  const tokens = compact.match(/\d*\.?\d+(?:e[+-]?\d+)?|[()+\-*/%]/gi) || [];
  if (tokens.join("") !== compact) throw new Error("Unsupported formula expression");
  let index = 0;
  const expression = () => {
    let value = term();
    while (tokens[index] === "+" || tokens[index] === "-") {
      const operator = tokens[index++];
      const right = term();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  };
  const term = () => {
    let value = factor();
    while (["*", "/", "%"].includes(tokens[index])) {
      const operator = tokens[index++];
      const right = factor();
      value = operator === "*" ? value * right : operator === "/" ? value / right : value % right;
    }
    return value;
  };
  const factor = () => {
    if (tokens[index] === "+" || tokens[index] === "-") {
      const operator = tokens[index++];
      const value = factor();
      return operator === "-" ? -value : value;
    }
    if (tokens[index] === "(") {
      index += 1;
      const value = expression();
      if (tokens[index++] !== ")") throw new Error("Unclosed formula group");
      return value;
    }
    const value = Number(tokens[index++]);
    if (!Number.isFinite(value)) throw new Error("Invalid number");
    return value;
  };
  const result = expression();
  if (index !== tokens.length || !Number.isFinite(result)) throw new Error("Invalid formula");
  return result;
}

function evalFormula(val, rows) {
  if (!val || !String(val).startsWith("=")) return val;
  try {
    const expr = String(val).slice(1).toUpperCase().trim();
    const cellRef = (ref) => {
      const match = ref.match(/^([A-Z]+)(\d+)$/);
      if (!match) return 0;
      let col = 0;
      for (let i = 0; i < match[1].length; i++) col = col * 26 + (match[1].charCodeAt(i) - 64);
      col--;
      const row = parseInt(match[2]) - 1;
      const v = rows[row]?.[col]?.value ?? rows[row]?.[col] ?? 0;
      return Number.parseFloat(String(v)) || 0;
    };
    const expandRange = (range) => {
      const parts = range.split(":");
      if (parts.length !== 2) return range.split(",").map(r => cellRef(r.trim()));
      const s = parts[0].trim().match(/^([A-Z]+)(\d+)$/);
      const e = parts[1].trim().match(/^([A-Z]+)(\d+)$/);
      if (!s || !e) return [];
      const sc = s[1].split("").reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
      const ec = e[1].split("").reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
      const sr = parseInt(s[2]) - 1, er = parseInt(e[2]) - 1;
      const vals = [];
      for (let r = sr; r <= er; r++) for (let c = sc; c <= ec; c++) {
        const v = rows[r]?.[c]?.value ?? rows[r]?.[c] ?? 0;
        vals.push(Number.parseFloat(String(v)) || 0);
      }
      return vals;
    };
    // Handle functions
    const fnMatch = expr.match(/^(\w+)\((.+)\)$/);
    if (fnMatch) {
      const fn = fnMatch[1];
      const args = fnMatch[2];
      const nums = expandRange(args).filter(v => !isNaN(v));
      if (fn === "SUM") return nums.reduce((a, b) => a + b, 0);
      if (fn === "AVERAGE" || fn === "AVG") return nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length) : 0;
      if (fn === "MAX") return Math.max(...nums);
      if (fn === "MIN") return Math.min(...nums);
      if (fn === "COUNT") return nums.length;
      if (fn === "COUNTA") return expandRange(args).filter(v => v !== "" && v !== null && v !== undefined).length;
      if (fn === "ROUND") {
        const parts = args.split(",");
        return Math.round(Number.parseFloat(parts[0]) * Math.pow(10, Number.parseInt(parts[1] || "0"))) / Math.pow(10, Number.parseInt(parts[1] || "0"));
      }
      if (fn === "ABS") return Math.abs(parseFloat(expandRange(args)[0]) || 0);
      if (fn === "SQRT") return Math.sqrt(parseFloat(expandRange(args)[0]) || 0);
      if (fn === "IF") {
        const ps = args.split(",");
        const comparison = ps[0]?.match(/^(.+?)(<=|>=|<>|!=|=|<|>)(.+)$/);
        if (!comparison) return "#ERR";
        const scalar = (part) => {
          const trimmed = part.trim();
          if (/^[A-Z]+\d+$/.test(trimmed)) return cellRef(trimmed);
          if (/^".*"$/.test(trimmed)) return trimmed.slice(1, -1);
          return evaluateArithmetic(trimmed.replace(/([A-Z]+\d+)/g, (ref) => String(cellRef(ref))));
        };
        const left = scalar(comparison[1]);
        const right = scalar(comparison[3]);
        const operator = comparison[2];
        const cond = operator === "=" ? left === right
          : operator === "!=" || operator === "<>" ? left !== right
            : operator === ">" ? left > right
              : operator === "<" ? left < right
                : operator === ">=" ? left >= right : left <= right;
        return cond ? ps[1]?.trim().replace(/"/g, "") : ps[2]?.trim().replace(/"/g, "") || 0;
      }
      if (fn === "CONCAT" || fn === "CONCATENATE") {
        return args.split(",").map(a => { const v = expandRange(a.trim()); return v.length ? v[0] : a.replace(/"/g, "").trim(); }).join("");
      }
      if (fn === "LEN") return String(expandRange(args)[0] || "").length;
      if (fn === "UPPER") return String(expandRange(args)[0] || "").toUpperCase();
      if (fn === "LOWER") return String(expandRange(args)[0] || "").toLowerCase();
    }
    // Cell references in expressions
    const resolved = expr.replace(/([A-Z]+\d+)/g, (ref) => String(cellRef(ref)));
    return evaluateArithmetic(resolved);
  } catch { return "#ERR"; }
}

const DEFAULT_ROWS = 20;
const DEFAULT_COLS = 8;
const ROW_H = 26;
const COL_W = 90;
const ROW_NUM_W = 36;

export default function FloatingSheet({ object, selected, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd, onPasteToCanvas = null }) {
  const [minimized, setMinimized] = useState(object._minimized || false);
  const [title, onTitleChange, flushTitle] = useBufferedValue(object.title || "", (val) => onUpdate({ title: val }));
  const [editCell, setEditCell] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [selection, setSelection] = useState(null);
  const [selStart, setSelStart] = useState(null);
  const [formulaBar, setFormulaBar] = useState("");
  const [colWidths, setColWidths] = useState({});
  const inputRef = useRef(null);

  // Build rows: always a 2d array of strings, auto-expand
  const rawRows = object.rows || Array.from({ length: DEFAULT_ROWS }, () => Array(DEFAULT_COLS).fill(""));
  const numRows = Math.max(DEFAULT_ROWS, rawRows.length + 5);
  const numCols = Math.max(DEFAULT_COLS, Math.max(...rawRows.map(r => r.length || 0), DEFAULT_COLS) + 3);
  const rows = Array.from({ length: numRows }, (_, ri) =>
    Array.from({ length: numCols }, (_, ci) => rawRows[ri]?.[ci] ?? "")
  );

  useEffect(() => {
    if (editCell && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editCell]);

  const getCell = (r, c) => rows[r]?.[c] ?? "";
  const setCell = (r, c, val) => {
    const newRows = rows.map((row, ri) =>
      ri === r ? row.map((cell, ci) => ci === c ? val : cell) : row
    );
    onUpdate({ rows: newRows });
  };

  const startEdit = (r, c) => {
    const val = getCell(r, c);
    setEditCell({ r, c });
    setEditValue(String(val));
    setFormulaBar(String(val));
    setSelection({ r1: r, c1: c, r2: r, c2: c });
  };

  const commitEdit = () => {
    if (!editCell) return;
    setCell(editCell.r, editCell.c, editValue);
    setFormulaBar(editValue);
    setEditCell(null);
  };

  const handleCellKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit();
      const nextR = editCell.r + 1;
      startEdit(nextR, editCell.c);
    } else if (e.key === "Tab") {
      e.preventDefault();
      commitEdit();
      const nextC = editCell.c + 1;
      startEdit(editCell.r, nextC);
    } else if (e.key === "Escape") {
      setEditCell(null);
      setEditValue("");
    } else if (e.key === "ArrowDown") {
      e.preventDefault(); commitEdit(); startEdit(editCell.r + 1, editCell.c);
    } else if (e.key === "ArrowUp") {
      e.preventDefault(); commitEdit(); if (editCell.r > 0) startEdit(editCell.r - 1, editCell.c);
    } else if (e.key === "ArrowLeft" && e.target.selectionStart === 0) {
      e.preventDefault(); commitEdit(); if (editCell.c > 0) startEdit(editCell.r, editCell.c - 1);
    } else if (e.key === "ArrowRight" && e.target.selectionStart === editValue.length) {
      e.preventDefault(); commitEdit(); startEdit(editCell.r, editCell.c + 1);
    }
  };

  const handleTableKeyDown = (e) => {
    if (!selection || editCell) return;
    const { r1, c1 } = selection;
    const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dr, dc] = moves[e.key];
      const nr = Math.max(0, r1 + dr), nc = Math.max(0, c1 + dc);
      setSelection({ r1: nr, c1: nc, r2: nr, c2: nc });
    } else if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startEdit(r1, c1);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      const { r1, c1, r2, c2 } = selection;
      const newRows = rows.map((row, ri) =>
        ri >= Math.min(r1,r2) && ri <= Math.max(r1,r2)
          ? row.map((cell, ci) => ci >= Math.min(c1,c2) && ci <= Math.max(c1,c2) ? "" : cell)
          : row
      );
      onUpdate({ rows: newRows });
    } else if (!e.ctrlKey && !e.metaKey && e.key.length === 1) {
      startEdit(r1, c1);
      setEditValue(e.key);
    }
  };

  const isCellSelected = (r, c) => {
    if (!selection) return false;
    const { r1, c1, r2, c2 } = selection;
    return r >= Math.min(r1,r2) && r <= Math.max(r1,r2) && c >= Math.min(c1,c2) && c <= Math.max(c1,c2);
  };

  const isActiveCell = (r, c) => selection?.r1 === r && selection?.c1 === c && selection?.r2 === r && selection?.c2 === c;

  const handleCellPointerDown = (e, r, c) => {
    e.stopPropagation();
    if (editCell && (editCell.r !== r || editCell.c !== c)) commitEdit();
    setSelStart({ r, c });
    setSelection({ r1: r, c1: c, r2: r, c2: c });
    const val = getCell(r, c);
    setFormulaBar(String(val));
  };

  const handleColResize = (e, ci) => {
    e.stopPropagation(); e.preventDefault();
    const startX = e.clientX;
    const startW = colWidths[ci] ?? COL_W;
    const pointerId = e.pointerId;
    const node = e.currentTarget;
    node.setPointerCapture?.(pointerId);
    const onMove = (mv) => {
      if (mv.pointerId !== pointerId) return;
      setColWidths(w => ({ ...w, [ci]: Math.max(40, startW + (mv.clientX - startX) / zoom) }));
    };
    const onUp = (up) => {
      if (up.pointerId !== pointerId) return;
      node.releasePointerCapture?.(pointerId);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
    };
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
  };

  const handleHeaderPointerDown = (e) => {
    if (locked || e.button === 2) return;
    if (e.target.tagName === "INPUT" || e.target.closest("button") || e.target.closest("[data-resize]")) return;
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

  const addRow = () => {
    const newRows = [...rows, Array(numCols).fill("")];
    onUpdate({ rows: newRows });
  };

  const addCol = () => {
    const newRows = rows.map(row => [...row, ""]);
    onUpdate({ rows: newRows });
  };

  const selCellLabel = selection ? `${colLetter(selection.c1)}${selection.r1 + 1}` : "";

  const getDisplayVal = (r, c) => {
    const v = getCell(r, c);
    if (String(v).startsWith("=")) return String(evalFormula(v, rows));
    return v;
  };

  return (
    <div
      onClick={e => { e.stopPropagation(); onSelect(); }}
      onPointerDown={e => e.stopPropagation()}
      style={{
        position: "absolute", left: object.x, top: object.y,
        width: object.w, height: minimized ? "auto" : object.h,
        zIndex: selected ? 20 : 5, borderRadius: "16px", overflow: "hidden",
        boxShadow: selected ? "0 0 0 2px #7c3aed, 0 20px 60px rgba(0,0,0,0.15)" : "0 8px 32px rgba(0,0,0,0.12)",
        background: "white", border: "1px solid #e5e7eb",
        display: "flex", flexDirection: "column",
      }}
    >
      {/* Title bar */}
      <div onPointerDown={handleHeaderPointerDown} className="flex items-center gap-2 px-4 py-2.5 border-b border-gray-100 cursor-grab select-none flex-shrink-0 touch-none" style={{ background: "linear-gradient(to right, #f0fdf4, #f8fffe)" }}>
        <Table2 className="w-4 h-4 text-green-600 flex-shrink-0" />
        <input value={title} onChange={onTitleChange} onBlur={flushTitle} onMouseDown={e => e.stopPropagation()} className="flex-1 text-sm font-semibold text-gray-800 bg-transparent focus:outline-none min-w-0" placeholder="Sheet title..." />
        <button onClick={() => { const n = !minimized; setMinimized(n); onUpdate({ _minimized: n }); }} className="p-1 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600">
          {minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
        </button>
        <button onClick={e => { e.stopPropagation(); onDelete(); }} className="p-1 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!minimized && (
        <>
          {/* Formula bar */}
          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100 bg-gray-50/70 flex-shrink-0">
            <span className="text-xs font-mono font-bold text-gray-500 w-12 flex-shrink-0 text-center">{selCellLabel}</span>
            <div className="w-px h-4 bg-gray-200" />
            <input
              value={editCell ? editValue : formulaBar}
              onChange={e => {
                if (editCell) { setEditValue(e.target.value); setFormulaBar(e.target.value); }
                else if (selection) { startEdit(selection.r1, selection.c1); setEditValue(e.target.value); }
              }}
              onKeyDown={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              placeholder="Enter value or formula (=SUM(A1:A5))"
              className="flex-1 text-xs text-gray-700 bg-transparent focus:outline-none font-mono"
            />
          </div>

          {/* Toolbar */}
          <div className="flex items-center gap-1 px-3 py-1.5 border-b border-gray-100 bg-gray-50/50 flex-shrink-0 flex-wrap">
            <span className="text-[10px] text-gray-400 font-medium mr-1">Functions:</span>
            {["SUM", "AVG", "MAX", "MIN", "COUNT"].map(fn => (
              <button key={fn}
                onClick={() => { if (selection) { startEdit(selection.r1, selection.c1); setEditValue(`=${fn}(`); } }}
                onMouseDown={e => e.stopPropagation()}
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-white border border-gray-200 text-gray-600 hover:border-green-300 hover:text-green-700 transition-colors"
              >
                {fn}
              </button>
            ))}
            <div className="flex-1" />
            <button onClick={addRow} onMouseDown={e => e.stopPropagation()} title="Add row" className="p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors">
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Grid */}
          <div
            className="flex-1 overflow-auto min-h-0 focus:outline-none"
            tabIndex={0}
            onKeyDown={handleTableKeyDown}
            onMouseDown={e => e.stopPropagation()}
            onMouseLeave={() => setSelStart(null)}
          >
            <table className="border-collapse text-xs select-none" style={{ tableLayout: "fixed" }}>
              <thead>
                <tr>
                  <th style={{ width: ROW_NUM_W, minWidth: ROW_NUM_W }} className="bg-gray-50 border border-gray-200 text-gray-400 font-medium sticky top-0 left-0 z-10" />
                  {Array.from({ length: numCols }, (_, ci) => {
                    const cw = colWidths[ci] ?? COL_W;
                    return (
                      <th key={ci} style={{ width: cw, minWidth: cw }} className="bg-gray-50 border border-gray-200 text-gray-500 font-semibold sticky top-0 z-10 relative group">
                        <div className="flex items-center justify-center py-1.5 px-1">
                          {colLetter(ci)}
                        </div>
                        <div data-resize="true" onPointerDown={e => handleColResize(e, ci)}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 group-hover:opacity-100 hover:bg-blue-300 z-20" />
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: numRows }, (_, ri) => (
                  <tr key={ri}>
                    <td style={{ height: ROW_H, minWidth: ROW_NUM_W }} className="bg-gray-50 border border-gray-200 text-gray-400 font-medium text-center text-[10px] sticky left-0 z-10">
                      {ri + 1}
                    </td>
                    {Array.from({ length: numCols }, (_, ci) => {
                      const isEditing = editCell?.r === ri && editCell?.c === ci;
                      const isSel = isCellSelected(ri, ci);
                      const isActive = isActiveCell(ri, ci);
                      const cw = colWidths[ci] ?? COL_W;
                      const displayVal = isEditing ? editValue : getDisplayVal(ri, ci);

                      return (
                        <td key={ci}
                          style={{ height: ROW_H, width: cw, maxWidth: cw }}
                          className={`border border-gray-100 p-0 relative ${isSel && !isEditing ? "bg-blue-50" : ""} ${isActive ? "ring-1 ring-inset ring-blue-400" : ""}`}
                          onPointerDown={e => handleCellPointerDown(e, ri, ci)}
                          onPointerEnter={() => { if (selStart) setSelection({ r1: selStart.r, c1: selStart.c, r2: ri, c2: ci }); }}
                          onPointerUp={() => setSelStart(null)}
                          onPointerCancel={() => setSelStart(null)}
                          onDoubleClick={e => { e.stopPropagation(); startEdit(ri, ci); }}
                        >
                          {isEditing ? (
                            <input
                              ref={inputRef}
                              value={editValue}
                              onChange={e => { setEditValue(e.target.value); setFormulaBar(e.target.value); }}
                              onBlur={commitEdit}
                              onKeyDown={handleCellKeyDown}
                              onMouseDown={e => e.stopPropagation()}
                              className="absolute inset-0 w-full h-full px-1.5 text-xs text-gray-800 focus:outline-none bg-white ring-2 ring-blue-400 z-20 font-mono"
                            />
                          ) : (
                            <div className="w-full h-full px-1.5 flex items-center overflow-hidden whitespace-nowrap text-gray-700 font-mono" title={String(displayVal)}>
                              {String(displayVal || "")}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

    </div>
  );
}
