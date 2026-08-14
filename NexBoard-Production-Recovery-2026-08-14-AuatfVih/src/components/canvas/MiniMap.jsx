import React, { useRef, useEffect, useCallback } from "react";
import { X } from "lucide-react";

const W = 200, H = 150;

export default function MiniMap({ objects, pan, zoom, onNavigate, onClose }) {
  const canvasRef = useRef(null);

  const getScaleInfo = useCallback(() => {
    let minX = 0, maxX = 1200, minY = 0, maxY = 800;
    objects.forEach(obj => {
      if (obj.x != null) {
        minX = Math.min(minX, obj.x - 60);
        maxX = Math.max(maxX, obj.x + (obj.w || 100) + 60);
        minY = Math.min(minY, obj.y - 60);
        maxY = Math.max(maxY, obj.y + (obj.h || 100) + 60);
      }
      if (obj.type === "drawing" && obj.points?.length) {
        obj.points.forEach(p => {
          minX = Math.min(minX, p.x - 10);
          maxX = Math.max(maxX, p.x + 10);
          minY = Math.min(minY, p.y - 10);
          maxY = Math.max(maxY, p.y + 10);
        });
      }
    });
    const worldW = maxX - minX, worldH = maxY - minY;
    const scaleX = W / worldW, scaleY = H / worldH;
    const scale = Math.min(scaleX, scaleY) * 0.9;
    const offX = (W - worldW * scale) / 2 - minX * scale;
    const offY = (H - worldH * scale) / 2 - minY * scale;
    return { scale, offX, offY };
  }, [objects]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, W, H);

    const { scale, offX, offY } = getScaleInfo();

    // Dot grid
    ctx.fillStyle = "#cbd5e1";
    for (let x = 0; x < W; x += 12) {
      for (let y = 0; y < H; y += 12) {
        ctx.beginPath();
        ctx.arc(x, y, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    objects.forEach(obj => {
      if (obj.hidden) return;
      if (obj.type === "drawing" && obj.points?.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = obj.color || "#666";
        ctx.lineWidth = Math.max(0.5, (obj.size || 2) * scale);
        ctx.globalAlpha = obj.opacity ?? 1;
        const pts = obj.points;
        ctx.moveTo(offX + pts[0].x * scale, offY + pts[0].y * scale);
        pts.slice(1).forEach(p => ctx.lineTo(offX + p.x * scale, offY + p.y * scale));
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (obj.type === "shape") {
        // draw as a simple colored rect for performance
        ctx.fillStyle = (obj.color || "#7c3aed") + "33";
        ctx.strokeStyle = obj.color || "#7c3aed";
        ctx.lineWidth = 0.5;
        const bx = offX + (obj.x || 0) * scale;
        const by = offY + (obj.y || 0) * scale;
        const bw = Math.max(2, (obj.w || 40) * scale);
        const bh = Math.max(2, (obj.h || 40) * scale);
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
      } else if (obj.x != null) {
        const colors = { sticky: obj.color || "#fef9c3", doc: "#dbeafe", sheet: "#dcfce7", textbox: "#f1f5f9", image: "#e5e7eb", table: "#fef3c7" };
        ctx.fillStyle = colors[obj.type] || "#e5e7eb";
        ctx.strokeStyle = "#d1d5db";
        ctx.lineWidth = 0.5;
        const bx = offX + obj.x * scale;
        const by = offY + obj.y * scale;
        const bw = Math.max(2, (obj.w || 80) * scale);
        const bh = Math.max(2, (obj.h || 60) * scale);
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
      }
    });

    // Viewport rect
    const el = document.querySelector("[data-canvas-bg]");
    const vpW = (el?.clientWidth || 1200) / zoom;
    const vpH = (el?.clientHeight || 800) / zoom;
    const vpX = -pan.x / zoom;
    const vpY = -pan.y / zoom;

    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.9;
    ctx.strokeRect(offX + vpX * scale, offY + vpY * scale, vpW * scale, vpH * scale);
    ctx.fillStyle = "rgba(124,58,237,0.07)";
    ctx.fillRect(offX + vpX * scale, offY + vpY * scale, vpW * scale, vpH * scale);
    ctx.globalAlpha = 1;
  }, [objects, pan, zoom, getScaleInfo]);

  const handleClick = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const { scale, offX, offY } = getScaleInfo();
    const canvasX = (mx - offX) / scale;
    const canvasY = (my - offY) / scale;
    const el = document.querySelector("[data-canvas-bg]");
    const vpW = el?.clientWidth || 1200;
    const vpH = el?.clientHeight || 800;
    onNavigate({
      x: -(canvasX * zoom - vpW / 2),
      y: -(canvasY * zoom - vpH / 2),
    });
  }, [getScaleInfo, zoom, onNavigate]);

  return (
    <div className="absolute bottom-4 right-4 z-20 rounded-xl border border-gray-200 shadow-xl overflow-hidden"
      style={{ width: W, height: H, background: "#f8fafc" }}>
      <div className="absolute top-1 right-1 z-10">
        <button onClick={onClose}
          className="w-5 h-5 bg-white/90 rounded-full flex items-center justify-center hover:bg-gray-100 text-gray-400 shadow-sm">
          <X className="w-2.5 h-2.5" />
        </button>
      </div>
      <canvas ref={canvasRef} width={W} height={H} onClick={handleClick}
        style={{ cursor: "crosshair", display: "block" }} />
      <div className="absolute bottom-1 left-2 text-[9px] text-gray-400 font-medium pointer-events-none">Mini Map</div>
    </div>
  );
}