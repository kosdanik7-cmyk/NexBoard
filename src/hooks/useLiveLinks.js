// ─── Live-linked objects hook ────────────────────────────────────────────────
// Loads a project's live links, auto-propagates source → target changes
// (debounced; updates are only produced when values differ, preventing
// infinite loops), and exposes manual sync / create / disconnect handlers.

import { useState, useEffect, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { computeAllSync, computeSyncChanges, parseLinkMeta } from "@/components/canvas/links/liveLinks";

export function useLiveLinks({ projectId, user, objects, setObjects, saveCanvas, pushHistory, flashAIHighlight, isDraggingRef, prepareObjects }) {
  const [canvasLinks, setCanvasLinks] = useState([]);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!projectId) return;
    base44.entities.ObjectRelationship.filter({ project_id: projectId })
      .then(recs => setCanvasLinks(recs || []))
      .catch(() => {});
  }, [projectId]);

  useEffect(() => {
    if (!canvasLinks.length) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (isDraggingRef.current) return;
      const updates = computeAllSync(objects, canvasLinks);
      if (!updates.length) return;
      setObjects(prev => {
        const map = {};
        updates.forEach(u => { map[u.id] = u.changes; });
        const computed = prev.map(o => map[o.id] ? { ...o, ...map[o.id] } : o);
        const n = prepareObjects ? prepareObjects(prev, computed) : computed;
        saveCanvas(n);
        return n;
      });
    }, 600);
    return () => clearTimeout(timerRef.current);
  }, [objects, canvasLinks, saveCanvas, setObjects, isDraggingRef, prepareObjects]);

  const handleLinkSyncNow = useCallback((link) => {
    const meta = parseLinkMeta(link);
    setObjects(prev => {
      const source = prev.find(o => o.id === link.source_object_id);
      const target = prev.find(o => o.id === link.target_object_id);
      if (!source || !target) return prev;
      const changes = computeSyncChanges(meta.kind, source, target);
      if (!changes) return prev;
      const computed = prev.map(o => o.id === target.id ? { ...o, ...changes } : o);
      const n = prepareObjects ? prepareObjects(prev, computed) : computed;
      pushHistory(n);
      saveCanvas(n);
      flashAIHighlight([target.id]);
      return n;
    });
  }, [setObjects, saveCanvas, pushHistory, flashAIHighlight, prepareObjects]);

  const handleCreateLink = useCallback(async ({ kind, sourceId, targetId, refresh }) => {
    const rec = await base44.entities.ObjectRelationship.create({
      project_id: projectId, source_object_id: sourceId, target_object_id: targetId,
      relationship_type: "live_link", automatic: false, created_by: user?.email || "",
      metadata: JSON.stringify({ kind, refresh }),
    }).catch(() => null);
    if (rec) {
      setCanvasLinks(prev => [...prev, rec]);
      handleLinkSyncNow(rec);
    }
  }, [projectId, user, handleLinkSyncNow]);

  const handleDisconnectLink = useCallback((link) => {
    base44.entities.ObjectRelationship.delete(link.id).catch(() => {});
    setCanvasLinks(prev => prev.filter(l => l.id !== link.id));
  }, []);

  return { canvasLinks, handleLinkSyncNow, handleCreateLink, handleDisconnectLink };
}
