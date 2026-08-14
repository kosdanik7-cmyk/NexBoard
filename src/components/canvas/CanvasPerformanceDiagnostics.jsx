import React, { useEffect, useState } from "react";

const enabled = () => typeof window !== "undefined" && (import.meta.env.DEV || new URLSearchParams(window.location.search).get("canvasPerf") === "1");

export default function CanvasPerformanceDiagnostics({ objectCount }) {
  const [metrics, setMetrics] = useState({ fps: 60, longFrames: 0, pointerLatency: 0, resourcesPerDrag: 0, objectCount });

  useEffect(() => {
    if (!enabled()) return undefined;
    let frame = 0;
    let count = 0;
    let started = performance.now();
    let longFrames = 0;
    let lastFrame = started;
    let dragResources = 0;
    let dragStart = 0;

    const tick = (now) => {
      count += 1;
      if (now - lastFrame > 34) longFrames += 1;
      lastFrame = now;
      if (now - started >= 1000) {
        setMetrics((current) => ({ ...current, fps: Math.round((count * 1000) / (now - started)), longFrames, objectCount }));
        count = 0; longFrames = 0; started = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const startDrag = (event) => {
      dragStart = event.detail?.at || performance.now();
      dragResources = performance.getEntriesByType("resource").length;
    };
    const firstPaint = (event) => {
      if (!dragStart) return;
      setMetrics((current) => ({ ...current, pointerLatency: Math.round((event.detail?.at || performance.now()) - dragStart) }));
      dragStart = 0;
    };
    const endDrag = () => setMetrics((current) => ({ ...current, resourcesPerDrag: Math.max(0, performance.getEntriesByType("resource").length - dragResources) }));
    window.addEventListener("nexboard-canvas-drag-start", startDrag);
    window.addEventListener("nexboard-canvas-drag-frame", firstPaint);
    window.addEventListener("nexboard-canvas-drag-end", endDrag);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("nexboard-canvas-drag-start", startDrag);
      window.removeEventListener("nexboard-canvas-drag-frame", firstPaint);
      window.removeEventListener("nexboard-canvas-drag-end", endDrag);
    };
  }, [objectCount]);

  if (!enabled()) return null;
  return (
    <aside data-context-ui="true" className="pointer-events-none absolute bottom-3 left-3 z-[120] rounded-lg bg-slate-950/85 px-3 py-2 font-mono text-[10px] leading-4 text-white shadow-lg" aria-label="Canvas performance diagnostics">
      <div>{metrics.fps} fps · {metrics.pointerLatency} ms input</div>
      <div>{metrics.longFrames} long frames · {metrics.resourcesPerDrag} drag requests · {metrics.objectCount} objects</div>
    </aside>
  );
}
