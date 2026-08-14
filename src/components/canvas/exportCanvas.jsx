/**
 * exportCanvas.jsx
 * Renders all canvas objects onto a native HTML5 Canvas and exports as image/PDF.
 */

import { buildShapePath } from "./ShapeRenderer.jsx";
import { exportAdapterFor } from "./exportAdapters.js";

function pointOf(point) {
  if (Array.isArray(point)) return { x: Number(point[0]) || 0, y: Number(point[1]) || 0 };
  return { x: Number(point?.x) || 0, y: Number(point?.y) || 0 };
}

function buildSmoothPath(points) {
  if (!points || points.length < 2) return null;
  const normalized = points.map(pointOf);
  const path = new Path2D();
  path.moveTo(normalized[0].x, normalized[0].y);
  for (let i = 1; i < normalized.length - 1; i++) {
    const mx = (normalized[i].x + normalized[i + 1].x) / 2;
    const my = (normalized[i].y + normalized[i + 1].y) / 2;
    path.quadraticCurveTo(normalized[i].x, normalized[i].y, mx, my);
  }
  path.lineTo(normalized[normalized.length - 1].x, normalized[normalized.length - 1].y);
  return path;
}

function drawBgPattern(ctx, style, width, height) {
  ctx.fillStyle = style === "plain" ? "#ffffff" : "#f8fafc";
  ctx.fillRect(0, 0, width, height);
  if (style === "dots") {
    ctx.fillStyle = "#cbd5e1";
    const gap = 24;
    for (let x = gap; x < width; x += gap)
      for (let y = gap; y < height; y += gap) {
        ctx.beginPath(); ctx.arc(x, y, 1.2, 0, Math.PI * 2); ctx.fill();
      }
  } else if (style === "grid") {
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 0.5;
    const gap = 24;
    for (let x = 0; x < width; x += gap) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
    for (let y = 0; y < height; y += gap) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  } else if (style === "lines") {
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 0.5;
    for (let y = 0; y < height; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  }
}

async function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  if (!text) return y;
  let cy = y;
  for (const rawLine of text.split("\n")) {
    let line = "";
    for (const word of rawLine.split(" ")) {
      const testLine = line + word + " ";
      if (ctx.measureText(testLine).width > maxWidth && line !== "") {
        ctx.fillText(line.trim(), x, cy);
        line = word + " ";
        cy += lineHeight;
      } else { line = testLine; }
    }
    if (line.trim()) ctx.fillText(line.trim(), x, cy);
    cy += lineHeight;
  }
  return cy;
}

