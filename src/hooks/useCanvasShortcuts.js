import { useEffect, useRef } from "react";
import { loadShortcuts } from "@/components/canvas/ShortcutsPanel.jsx";
import { isEditableInputTarget } from "@/components/canvas/inputOwnership.js";

// Global canvas keyboard handling (extracted from Canvas.jsx).
// Reloads live when the user remaps shortcuts.
export function useCanvasShortcuts({
  readOnly, objects, selectedIds, setSelectedIds, setTool, setSelectAreaMode, setShowSearch,
  deleteSelected, handleManualSave, handleGroupSelected, handleZoomFit,
  handleUndo, handleRedo, handleCopy, handlePaste, handleDuplicate,
  addObject, centerCoords, stickyColor,
}) {
  const shortcutsRef = useRef(loadShortcuts());
  useEffect(() => {
    const onUpdate = (e) => { shortcutsRef.current = e.detail || loadShortcuts(); };
    window.addEventListener("shortcutsUpdated", onUpdate);
    return () => window.removeEventListener("shortcutsUpdated", onUpdate);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (isEditableInputTarget(e.target)) return;

      const sc = shortcutsRef.current;
      const mods = [];
      if (e.ctrlKey || e.metaKey) mods.push("ctrl");
      if (e.shiftKey) mods.push("shift");
      let key = e.key?.toLowerCase();
      if (key === "backspace" || key === "delete") key = "del";
      const combo = mods.length ? [...mods, key].join("+") : key;

      // Hard-wired editing combos take priority (work regardless of remapping)
      if (e.ctrlKey || e.metaKey) {
        if (key === "k") { e.preventDefault(); setShowSearch(s => !s); return; }
        if (readOnly) return; // viewers/commenters: no edit shortcuts
        if (key === "z" && !e.shiftKey) { e.preventDefault(); handleUndo(); return; }
        if ((key === "z" && e.shiftKey) || key === "y") { e.preventDefault(); handleRedo(); return; }
        if (key === "c") { e.preventDefault(); handleCopy(); return; }
        if (key === "v") { e.preventDefault(); handlePaste(); return; }
        if (key === "x") { e.preventDefault(); handleCopy(); deleteSelected(); return; }
        if (key === "d") { e.preventDefault(); handleDuplicate(); return; }
        if (key === "a") {
          e.preventDefault();
          setSelectedIds((objects || []).filter(o => o.x != null).map(o => o.id));
          return;
        }
      }

      if (readOnly) return;
      const toolMap = { select: "select", hand: "hand", pencil: "pencil", pen: "pen", marker: "marker", highlighter: "highlighter", eraser: "eraser", rect: "rect", ellipse: "ellipse", line: "line", arrow: "arrow" };
      for (const s of sc) {
        if (s.current !== combo) continue;
        if (toolMap[s.id]) { setTool(toolMap[s.id]); return; }
        if (s.id === "escape") { e.preventDefault(); setTool("select"); setSelectAreaMode(false); return; }
        if (s.id === "delete") { e.preventDefault(); deleteSelected(); return; }
        if (s.id === "save") { e.preventDefault(); handleManualSave(); return; }
        if (s.id === "group") { e.preventDefault(); handleGroupSelected(); return; }
        if (s.id === "zoomFit") { e.preventDefault(); handleZoomFit(); return; }
        if (s.id === "addSticky") {
          e.preventDefault();
          const c = centerCoords();
          addObject({ id: Date.now().toString(), type: "sticky", x: c.x - 100, y: c.y - 80, w: 200, h: 160, text: "", color: stickyColor || "#fef9c3" });
          return;
        }
        if (s.id === "addText") {
          e.preventDefault();
          const c = centerCoords();
          addObject({ id: Date.now().toString(), type: "textbox", x: c.x - 120, y: c.y - 40, w: 240, h: 80, text: "", fontSize: 16, color: "#111827" });
          return;
        }
      }

      // Fallback for delete/escape if not bound above
      if (e.key === "Escape") { setTool("select"); setSelectAreaMode(false); }
      if ((e.key === "Backspace" || e.key === "Delete") && selectedIds.length) { e.preventDefault(); deleteSelected(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedIds, objects, deleteSelected, handleManualSave, handleGroupSelected, handleZoomFit,
    handleUndo, handleRedo, handleCopy, handlePaste, handleDuplicate, addObject, centerCoords, readOnly,
    setSelectedIds, setTool, setSelectAreaMode, setShowSearch, stickyColor]);
}
