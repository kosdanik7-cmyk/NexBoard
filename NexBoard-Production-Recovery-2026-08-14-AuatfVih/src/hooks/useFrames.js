// ─── Presentation frames (slides) management ────────────────────────────────
import { useState, useCallback } from "react";

export function useFrames({ objects, setObjects, setSelectedIds }) {
  const [frames, setFrames] = useState([{ id: "frame_default", name: "Frame 1", objects: [] }]);
  const [activeFrameId, setActiveFrameId] = useState("frame_default");
  const [frameTransitioning, setFrameTransitioning] = useState(false);

  const handleAddFrame = useCallback(() => {
    const newId = "frame_" + Date.now();
    const name = `Frame ${frames.length + 1}`;
    setFrames(prev => {
      const updated = prev.map(f => f.id === activeFrameId ? { ...f, objects } : f);
      return [...updated, { id: newId, name, objects: [] }];
    });
    setFrameTransitioning(true);
    setTimeout(() => {
      setObjects([]);
      setActiveFrameId(newId);
      setSelectedIds([]);
      setFrameTransitioning(false);
    }, 180);
  }, [frames, activeFrameId, objects, setObjects, setSelectedIds]);

  const handleSwitchFrame = useCallback((frameId) => {
    if (frameId === activeFrameId) return;
    setFrames(prev => prev.map(f => f.id === activeFrameId ? { ...f, objects } : f));
    setFrameTransitioning(true);
    setTimeout(() => {
      const target = frames.find(f => f.id === frameId);
      setObjects(target?.objects || []);
      setActiveFrameId(frameId);
      setSelectedIds([]);
      setFrameTransitioning(false);
    }, 180);
  }, [activeFrameId, objects, frames, setObjects, setSelectedIds]);

  const handleDeleteFrame = useCallback((frameId) => {
    if (frames.length <= 1) return;
    setFrames(prev => {
      const newFrames = prev.filter(f => f.id !== frameId);
      if (activeFrameId === frameId) {
        const idx = prev.findIndex(f => f.id === frameId);
        const nextFrame = newFrames[Math.min(idx, newFrames.length - 1)];
        setObjects(nextFrame.objects || []);
        setActiveFrameId(nextFrame.id);
      }
      return newFrames;
    });
  }, [frames, activeFrameId, setObjects]);

  const handleRenameFrame = useCallback((frameId, name) => {
    setFrames(prev => prev.map(f => f.id === frameId ? { ...f, name } : f));
  }, []);

  return { frames, activeFrameId, frameTransitioning, handleAddFrame, handleSwitchFrame, handleDeleteFrame, handleRenameFrame };
}