async function renderToCanvas({ objects, bgStyle, region, resolution, watermark = null }) {
  const RESOLUTION_MAP = { "720p": 720, "1080p": 1080, "1440p": 1440, "4k": 2160 };
  const targetH = RESOLUTION_MAP[resolution] || 1080;

  let bounds;
  if (region) {
    bounds = { x: region.x, y: region.y, w: region.w, h: region.h };
  } else {
    const positioned = objects.filter(o => o.x != null && o.y != null);
    const drawings = objects.filter(o => o.type === "drawing" && o.points?.length);
    let allPts = [];
    for (const o of positioned) allPts.push({ x: o.x, y: o.y }, { x: o.x + (o.w || 120), y: o.y + (o.h || 80) });
    for (const d of drawings) {
      const dx = Number(d.x) || 0;
      const dy = Number(d.y) || 0;
      for (const pt of d.points) {
        const normalized = pointOf(pt);
        allPts.push({ x: normalized.x + dx, y: normalized.y + dy });
      }
    }
    if (!allPts.length) {
      bounds = { x: 0, y: 0, w: 1920, h: 1080 };
    } else {
      const pad = 60;
      bounds = {
        x: Math.min(...allPts.map(p => p.x)) - pad,
        y: Math.min(...allPts.map(p => p.y)) - pad,
        w: Math.max(...allPts.map(p => p.x)) - Math.min(...allPts.map(p => p.x)) + pad * 2,
        h: Math.max(...allPts.map(p => p.y)) - Math.min(...allPts.map(p => p.y)) + pad * 2,
      };
    }
  }

  const scale = targetH / bounds.h;
  const outW = Math.round(targetH * (bounds.w / bounds.h));
  const outH = targetH;

  const canvas = document.createElement("canvas");
  canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext("2d");

  drawBgPattern(ctx, bgStyle || "dots", outW, outH);

  ctx.save();
  ctx.translate(-bounds.x * scale, -bounds.y * scale);
  ctx.scale(scale, scale);

  // Drawings
  for (const obj of objects) {
    if (exportAdapterFor(obj) !== "drawing" || !obj.points || obj.points.length < 2) continue;
    const path = buildSmoothPath(obj.points);
    if (!path) continue;
    ctx.save();
    ctx.translate(Number(obj.x) || 0, Number(obj.y) || 0);
    if (obj.rotation) {
      const normalized = obj.points.map(pointOf);
      const minX = Math.min(...normalized.map((point) => point.x));
      const maxX = Math.max(...normalized.map((point) => point.x));
      const minY = Math.min(...normalized.map((point) => point.y));
      const maxY = Math.max(...normalized.map((point) => point.y));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      ctx.translate(cx, cy);
      ctx.rotate((Number(obj.rotation) || 0) * Math.PI / 180);
      ctx.translate(-cx, -cy);
    }
    ctx.strokeStyle = obj.color || "#000";
    ctx.lineWidth = obj.size || 2;
    ctx.lineCap = obj.linecap || "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = obj.opacity ?? 1;
    ctx.stroke(path);
    ctx.restore();
  }

  // Shapes
  for (const obj of objects) {
    if (exportAdapterFor(obj) !== "shape") continue;
    const px = obj.x ?? Math.min(obj.x1 || 0, obj.x2 || 0);
    const py = obj.y ?? Math.min(obj.y1 || 0, obj.y2 || 0);
    const pw = obj.w ?? Math.abs((obj.x2 || 0) - (obj.x1 || 0));
    const ph = obj.h ?? Math.abs((obj.y2 || 0) - (obj.y1 || 0));
    const svgPath = buildShapePath(obj.shapeType, px, py, pw, ph);
    if (!svgPath) continue;
    const path = new Path2D(svgPath);
    ctx.save();
    if (obj.rotation) {
      ctx.translate(px + pw / 2, py + ph / 2);
      ctx.rotate((Number(obj.rotation) || 0) * Math.PI / 180);
      ctx.translate(-(px + pw / 2), -(py + ph / 2));
    }
    if (obj.fillColor && obj.fillColor !== "none") { ctx.fillStyle = obj.fillColor; ctx.fill(path); }
    ctx.strokeStyle = obj.strokeColor || obj.color || "#1e3a5f";
    ctx.lineWidth = obj.strokeWidth || obj.size || 2;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.stroke(path);
    ctx.restore();
  }

  // DOM objects
  for (const obj of objects) {
    const adapter = exportAdapterFor(obj);
    if (["drawing", "shape", "structural-group"].includes(adapter)) continue;
    ctx.save();
    const x = obj.x || 0, y = obj.y || 0, w = obj.w || 200, h = obj.h || 120;
    if (obj.rotation) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate((Number(obj.rotation) || 0) * Math.PI / 180);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }

    if (adapter === "sticky") {
      ctx.fillStyle = obj.color || "#fef9c3";
      ctx.shadowColor = "rgba(0,0,0,0.1)"; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#1e293b";
      ctx.font = `${obj.fontSize || 14}px sans-serif`; ctx.textBaseline = "top";
      wrapText(ctx, obj.text || "", x + 12, y + 14, w - 24, (obj.fontSize || 14) * 1.4);

    } else if (adapter === "textbox") {
      ctx.fillStyle = obj.color || "#111827";
      ctx.font = `${obj.fontSize || 16}px sans-serif`; ctx.textBaseline = "top";
      wrapText(ctx, obj.text || "", x, y + 4, w, (obj.fontSize || 16) * 1.4);

    } else if (adapter === "image") {
      const img = await loadImage(obj.src);
      if (img) { ctx.drawImage(img, x, y, w, h); }
      else {
        ctx.fillStyle = "#e2e8f0"; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#94a3b8"; ctx.font = "14px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("Image", x + w / 2, y + h / 2);
        ctx.textAlign = "left";
      }

    } else if (adapter === "document") {
      ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,0.08)"; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#f1f5f9"; ctx.beginPath(); ctx.roundRect(x, y, w, 36, [8, 8, 0, 0]); ctx.fill();
      ctx.fillStyle = "#1e293b"; ctx.font = "bold 13px sans-serif"; ctx.textBaseline = "middle";
      ctx.fillText(obj.title || "Document", x + 12, y + 18);
      const text = (obj.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      ctx.fillStyle = "#475569"; ctx.font = "12px sans-serif"; ctx.textBaseline = "top";
      wrapText(ctx, text, x + 12, y + 44, w - 24, 17);

    } else if (adapter === "checklist" || adapter === "task") {
      ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,0.08)"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#f1f5f9"; ctx.beginPath(); ctx.roundRect(x, y, w, 34, [8, 8, 0, 0]); ctx.fill();
      ctx.fillStyle = "#1e293b"; ctx.font = "bold 12px sans-serif"; ctx.textBaseline = "middle";
      ctx.fillText(obj.title || (adapter === "task" ? "Task" : "Checklist"), x + 12, y + 17);
      let iy = y + 42;
      for (const item of (obj.items || []).slice(0, 12)) {
        ctx.fillStyle = item.done ? "#22c55e" : "#cbd5e1";
        ctx.beginPath(); ctx.roundRect(x + 12, iy, 14, 14, 3); ctx.fill();
        ctx.fillStyle = item.done ? "#94a3b8" : "#334155";
        ctx.font = `${item.done ? "italic " : ""}12px sans-serif`; ctx.textBaseline = "middle";
        ctx.fillText(item.text || "", x + 32, iy + 7);
        iy += 22;
        if (iy > y + h - 10) break;
      }

    } else if (adapter === "sheet") {
      ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,0.07)"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#f1f5f9"; ctx.beginPath(); ctx.roundRect(x, y, w, 32, [8, 8, 0, 0]); ctx.fill();
      ctx.fillStyle = "#1e293b"; ctx.font = "bold 12px sans-serif"; ctx.textBaseline = "middle";
      ctx.fillText(obj.title || "Sheet", x + 12, y + 16);
      const rows = obj.rows || [], cellH = 24, pad2 = 8;
      const cols = rows[0]?.length || 4, cellW = (w - pad2 * 2) / cols;
      rows.slice(0, Math.floor((h - 40) / cellH)).forEach((row, ri) => {
        row.forEach((cell, ci) => {
          const cx2 = x + pad2 + ci * cellW, cy2 = y + 36 + ri * cellH;
          ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 0.5; ctx.strokeRect(cx2, cy2, cellW, cellH);
          ctx.fillStyle = ri === 0 ? "#1e293b" : "#475569";
          ctx.font = ri === 0 ? "bold 11px sans-serif" : "11px sans-serif"; ctx.textBaseline = "middle";
          ctx.fillText(String(cell || "").slice(0, 18), cx2 + 4, cy2 + cellH / 2);
        });
      });

    } else if (adapter === "code") {
      // Dark code block
      ctx.fillStyle = "#1e293b";
      ctx.shadowColor = "rgba(0,0,0,0.18)"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.shadowBlur = 0;
      // Header bar
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.roundRect(x, y, w, 34, [10, 10, 0, 0]); ctx.fill();
      // Traffic lights
      [["#ef4444", 14], ["#f59e0b", 30], ["#22c55e", 46]].forEach(([c, ox]) => {
        ctx.fillStyle = String(c); ctx.beginPath(); ctx.arc(x + Number(ox), y + 17, 5, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = "#94a3b8"; ctx.font = "bold 11px monospace"; ctx.textBaseline = "middle";
      ctx.fillText(obj.language || "code", x + 62, y + 17);
      // Code lines
      const codeLines = (obj.code || "").split("\n").slice(0, 22);
      codeLines.forEach((line, i) => {
        const ly = y + 42 + i * 17;
        if (ly > y + h - 6) return;
        ctx.fillStyle = "#475569"; ctx.font = "11px monospace"; ctx.textBaseline = "top";
        ctx.fillText(String(i + 1).padStart(2, " "), x + 8, ly);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(line.slice(0, Math.floor((w - 40) / 7.2)), x + 32, ly);
      });

    } else if (adapter === "video") {
      const img = await loadImage(obj.thumbnail || obj.poster || obj.src);
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
      if (img) {
        ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
        ctx.drawImage(img, x, y, w, h); ctx.restore();
      }
    } else if (adapter === "presentation") {
      const slide = (obj.slides || []).find((item) => item.id === obj.activeSlideId) || obj.slides?.[0] || {};
      ctx.fillStyle = slide.background || "#fff";
      ctx.shadowColor = "rgba(0,0,0,0.1)"; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#0f172a"; ctx.font = `bold ${Math.max(18, Math.round(w / 18))}px sans-serif`; ctx.textBaseline = "top";
      wrapText(ctx, slide.title || obj.title || "Presentation", x + w * 0.08, y + h * 0.2, w * 0.84, Math.max(24, w / 15));
      ctx.fillStyle = "#475569"; ctx.font = `${Math.max(11, Math.round(w / 32))}px sans-serif`;
      wrapText(ctx, slide.body || "", x + w * 0.08, y + h * 0.48, w * 0.84, Math.max(16, w / 25));
      // Play button overlay
      ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath();
      ctx.moveTo(x + w / 2 - 8, y + h / 2 - 12); ctx.lineTo(x + w / 2 + 14, y + h / 2); ctx.lineTo(x + w / 2 - 8, y + h / 2 + 12); ctx.closePath(); ctx.fill();

    } else if (adapter === "audio") {
      // Voice note pill with waveform
      ctx.fillStyle = "#ede9fe"; ctx.shadowColor = "rgba(124,58,237,0.15)"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.shadowBlur = 0;
      // Play circle
      ctx.fillStyle = "#7c3aed"; ctx.beginPath(); ctx.arc(x + 26, y + h / 2, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath();
      ctx.moveTo(x + 21, y + h / 2 - 7); ctx.lineTo(x + 34, y + h / 2); ctx.lineTo(x + 21, y + h / 2 + 7); ctx.closePath(); ctx.fill();
      // Fake waveform bars
      ctx.fillStyle = "#a78bfa";
      const barCount = Math.max(6, Math.floor((w - 80) / 6));
      for (let i = 0; i < barCount; i++) {
        const bh = 6 + (Math.sin(i * 1.3) * 0.5 + 0.5) * (h * 0.4);
        ctx.fillRect(x + 52 + i * 6, y + h / 2 - bh / 2, 3, bh);
      }
      // Duration
      if (obj.duration) {
        ctx.fillStyle = "#6d28d9"; ctx.font = "bold 10px sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "right";
        const mm = Math.floor(obj.duration / 60), ss = String(Math.floor(obj.duration % 60)).padStart(2, "0");
        ctx.fillText(`${mm}:${ss}`, x + w - 12, y + h / 2); ctx.textAlign = "left";
      }

    } else if (adapter === "panel" || adapter === "project-plan") {
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "rgba(0,0,0,0.07)"; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
      ctx.fillStyle = "#f1f5f9";
      ctx.beginPath(); ctx.roundRect(x, y, w, 34, [10, 10, 0, 0]); ctx.fill();
      ctx.fillStyle = "#1e293b"; ctx.font = "bold 12px sans-serif"; ctx.textBaseline = "middle";
      const label = obj.title || (obj.widgetType ? obj.widgetType : obj.type) || "";
      ctx.fillText(label, x + 12, y + 17);

      // Body hint so it isn't an empty box
      ctx.fillStyle = "#94a3b8"; ctx.font = "11px sans-serif"; ctx.textBaseline = "top";
      if (obj.type === "widget" && obj.widgetType === "poll") {
        let py = y + 44;
        for (const opt of (obj.options || []).slice(0, 6)) {
          ctx.fillStyle = "#475569"; ctx.fillText(`• ${opt.text || ""}  (${opt.votes || 0})`, x + 14, py); py += 18;
          if (py > y + h - 10) break;
        }
      } else if (obj.type === "widget" && obj.widgetType === "timer") {
        const dur = obj.duration || 0; const mm = Math.floor(dur / 60), ss = String(dur % 60).padStart(2, "0");
        ctx.fillStyle = "#1e293b"; ctx.font = "bold 28px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(`${mm}:${ss}`, x + w / 2, y + h / 2 - 8); ctx.textAlign = "left";
      } else if (adapter === "project-plan") {
        const items = obj.projectPlanItems || obj.roadmapItems || obj.milestones || [];
        const dated = items.slice(0, Math.max(1, Math.floor((h - 45) / 24)));
        const parsed = dated.flatMap((item) => [item.milestoneDate || item.date || item.startDate, item.endDate]).filter(Boolean).map((date) => Date.parse(date)).filter(Number.isFinite);
        const min = parsed.length ? Math.min(...parsed) : Date.now(); const max = parsed.length ? Math.max(...parsed) : min + 86_400_000;
        dated.forEach((item, index) => {
          const rowY = y + 43 + index * 24; const start = Date.parse(item.milestoneDate || item.date || item.startDate) || min; const end = Date.parse(item.endDate || item.milestoneDate || item.date || item.startDate) || start;
          const sx = x + w * .36 + ((start - min) / Math.max(86_400_000, max - min)) * w * .56; const ex = x + w * .36 + ((end - min) / Math.max(86_400_000, max - min)) * w * .56;
          ctx.fillStyle = "#334155"; ctx.font = `${item.type === "phase" ? "bold " : ""}10px sans-serif`; ctx.fillText(String(item.title || "Untitled").slice(0,28),x+12,rowY+7);
          ctx.fillStyle = item.type === "milestone" ? "#7c3aed" : "#6366f1";
          if (item.type === "milestone") { ctx.beginPath(); ctx.arc(sx,rowY+4,5,0,Math.PI*2); ctx.fill(); } else { ctx.beginPath(); ctx.roundRect(sx,rowY,Math.max(8,ex-sx+4),8,4); ctx.fill(); }
        });
      }

    } else {
      ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#64748b"; ctx.font = "bold 13px sans-serif"; ctx.textBaseline = "top";
      ctx.fillText(obj.title || obj.original_name || obj.type || "Source file", x + 12, y + 12);
      ctx.fillStyle = "#94a3b8"; ctx.font = "11px sans-serif";
      ctx.fillText(obj.mime_type || obj.mimeType || "Preview unavailable in this export", x + 12, y + 34);
    }
    ctx.restore();
  }

  ctx.restore();

  const contexts = watermark?.contexts || { export: true };
  if (watermark?.enabled && contexts.export !== false && (watermark.text || watermark.imageUrl)) {
    const size = Number(watermark.size) || 1;
    const opacity = Math.max(0.05, Math.min(1, Number(watermark.opacity ?? 0.35)));
    const margin = Math.max(16, Math.round(24 * size));
    const positions = {
      "top-left": [margin, margin], "top-right": [outW - margin, margin],
      "bottom-left": [margin, outH - margin], "bottom-right": [outW - margin, outH - margin],
      center: [outW / 2, outH / 2],
    };
    const [wx, wy] = positions[watermark.position] || positions["bottom-right"];
    ctx.save(); ctx.globalAlpha = opacity;
    ctx.textAlign = String(watermark.position || "").includes("right") ? "right" : watermark.position === "center" ? "center" : "left";
    ctx.textBaseline = String(watermark.position || "").startsWith("top") ? "top" : watermark.position === "center" ? "middle" : "bottom";
    if (watermark.imageUrl) {
      const image = await loadImage(watermark.imageUrl);
      if (image) {
        const height = Math.round(48 * size), width = Math.round(height * (image.naturalWidth / Math.max(1, image.naturalHeight)));
        const ix = ctx.textAlign === "right" ? wx - width : ctx.textAlign === "center" ? wx - width / 2 : wx;
        const iy = ctx.textBaseline === "top" ? wy : ctx.textBaseline === "middle" ? wy - height / 2 : wy - height;
        ctx.drawImage(image, ix, iy, width, height);
      }
    } else {
      ctx.fillStyle = "#475569"; ctx.font = `700 ${Math.round(18 * size)}px sans-serif`; ctx.fillText(String(watermark.text).slice(0,160), wx, wy);
    }
    ctx.restore();
  }
  return canvas;
}

const MIME_MAP = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };

// Renders the canvas and returns a { blob, fileName, mimeType } — used both for
// local download and for saving straight to Google Drive.
export async function exportCanvasBlob({ objects, bgStyle, region, resolution, format, quality, projectName, watermark = null }) {
  const canvas = await renderToCanvas({ objects, bgStyle, region, resolution, watermark });
  const name = projectName || "nexboard";
  const q = quality ?? 0.95;

  if (format === "pdf") {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({
      orientation: canvas.width > canvas.height ? "landscape" : "portrait",
      unit: "px", format: [canvas.width, canvas.height],
    });
    pdf.addImage(canvas.toDataURL("image/png", 1), "PNG", 0, 0, canvas.width, canvas.height);
    return { blob: pdf.output("blob"), fileName: `${name}.pdf`, mimeType: "application/pdf" };
  }

  const mimeType = MIME_MAP[format] || "image/png";
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, mimeType, q));
  return { blob, fileName: `${name}-${resolution || "1080p"}.${format}`, mimeType };
}

export async function doExport({ objects, bgStyle, region, resolution, format, quality, projectName, watermark = null }) {
  const { blob, fileName } = await exportCanvasBlob({ objects, bgStyle, region, resolution, format, quality, projectName, watermark });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = fileName;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
