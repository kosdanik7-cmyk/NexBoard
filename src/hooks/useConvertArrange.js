// ─── Object conversion + smart arrange (with preview) hook ───────────────────

import { useState, useCallback } from "react";
import { performConversion } from "@/components/canvas/convert/convertObject";
import { arrangeObjects } from "@/components/canvas/arrange/arrangeObjects";

export function useConvertArrange({ objects, selectedIds, setObjects, setSelectedIds, pushHistory, saveCanvas, flashAIHighlight, prepareObjects, onObjectsRemoved }) {
  const [layoutPreview, setLayoutPreview] = useState(null); // { originals: [{id,x,y}] }

  const handleConvert = useCallback((target, handling) => {
    let newIds = [];
    setObjects(prev => {
      const r = performConversion(prev, selectedIds, target, handling);
      newIds = r.newIds;
      if (!r.newIds.length) return prev;
      const next = prepareObjects ? prepareObjects(prev, r.next) : r.next;
      const nextIds = new Set(next.map(object => object.id));
      onObjectsRemoved?.(prev.filter(object => !nextIds.has(object.id)).map(object => object.id));
      pushHistory(next);
      saveCanvas(next);
      return next;
    });
    setTimeout(() => {
      if (newIds.length) { setSelectedIds(newIds); flashAIHighlight(newIds); }
    }, 0);
  }, [selectedIds, setObjects, setSelectedIds, pushHistory, saveCanvas, flashAIHighlight, prepareObjects, onObjectsRemoved]);

  // Arrange with PREVIEW: positions move on screen but nothing is saved until Apply
  const handleArrange = useCallback((mode, explicitIds = null) => {
    const ids = Array.isArray(explicitIds) && explicitIds.length ? explicitIds : selectedIds;
    const targets = objects.filter(o => ids.includes(o.id) && o.x != null);
    const updates = arrangeObjects(mode, targets);
    if (!updates.length) return;
    const originals = targets.map(o => ({ id: o.id, x: o.x, y: o.y }));
    const map = {};
    updates.forEach(u => { map[u.id] = u; });
    setObjects(prev => {
      const computed = prev.map(o => map[o.id] ? { ...o, x: map[o.id].x, y: map[o.id].y } : o);
      const next = prepareObjects ? prepareObjects(prev, computed) : computed;
      if (mode === "ai") {
        pushHistory(next);
        saveCanvas(next);
      }
      return next;
    });
    if (mode !== "ai") setLayoutPreview({ originals });
  }, [objects, selectedIds, setObjects, prepareObjects, pushHistory, saveCanvas]);

  const applyLayoutPreview = useCallback(() => {
    setLayoutPreview(null);
    setObjects(prev => { pushHistory(prev); saveCanvas(prev); return prev; });
  }, [setObjects, pushHistory, saveCanvas]);

  const cancelLayoutPreview = useCallback(() => {
    const originals = layoutPreview?.originals || [];
    const map = {};
    originals.forEach(u => { map[u.id] = u; });
    setLayoutPreview(null);
    setObjects(prev => {
      const computed = prev.map(o => map[o.id] ? { ...o, x: map[o.id].x, y: map[o.id].y } : o);
      return prepareObjects ? prepareObjects(prev, computed) : computed;
    });
  }, [layoutPreview, setObjects, prepareObjects]);

  return { handleConvert, handleArrange, layoutPreview, applyLayoutPreview, cancelLayoutPreview };
}
