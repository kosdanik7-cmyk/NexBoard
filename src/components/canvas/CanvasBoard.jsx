import React, { useRef, useState, useCallback, useEffect, useMemo } from "react";
import { buildShapePath, SHAPE_TOOLS } from "./ShapeRenderer.jsx";
import StickyNote from "./StickyNote";
import TextBox from "./TextBox";
import ChecklistObject from "./ChecklistObject";
import ImageObject from "./ImageObject";
import PresenceCursors from "./PresenceCursors";
import AlignmentGuides from "./AlignmentGuides";
import ContextMenu from "./ContextMenu.jsx";
import ResizeHandles from "./ResizeHandles.jsx";
import { shouldCanvasHandleWheel } from "./inputOwnership.js";
import { aspectPolicyFor, minSizeFor } from "./objectSizeRegistry.js";
import CanvasObjectShell from "./CanvasObjectShell.jsx";
import CanvasPerformanceDiagnostics from "./CanvasPerformanceDiagnostics.jsx";
import TaskObject from "./TaskObject";
import { constrainShapeDraft, createSpatialIndex, eraseStroke, getObjectBounds, normalizeSelectionBox, objectsInSelection, simplifyStrokePoints } from "./canvasGeometry";

// Rich object editors are fetched only when a board actually contains them.
// A fresh/mobile board no longer parses spreadsheet, chart, code, media and PDF
// editors before the first canvas frame can render.
const FloatingDoc = React.lazy(() => import("./FloatingDoc"));
const FloatingSheet = React.lazy(() => import("./FloatingSheet"));
const VideoObject = React.lazy(() => import("./VideoObject"));
const GroupObject = React.lazy(() => import("./GroupObject"));
const WidgetObject = React.lazy(() => import("./WidgetObject"));
const TimelineObject = React.lazy(() => import("./TimelineObject.jsx"));
const GraphObject = React.lazy(() => import("./GraphObject"));
const CodePanelObject = React.lazy(() => import("./CodePanelObject"));
const VoiceNotePlayer = React.lazy(() => import("./VoiceNotePlayer"));
const PdfObject = React.lazy(() => import("./pdf/PdfObject"));
const OfficeObject = React.lazy(() => import("./office/OfficeObject"));
const PresentationObject = React.lazy(() => import("./PresentationObject"));
const CodePreviewObject = React.lazy(() => import("./CodePreviewObject"));

const DIRECTIONAL_SHAPES = ["line", "arrow"];

function ObjectLoadingPlaceholder({ object }) {
  return (
    <div
      aria-hidden="true"
      className="absolute rounded-xl border border-slate-200 bg-white/80 shadow-sm overflow-hidden"
      style={{ left: object.x, top: object.y, width: object.w || 220, height: object.h || 140 }}
    >
      <div className="h-8 bg-slate-100 animate-pulse" />
      <div className="p-3 space-y-2">
        <div className="h-2.5 w-2/3 rounded bg-slate-100 animate-pulse" />
        <div className="h-2.5 w-1/2 rounded bg-slate-100 animate-pulse" />
      </div>
    </div>
  );
}

// ─── Background patterns ────────────────────────────────────────────────────
function BgPattern({ style, zoom, pan, isDark }) {
  const lineColor = isDark ? "#2a3346" : "#e2e8f0";
  const dotColor = isDark ? "#3a4256" : "#cbd5e1";
  const background = isDark ? "hsl(222 26% 8%)" : "#fff";
  if (style === "plain") return <div className="absolute inset-0" style={{ background }} />;

  const base = style === "dots" ? 28 : 32;
  const spacing = Math.max(4, base * zoom);
  const backgroundImage = style === "dots"
    ? `radial-gradient(circle, ${dotColor} ${Math.max(0.8, 1.1 * zoom)}px, transparent ${Math.max(1, 1.2 * zoom)}px)`
    : style === "lines"
      ? `linear-gradient(to bottom, transparent ${spacing - 1}px, ${lineColor} ${spacing - 1}px)`
      : `linear-gradient(to right, transparent ${spacing - 1}px, ${lineColor} ${spacing - 1}px), linear-gradient(to bottom, transparent ${spacing - 1}px, ${lineColor} ${spacing - 1}px)`;

  return <div className="absolute inset-0 pointer-events-none" style={{
    backgroundColor: background,
    backgroundImage,
    backgroundSize: `${spacing}px ${spacing}px`,
    backgroundPosition: `${pan.x % spacing}px ${pan.y % spacing}px`,
  }} />;
}

// ─── Drawing helpers ─────────────────────────────────────────────────────────
function getToolStyle(tool, color, size) {
  // Each tool has a truly distinct visual identity
  if (tool === "highlighter") return {
    stroke: color + "88", strokeWidth: size * 10, opacity: 0.45, linecap: "round",
    strokeLinejoin: "round", filter: "none",
  };
  if (tool === "marker") return {
    stroke: color, strokeWidth: size * 4, opacity: 0.97, linecap: "square",
    strokeLinejoin: "miter",
  };
  if (tool === "pen") return {
    stroke: color, strokeWidth: Math.max(1, size * 1.1), opacity: 1, linecap: "round",
    strokeLinejoin: "round",
  };
  // pencil — thinner, slightly translucent to simulate graphite grain
  return {
    stroke: color, strokeWidth: Math.max(0.8, size * 0.85), opacity: 0.82, linecap: "round",
    strokeLinejoin: "round",
  };
}

function buildPath(points) {
  if (!points || points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i][0]} ${points[i][1]}`;
  }
  return d;
}

function drawingOffset(object) {
  return { x: object.x || 0, y: object.y || 0 };
}

function drawingWorldPoints(object) {
  const offset = drawingOffset(object);
  return (object.points || []).map(([x, y]) => [x + offset.x, y + offset.y]);
}

// Interpolate between two points to fill gaps for fast strokes
function interpolate(p1, p2, step = 4) {
  const pts = [];
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const dist = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(1, Math.floor(dist / step));
  for (let i = 1; i <= steps; i++) {
    pts.push([p1[0] + (dx * i) / steps, p1[1] + (dy * i) / steps]);
  }
  return pts;
}

const objectPropsEqual = (previous, next) => previous.object === next.object
  && previous.selected === next.selected && previous.hovered === next.hovered
  && previous.locked === next.locked && previous.zoom === next.zoom
  && previous.presenterMode === next.presenterMode
  && previous.interactionMode === next.interactionMode;
const MemoStickyNote = React.memo(StickyNote, objectPropsEqual);
const MemoTextBox = React.memo(TextBox, objectPropsEqual);
const MemoFloatingDoc = React.memo(FloatingDoc, objectPropsEqual);
const MemoFloatingSheet = React.memo(FloatingSheet, objectPropsEqual);
const MemoChecklistObject = React.memo(ChecklistObject, objectPropsEqual);
const MemoImageObject = React.memo(ImageObject, objectPropsEqual);
const MemoVideoObject = React.memo(VideoObject, objectPropsEqual);
const MemoWidgetObject = React.memo(WidgetObject, objectPropsEqual);
const MemoTimelineObject = React.memo(TimelineObject, objectPropsEqual);
const MemoCodePanelObject = React.memo(CodePanelObject, objectPropsEqual);
const MemoTaskObject = React.memo(TaskObject, objectPropsEqual);
const MemoVoiceNotePlayer = React.memo(VoiceNotePlayer, objectPropsEqual);

// shapeToSVGPath is now imported as buildShapePath from ShapeRenderer.jsx

// ─── Main CanvasBoard Component ───────────────────────────────────────────────
export default function CanvasBoard({
  objects, selectedIds, onSelectIds, onUpdateObject, onDeleteObject, onAddObject,
  projectId = null, workspaceId = null,
  tool, zoom, onZoomChange, pan, onPanChange,
  drawColor, drawSize, drawFillColor = "none", eraserMode,
  presenceUsers, onCursorMove, currentUserId,
  bgStyle = "dots",
  selectAreaMode, onAreaSelected,
  snapToGrid, onHoveredIdsChange,
  onDragStart, onDragEnd,
  onMoveGroupChildren, onUngroup,
  presenterLaserActive = false,
  presenterMode = false,
  isDark = false,
  aiHighlightIds = [],
  onOpenTaskDetails = null,
  onConvertRequest = null,
  onArrangeRequest = null,
  onLayerRequest = null,
  onLinkRequest = null,
  onOpenGraphBuilder = null,
  onToggleHiddenFromOthers = null,
  onAddComment = null,
  onReplaceDrawings = null,
  multiSelectMode = false,
  performanceMode = "full",
}) {
  const containerRef = useRef(null);
  const livePathSvgRef = useRef(null); // direct DOM reference for live drawing
  const queuedUpdatesRef = useRef(new Map());
  const updateRafRef = useRef(null);
  const guideRafRef = useRef(null);
  const pendingGuideRef = useRef(null);
  const pendingPanRef = useRef(null);
  const panRafRef = useRef(null);
  const dragNodesRef = useRef(new Map());
  const dragSessionRef = useRef(null);
  const dragFrameRef = useRef(null);
  const selectionBoxRef = useRef(null);
  const selectionDraftRef = useRef(null);
  const shapeDraftPathRef = useRef(null);
  const shapeDraftRef = useRef(null);
  const areaDraftNodeRef = useRef(null);
  const areaDraftRef = useRef(null);
  const activeTouchPointsRef = useRef(new Map());
  const pinchRef = useRef(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  const isDrawingRef = useRef(false);
  const livePointsRef = useRef([]);
  const livePathDataRef = useRef("");
  const lastPointRef = useRef(null);
  const boardObjectsRef = useRef(objects);
  boardObjectsRef.current = objects;
  const eraserDraftRef = useRef({ points: [], radius: 1 });
  const eraserRafRef = useRef(null);

  const [isPanning, setIsPanning] = useState(false);
  const isPanningRef = useRef(false);
  const panStartRef = useRef(null);
  const panOriginRef = useRef(null);
  const rightClickStartRef = useRef(null); // for right-click pan vs context menu
  const objectDraggingRef = useRef(false); // true while an object is being dragged
  const additiveSelectionRef = useRef(null);

  const selStartRef = useRef(null);
  const drawingDragRef = useRef(null); // { startCp, ids } for dragging selected drawings
  const shapeDragRef = useRef(null); // { startCp, ids } for dragging selected shapes
  const rotateRef = useRef(null); // { id, cx, cy, startAngle, startRot } for rotating a shape/drawing

  const shapeStartRef = useRef(null);

  const [hoveredIds, setHoveredIds] = useState([]);
  const [editingObjectId, setEditingObjectId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);

  const [alignGuides, setAlignGuides] = useState([]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const updateSize = () => setViewport({ width: element.clientWidth, height: element.clientHeight });
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const spatialIndex = useMemo(() => createSpatialIndex(objects), [objects]);
  const renderObjects = useMemo(() => {
    if (!viewport.width || !viewport.height) return [...objects].sort((a, b) => (Number(a.zIndex) || 0) - (Number(b.zIndex) || 0));
    const margin = performanceMode === "reduced" ? 180 : objects.length > 500 ? 260 : 500;
    const left = (-pan.x - margin) / zoom;
    const top = (-pan.y - margin) / zoom;
    const right = (-pan.x + viewport.width + margin) / zoom;
    const bottom = (-pan.y + viewport.height + margin) / zoom;
    const candidates = spatialIndex.search({ x: left, y: top, w: right - left, h: bottom - top });
    const byId = new Map(candidates.map((object) => [object.id, object]));
    selectedIds.forEach((id) => {
      const selected = objects.find((object) => object.id === id);
      if (selected) byId.set(id, selected);
    });
    return Array.from(byId.values()).filter((object) => {
      if (selectedSet.has(object.id)) return true;
      const bounds = getObjectBounds(object);
      if (!bounds) return true;
      return bounds.x <= right && bounds.x + bounds.w >= left && bounds.y <= bottom && bounds.y + bounds.h >= top;
    }).sort((a, b) => (Number(a.zIndex) || 0) - (Number(b.zIndex) || 0));
  }, [objects, pan.x, pan.y, zoom, viewport, selectedIds, selectedSet, spatialIndex, performanceMode]);

  // Select area for export
  const areaStartRef = useRef(null);
  const [contextMenuCanvasPos, setContextMenuCanvasPos] = useState(null);

  // SHAPE_TOOLS imported from ShapeRenderer.jsx

  const screenToCanvas = useCallback((sx, sy) => ({
    x: (sx - pan.x) / zoom,
    y: (sy - pan.y) / zoom,
  }), [pan, zoom]);

  const getRect = useCallback((e) => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect || { left: 0, top: 0 };
  }, []);

  const capturePointer = useCallback((e) => {
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* capture is best-effort */ }
  }, []);

  const paintSelectionBox = useCallback((start, current, box) => {
    const node = selectionBoxRef.current;
    if (!node) return;
    node.style.display = "block";
    node.style.transform = `translate3d(${Math.min(start.sx, current.sx)}px, ${Math.min(start.sy, current.sy)}px, 0)`;
    node.style.width = `${Math.abs(current.sx - start.sx)}px`;
    node.style.height = `${Math.abs(current.sy - start.sy)}px`;
    node.dataset.selectionMode = box.mode;
  }, []);

  const clearSelectionBox = useCallback(() => {
    selectionDraftRef.current = null;
    if (selectionBoxRef.current) selectionBoxRef.current.style.display = "none";
  }, []);

  const paintAreaDraft = useCallback((draft) => {
    const node = areaDraftNodeRef.current;
    if (!node) return;
    node.style.display = "block";
    node.style.transform = `translate3d(${draft.x * zoom + pan.x}px, ${draft.y * zoom + pan.y}px, 0)`;
    node.style.width = `${draft.w * zoom}px`;
    node.style.height = `${draft.h * zoom}px`;
  }, [pan.x, pan.y, zoom]);

  const clearAreaDraft = useCallback(() => {
    areaDraftRef.current = null;
    if (areaDraftNodeRef.current) areaDraftNodeRef.current.style.display = "none";
  }, []);

  const paintShapeDraft = useCallback((draft) => {
    shapeDraftRef.current = draft;
    const node = shapeDraftPathRef.current;
    if (!node || !draft) return;
    const directional = DIRECTIONAL_SHAPES.includes(tool);
    node.setAttribute("d", buildShapePath(
      tool,
      directional ? draft.x1 : Math.min(draft.x1, draft.x2),
      directional ? draft.y1 : Math.min(draft.y1, draft.y2),
      directional ? draft.x2 - draft.x1 : Math.abs(draft.x2 - draft.x1),
      directional ? draft.y2 - draft.y1 : Math.abs(draft.y2 - draft.y1),
    ));
    node.style.display = "block";
  }, [tool]);

  const clearShapeDraft = useCallback(() => {
    shapeDraftRef.current = null;
    if (shapeDraftPathRef.current) {
      shapeDraftPathRef.current.setAttribute("d", "");
      shapeDraftPathRef.current.style.display = "none";
    }
  }, []);

  // Alignment guides are calculated at most once per animation frame.
  const computeGuides = useCallback((movingId, nx, ny, nw, nh) => {
    pendingGuideRef.current = { movingId, nx, ny, nw, nh };
    if (guideRafRef.current || objects.length > 600) return;
    guideRafRef.current = requestAnimationFrame(() => {
      guideRafRef.current = null;
      const pending = pendingGuideRef.current;
      if (!pending) return;
      const { movingId: id, nx: x, ny: y, nw: w, nh: h } = pending;
      const snap = 6 / zoom;
      const guides = [];
      for (const object of objects) {
        if (object.id === id || object.x == null) continue;
        const ow = object.w || 100, oh = object.h || 60;
        if (Math.abs(x - object.x) < snap) guides.push({ x1: object.x * zoom + pan.x, y1: 0, x2: object.x * zoom + pan.x, y2: viewport.height });
        if (Math.abs((x + w) - (object.x + ow)) < snap) guides.push({ x1: (object.x + ow) * zoom + pan.x, y1: 0, x2: (object.x + ow) * zoom + pan.x, y2: viewport.height });
        if (Math.abs(y - object.y) < snap) guides.push({ x1: 0, y1: object.y * zoom + pan.y, x2: viewport.width, y2: object.y * zoom + pan.y });
        if (Math.abs((y + h) - (object.y + oh)) < snap) guides.push({ x1: 0, y1: (object.y + oh) * zoom + pan.y, x2: viewport.width, y2: (object.y + oh) * zoom + pan.y });
        if (guides.length >= 8) break;
      }
      setAlignGuides(guides);
    });
  }, [objects, zoom, pan.x, pan.y, viewport]);

  // Update hovered IDs
  const updateHovered = useCallback((ids) => {
    setHoveredIds(ids);
    onHoveredIdsChange?.(ids);
  }, [onHoveredIdsChange]);

  const flushQueuedUpdates = useCallback(() => {
    if (updateRafRef.current) cancelAnimationFrame(updateRafRef.current);
    updateRafRef.current = null;
    const updates = Array.from(queuedUpdatesRef.current.entries());
    queuedUpdatesRef.current.clear();
    updates.forEach(([id, patch]) => onUpdateObject(id, patch));
  }, [onUpdateObject]);

  const scheduleObjectUpdate = useCallback((id, patch) => {
    if (!objectDraggingRef.current) {
      onUpdateObject(id, patch);
      return;
    }
    queuedUpdatesRef.current.set(id, { ...(queuedUpdatesRef.current.get(id) || {}), ...patch });
    if (!updateRafRef.current) updateRafRef.current = requestAnimationFrame(flushQueuedUpdates);
  }, [onUpdateObject, flushQueuedUpdates]);

  useEffect(() => () => {
    if (updateRafRef.current) cancelAnimationFrame(updateRafRef.current);
    if (guideRafRef.current) cancelAnimationFrame(guideRafRef.current);
    if (panRafRef.current) cancelAnimationFrame(panRafRef.current);
  }, []);

  useEffect(() => {
    const cancelSelection = (event) => {
      if (event.key !== "Escape") return;
      selStartRef.current = null;
      clearSelectionBox();
    };
    window.addEventListener("keydown", cancelSelection);
    return () => window.removeEventListener("keydown", cancelSelection);
  }, [clearSelectionBox]);

  const finishTransform = useCallback(() => {
    flushQueuedUpdates();
    objectDraggingRef.current = false;
    if (containerRef.current) containerRef.current.dataset.performanceMode = (performanceMode === "reduced" || objects.length > 400) ? "true" : "false";
    pendingGuideRef.current = null;
    setAlignGuides([]);
    onDragEnd?.();
  }, [flushQueuedUpdates, objects.length, onDragEnd, performanceMode]);

  // ── Local-first object dragging ──────────────────────────────────────────
  // While a pointer drag is active the object is moved with a transform on its
  // wrapper node, so it tracks the pointer exactly without touching board state,
  // history, collaboration or the database. One commit happens on release.
  // The outline, rotate grip and resize handles are separate nodes from the
  // object. They are looked up fresh every frame because selecting and dragging
  // can start on the same pointer press — the overlay nodes only exist from the
  // render *after* the press, so a one-time snapshot would miss them entirely
  // and leave the outline stranded at the object's old position.
  const collectOverlays = useCallback((id) => {
    const nodes = containerRef.current?.querySelectorAll(`[data-sel-for="${id}"]`) || [];
    return Array.from(nodes).map((el) => {
      if (el.dataset.baseTransform == null) el.dataset.baseTransform = el.style.transform || "";
      return { el, base: el.dataset.baseTransform };
    });
  }, []);

  const paintDrag = useCallback(() => {
    dragFrameRef.current = null;
    const session = dragSessionRef.current;
    if (!session) return;
    const shift = `translate3d(${session.dx}px, ${session.dy}px, 0)`;
    session.items.forEach((item) => {
      const node = dragNodesRef.current.get(item.id);
      if (node) node.style.transform = shift;
      item.overlays = collectOverlays(item.id);
      item.overlays.forEach(({ el, base }) => { el.style.transform = base ? `${shift} ${base}` : shift; });
    });
  }, [collectOverlays]);

  const beginObjectDrag = useCallback((object) => {
    const moving = selectedSet.has(object.id) && selectedIds.length > 1
      ? objects.filter((candidate) => selectedSet.has(candidate.id) && candidate.x != null && !["shape", "drawing"].includes(candidate.type) && !candidate.locked)
      : [object];
    dragSessionRef.current = {
      id: object.id,
      anchorX: object.x,
      anchorY: object.y,
      dx: 0,
      dy: 0,
      items: moving.map((candidate) => ({
        id: candidate.id,
        x: candidate.x,
        y: candidate.y,
        overlays: collectOverlays(candidate.id),
      })),
    };
    objectDraggingRef.current = true;
    if (containerRef.current) containerRef.current.dataset.performanceMode = "true";
    onDragStart?.();
  }, [onDragStart, collectOverlays, objects, selectedIds.length, selectedSet]);

  const moveObjectDrag = useCallback((object, update) => {
    const session = dragSessionRef.current;
    const isMoveOnly = session && session.id === object.id
      && update.x != null && update.y != null && update.w == null && update.h == null;
    if (!isMoveOnly) {
      scheduleObjectUpdate(object.id, update);
      return;
    }
    session.dx = update.x - session.anchorX;
    session.dy = update.y - session.anchorY;
    if (!dragFrameRef.current) dragFrameRef.current = requestAnimationFrame(paintDrag);
    computeGuides(object.id, update.x, update.y, object.w ?? 100, object.h ?? 60);
  }, [scheduleObjectUpdate, paintDrag, computeGuides]);

  const endObjectDrag = useCallback((object) => {
    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    if (dragFrameRef.current) { cancelAnimationFrame(dragFrameRef.current); dragFrameRef.current = null; }
    if (session && session.id === object.id && (session.dx || session.dy)) {
      session.items.forEach((item) => onUpdateObject(item.id, { x: item.x + session.dx, y: item.y + session.dy }));
      // Committed coordinates take over on the next frame — drop the temporary
      // transforms then, so the object and its outline never flash apart.
      requestAnimationFrame(() => {
        session.items.forEach((item) => {
          const node = dragNodesRef.current.get(item.id);
          if (node) node.style.transform = "";
          collectOverlays(item.id).forEach(({ el, base }) => {
            el.style.transform = base;
            delete el.dataset.baseTransform;
          });
        });
      });
    }
    finishTransform();
  }, [onUpdateObject, finishTransform, collectOverlays]);

  const schedulePanChange = useCallback((nextPan) => {
    pendingPanRef.current = nextPan;
    if (panRafRef.current) return;
    panRafRef.current = requestAnimationFrame(() => {
      panRafRef.current = null;
      onPanChange(pendingPanRef.current);
    });
  }, [onPanChange]);

  const flushPan = useCallback(() => {
    if (!panRafRef.current) return;
    cancelAnimationFrame(panRafRef.current);
    panRafRef.current = null;
    onPanChange(pendingPanRef.current);
  }, [onPanChange]);

  const flushBrushEraser = useCallback(() => {
    if (eraserRafRef.current) cancelAnimationFrame(eraserRafRef.current);
    eraserRafRef.current = null;
    const eraserPoints = eraserDraftRef.current.points.splice(0);
    const radius = eraserDraftRef.current.radius;
    if (!eraserPoints.length || !onReplaceDrawings) return;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    eraserPoints.forEach((point) => {
      left = Math.min(left, point[0] - radius);
      top = Math.min(top, point[1] - radius);
      right = Math.max(right, point[0] + radius);
      bottom = Math.max(bottom, point[1] + radius);
    });

    let changed = false;
    let splitIndex = 0;
    const nextDrawings = boardObjectsRef.current
      .filter((object) => object.type === "drawing")
      .flatMap((object) => {
        const bounds = getObjectBounds(object);
        let objectEraserPoints = eraserPoints;
        let brushBounds = { left, top, right, bottom };
        if (bounds && object.rotation) {
          const cx = bounds.x + bounds.w / 2;
          const cy = bounds.y + bounds.h / 2;
          const angle = (-object.rotation * Math.PI) / 180;
          const cosine = Math.cos(angle);
          const sine = Math.sin(angle);
          objectEraserPoints = eraserPoints.map(([x, y]) => [
            cx + (x - cx) * cosine - (y - cy) * sine,
            cy + (x - cx) * sine + (y - cy) * cosine,
          ]);
          brushBounds = objectEraserPoints.reduce((result, point) => ({
            left: Math.min(result.left, point[0] - radius),
            top: Math.min(result.top, point[1] - radius),
            right: Math.max(result.right, point[0] + radius),
            bottom: Math.max(result.bottom, point[1] + radius),
          }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
        }
        if (bounds) {
          if (bounds.x > brushBounds.right || bounds.y > brushBounds.bottom || bounds.x + bounds.w < brushBounds.left || bounds.y + bounds.h < brushBounds.top) return [object];
        }
        const offset = drawingOffset(object);
        objectEraserPoints = objectEraserPoints.map(([x, y]) => [x - offset.x, y - offset.y]);
        const erased = eraseStroke(object.points, objectEraserPoints, radius);
        if (!erased.changed) return [object];
        changed = true;
        return erased.segments.map((points, index) => ({
          ...object,
          id: index === 0 ? object.id : `${object.id}_split_${Date.now()}_${splitIndex++}`,
          points,
        }));
      });

    if (changed) {
      const nonDrawings = boardObjectsRef.current.filter((object) => object.type !== "drawing");
      boardObjectsRef.current = [...nonDrawings, ...nextDrawings];
      onReplaceDrawings(nextDrawings);
    }
  }, [onReplaceDrawings]);

  const queueBrushErase = useCallback((points, radius) => {
    eraserDraftRef.current.points.push(...points);
    eraserDraftRef.current.radius = radius;
    if (!eraserRafRef.current) eraserRafRef.current = requestAnimationFrame(flushBrushEraser);
  }, [flushBrushEraser]);

  // ── Pointer Events ─────────────────────────────────────────────────────────
  const handlePointerDown = useCallback((e) => {
    if (presenterLaserActive) return;
    // In presenter mode (non-laser), block all canvas interactions
    if (presenterLaserActive === false && e.currentTarget.closest("[data-presenter-mode]")) return;

    const rect = getRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cp = screenToCanvas(sx, sy);

    // Native two-finger pinch zoom. The canvas point under the gesture centre
    // remains stationary, which makes zooming predictable on phones/tablets.
    if (e.pointerType === "touch" && (tool === "select" || tool === "hand")) {
      activeTouchPointsRef.current.set(e.pointerId, { sx, sy });
      capturePointer(e);
      if (activeTouchPointsRef.current.size >= 2) {
        const [a, b] = Array.from(activeTouchPointsRef.current.values()).slice(0, 2);
        const center = { x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 };
        pinchRef.current = {
          distance: Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy)),
          zoom,
          canvasPoint: screenToCanvas(center.x, center.y),
        };
        selStartRef.current = null;
        clearSelectionBox();
        isPanningRef.current = false;
        setIsPanning(false);
        return;
      }
    }

    // Right click → start pan (show context menu only on quick click without drag)
    if (e.button === 2) {
      e.preventDefault();
      const clickedId = e.target.closest?.("[data-canvas-object]")?.dataset?.canvasObject
        || e.target.closest?.("[data-shape-id]")?.dataset?.shapeId
        || e.target.closest?.("[data-drawing-id]")?.dataset?.drawingId;
      if (clickedId && !selectedIds.includes(clickedId)) onSelectIds([clickedId]);
      capturePointer(e);
      rightClickStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
      isPanningRef.current = true;
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY };
      panOriginRef.current = { ...pan };
      return;
    }

    // Select area for export
    if (selectAreaMode) {
      capturePointer(e);
      areaStartRef.current = { sx, sy, cx: cp.x, cy: cp.y };
      clearAreaDraft();
      return;
    }

    // Middle mouse or hand tool → pan
    if (e.button === 1 || tool === "hand") {
      e.preventDefault();
      capturePointer(e);
      isPanningRef.current = true;
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY };
      panOriginRef.current = { ...pan };
      return;
    }

    // Drawing tools
    if (["pencil", "pen", "marker", "highlighter"].includes(tool)) {
      e.preventDefault();
      capturePointer(e);
      isDrawingRef.current = true;
      livePointsRef.current = [[cp.x, cp.y]];
      livePathDataRef.current = `M ${cp.x} ${cp.y}`;
      lastPointRef.current = [cp.x, cp.y];
      // Reset live SVG path
      if (livePathSvgRef.current) {
        livePathSvgRef.current.querySelectorAll("path").forEach((path) => path.setAttribute("d", livePathDataRef.current));
      }
      return;
    }

    // Eraser
    if (tool === "eraser") {
      e.preventDefault();
      if (eraserMode === "immediate") {
        // erase whole strokes by clicking on them
        const cp2 = screenToCanvas(sx, sy);
        const tolerance = 8 / zoom;
        const toErase = objects
          .filter(o => o.type === "drawing" && o.points)
          .filter(o => drawingWorldPoints(o).some((pt, i, worldPoints) => {
            if (i === 0) return false;
            const prev = worldPoints[i - 1];
            const dx = cp2.x - pt[0], dy = cp2.y - pt[1];
            return Math.sqrt(dx * dx + dy * dy) < tolerance;
          }));
        toErase.forEach(o => onDeleteObject(o.id));
      } else {
        capturePointer(e);
        isDrawingRef.current = true;
        objectDraggingRef.current = true;
        if (containerRef.current) containerRef.current.dataset.performanceMode = "true";
        onDragStart?.();
        lastPointRef.current = [cp.x, cp.y];
        queueBrushErase([[cp.x, cp.y]], (drawSize * 4) / zoom);
      }
      return;
    }

    // Shape tools
    if (SHAPE_TOOLS.includes(tool)) {
      e.preventDefault();
      capturePointer(e);
      shapeStartRef.current = { x: cp.x, y: cp.y };
      clearShapeDraft();
      return;
    }

    // Rotation handle pressed (for shape/drawing) — data attr set on the handle div
    const rotHandle = e.target.closest("[data-rotate-id]")?.dataset?.rotateId;
    if (tool === "select" && rotHandle) {
      const o = objects.find(ob => ob.id === rotHandle);
      if (o) {
        const px = o.x ?? Math.min(o.x1 || 0, o.x2 || 0);
        const py = o.y ?? Math.min(o.y1 || 0, o.y2 || 0);
        let ccx, ccy;
        if (o.type === "drawing" && o.points?.length) {
          const xs = o.points.map(p => p[0]), ys = o.points.map(p => p[1]);
          const offset = drawingOffset(o);
          ccx = offset.x + (Math.min(...xs) + Math.max(...xs)) / 2;
          ccy = offset.y + (Math.min(...ys) + Math.max(...ys)) / 2;
        } else {
          ccx = px + Math.abs(o.w || 0) / 2;
          ccy = py + Math.abs(o.h || 0) / 2;
        }
        const startAngle = Math.atan2(cp.y - ccy, cp.x - ccx) * 180 / Math.PI;
        rotateRef.current = { id: rotHandle, cx: ccx, cy: ccy, startAngle, startRot: o.rotation || 0 };
        objectDraggingRef.current = true;
        capturePointer(e);
        if (containerRef.current) containerRef.current.dataset.performanceMode = "true";
        onDragStart?.();
        return;
      }
    }

    // Selection box — only start if clicking directly on the canvas background AND no object is being dragged
    if (tool === "select") {
      const interactiveTarget = e.target.closest?.("[data-canvas-object], [data-shape-id], [data-drawing-id], [data-rotate-id], [data-resize-handle], [data-context-ui]");
      const isBackground = !interactiveTarget;
      // Check if clicking on a selected drawing (SVG path)
      const clickedDrawingId = e.target.closest("g[data-drawing-id]")?.dataset?.drawingId;
      if (clickedDrawingId) {
        // First-press dragging works for drawings exactly as it does for cards.
        if (!selectedIds.includes(clickedDrawingId) && !e.shiftKey) onSelectIds([clickedDrawingId]);
        objectDraggingRef.current = true;
        const ids = selectedIds.includes(clickedDrawingId)
          ? selectedIds.filter(id => objects.find(o => o.id === id && o.type === "drawing" && !o.locked))
          : [clickedDrawingId];
        drawingDragRef.current = {
          startCp: { x: cp.x, y: cp.y }, ids,
          initial: Object.fromEntries(ids.map(id => {
            const drawing = objects.find(o => o.id === id);
            return [id, drawingOffset(drawing || {})];
          })),
          delta: { x: 0, y: 0 },
          nodes: Object.fromEntries(ids.map((id) => {
            const node = containerRef.current?.querySelector(`[data-drawing-id="${id}"]`);
            return [id, { node, base: node?.getAttribute("transform") || "" }];
          })),
        };
        capturePointer(e);
        if (containerRef.current) containerRef.current.dataset.performanceMode = "true";
        onDragStart?.();
        return;
      }
      // Check if clicking on a shape (select or drag) — drag immediately if already selected
      const clickedShapeId = e.target.closest("g[data-shape-id]")?.dataset?.shapeId;
      if (clickedShapeId) {
        if (!selectedIds.includes(clickedShapeId) && !e.shiftKey) onSelectIds([clickedShapeId]);
        objectDraggingRef.current = true;
        const dragIds = selectedIds.includes(clickedShapeId)
          ? selectedIds.filter(id => objects.find(o => o.id === id && o.type === "shape"))
          : [clickedShapeId];
        shapeDragRef.current = {
          startCp: { x: cp.x, y: cp.y }, ids: dragIds,
          initial: Object.fromEntries(dragIds.map(id => { const object = objects.find(o => o.id === id); return [id, { x: object?.x || 0, y: object?.y || 0 }]; })),
          delta: { x: 0, y: 0 },
          nodes: Object.fromEntries(dragIds.map((id) => {
            const node = containerRef.current?.querySelector(`[data-shape-id="${id}"]`);
            return [id, { node, base: node?.getAttribute("transform") || "" }];
          })),
        };
        capturePointer(e);
        if (containerRef.current) containerRef.current.dataset.performanceMode = "true";
        onDragStart?.();
        return;
      }
      if (isBackground && !objectDraggingRef.current) {
        capturePointer(e);
        clearSelectionBox();
        selStartRef.current = {
          sx, sy, cx: cp.x, cy: cp.y,
          additive: e.shiftKey,
          subtractive: e.altKey,
          baseIds: (e.shiftKey || e.altKey) ? selectedIds : [],
        };
      }
    }
  }, [tool, pan, zoom, screenToCanvas, getRect, objects, selectedIds, onDeleteObject, onSelectIds, eraserMode,
    selectAreaMode, presenterLaserActive, onDragStart, capturePointer, clearAreaDraft, clearSelectionBox, clearShapeDraft, drawSize, queueBrushErase]);

  const handlePointerMove = useCallback((e) => {
    if (presenterLaserActive) return;

    const rect = getRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cp = screenToCanvas(sx, sy);

    if (activeTouchPointsRef.current.has(e.pointerId)) activeTouchPointsRef.current.set(e.pointerId, { sx, sy });
    if (pinchRef.current && activeTouchPointsRef.current.size >= 2) {
      const [a, b] = Array.from(activeTouchPointsRef.current.values()).slice(0, 2);
      const center = { x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 };
      const distance = Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy));
      const nextZoom = Math.min(4, Math.max(0.1, pinchRef.current.zoom * (distance / pinchRef.current.distance)));
      onZoomChange(nextZoom);
      schedulePanChange({ x: center.x - pinchRef.current.canvasPoint.x * nextZoom, y: center.y - pinchRef.current.canvasPoint.y * nextZoom });
      return;
    }

    // Cursor broadcast
    onCursorMove?.(cp.x, cp.y);

    // Area selection for export
    if (areaStartRef.current) {
      const start = areaStartRef.current;
      const draft = {
        x: Math.min(start.cx, cp.x), y: Math.min(start.cy, cp.y),
        w: Math.abs(cp.x - start.cx), h: Math.abs(cp.y - start.cy),
      };
      areaDraftRef.current = draft;
      paintAreaDraft(draft);
      return;
    }

    // Panning
    if (isPanningRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      schedulePanChange({ x: panOriginRef.current.x + dx, y: panOriginRef.current.y + dy });
      return;
    }

    // Drawing
    if (isDrawingRef.current && ["pencil", "pen", "marker", "highlighter"].includes(tool)) {
      const last = lastPointRef.current;
      const interp = interpolate(last, [cp.x, cp.y], 3 / zoom);
      livePointsRef.current.push(...interp);
      lastPointRef.current = [cp.x, cp.y];

      // Update SVG directly (bypass React render for smoothness)
      if (livePathSvgRef.current) {
        const paths = livePathSvgRef.current.querySelectorAll("path");
        livePathDataRef.current += interp.map(([x, y]) => ` L ${x} ${y}`).join("");
        const d = livePathDataRef.current;
        if (paths[0]) paths[0].setAttribute("d", d);
        if (paths[1]) paths[1].setAttribute("d", d); // pencil grain
      }
      return;
    }

    // Brush eraser
    if (isDrawingRef.current && tool === "eraser" && eraserMode === "brush") {
      const last = lastPointRef.current || [cp.x, cp.y];
      const eraserR = (drawSize * 4) / zoom;
      const interp = interpolate(last, [cp.x, cp.y], 2 / zoom);
      const allPts = [...interp, [cp.x, cp.y]];
      lastPointRef.current = [cp.x, cp.y];
      queueBrushErase(allPts, eraserR);
      return;
    }

    // Rotating a shape/drawing
    if (rotateRef.current) {
      const { id, cx, cy, startAngle, startRot } = rotateRef.current;
      const curAngle = Math.atan2(cp.y - cy, cp.x - cx) * 180 / Math.PI;
      let next = startRot + (curAngle - startAngle);
      // Snap to 15° increments when shift held
      if (e.shiftKey) next = Math.round(next / 15) * 15;
      scheduleObjectUpdate(id, { rotation: Math.round(next) });
      return;
    }

    // Dragging selected drawings
    if (drawingDragRef.current) {
      const dx = cp.x - drawingDragRef.current.startCp.x;
      const dy = cp.y - drawingDragRef.current.startCp.y;
      drawingDragRef.current.delta = { x: dx, y: dy };
      drawingDragRef.current.ids.forEach(id => {
        const entry = drawingDragRef.current.nodes[id];
        const liveNode = containerRef.current?.querySelector(`[data-drawing-id="${id}"]`) || entry?.node;
        if (entry && liveNode !== entry.node) {
          entry.node = liveNode;
          entry.base = liveNode?.getAttribute("transform") || "";
        }
        if (liveNode) liveNode.setAttribute("transform", `translate(${dx} ${dy})${entry?.base ? ` ${entry.base}` : ""}`);
        collectOverlays(id).forEach(({ el, base }) => { el.style.transform = `translate3d(${dx}px, ${dy}px, 0)${base ? ` ${base}` : ""}`; });
      });
      return;
    }

    // Dragging selected shapes
    if (shapeDragRef.current) {
      const dx = cp.x - shapeDragRef.current.startCp.x;
      const dy = cp.y - shapeDragRef.current.startCp.y;
      shapeDragRef.current.delta = { x: dx, y: dy };
      shapeDragRef.current.ids.forEach(id => {
        const entry = shapeDragRef.current.nodes[id];
        const liveNode = containerRef.current?.querySelector(`[data-shape-id="${id}"]`) || entry?.node;
        if (entry && liveNode !== entry.node) {
          entry.node = liveNode;
          entry.base = liveNode?.getAttribute("transform") || "";
        }
        if (liveNode) liveNode.setAttribute("transform", `translate(${dx} ${dy})${entry?.base ? ` ${entry.base}` : ""}`);
        collectOverlays(id).forEach(({ el, base }) => { el.style.transform = `translate3d(${dx}px, ${dy}px, 0)${base ? ` ${base}` : ""}`; });
      });
      return;
    }

    // Shape draft
    if (shapeStartRef.current && SHAPE_TOOLS.includes(tool)) {
      const draft = constrainShapeDraft(shapeStartRef.current, cp, {
        directional: DIRECTIONAL_SHAPES.includes(tool),
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });
      paintShapeDraft(draft);
      return;
    }

    // Selection box — require minimum 5px drag before showing the box
    if (selStartRef.current && !objectDraggingRef.current) {
      const rawW = Math.abs(cp.x - selStartRef.current.cx);
      const rawH = Math.abs(cp.y - selStartRef.current.cy);
      if (rawW < 5 / zoom && rawH < 5 / zoom) return; // ignore tiny moves
      const box = normalizeSelectionBox(
        { x: selStartRef.current.cx, y: selStartRef.current.cy },
        { x: cp.x, y: cp.y },
      );
      selectionDraftRef.current = box;
      paintSelectionBox(selStartRef.current, { sx, sy }, box);
    }
  }, [tool, eraserMode, drawSize, zoom, screenToCanvas, getRect, objects, schedulePanChange,
    onUpdateObject, scheduleObjectUpdate, onDeleteObject, onCursorMove, presenterLaserActive, onZoomChange,
    paintAreaDraft, paintSelectionBox, paintShapeDraft, queueBrushErase, collectOverlays]);

  const restoreSvgDragDom = useCallback((session, dataAttribute) => {
    // React may replace an SVG node while the committed coordinates are being
    // rendered, so resolve the live node again before clearing the drag-only
    // transform. This keeps both the object and its selection UI on one source
    // of truth even when a release happens at the edge of the board.
    requestAnimationFrame(() => session.ids.forEach((id) => {
      const entry = session.nodes[id];
      const liveNode = containerRef.current?.querySelector(`[${dataAttribute}="${id}"]`) || entry?.node;
      if (liveNode) entry?.base ? liveNode.setAttribute("transform", entry.base) : liveNode.removeAttribute("transform");
      collectOverlays(id).forEach(({ el, base }) => {
        el.style.transform = base;
        delete el.dataset.baseTransform;
      });
    }));
  }, [collectOverlays]);

  const commitDrawingDrag = useCallback(() => {
    const session = drawingDragRef.current;
    if (!session) return false;
    drawingDragRef.current = null;
    const { x: dx, y: dy } = session.delta || { x: 0, y: 0 };
    if (dx || dy) session.ids.forEach((id) => {
      const initial = session.initial[id];
      if (initial) onUpdateObject(id, { x: initial.x + dx, y: initial.y + dy });
    });
    restoreSvgDragDom(session, "data-drawing-id");
    finishTransform();
    return true;
  }, [finishTransform, onUpdateObject, restoreSvgDragDom]);

  const commitShapeDrag = useCallback(() => {
    const session = shapeDragRef.current;
    if (!session) return false;
    shapeDragRef.current = null;
    const { x: dx, y: dy } = session.delta || { x: 0, y: 0 };
    if (dx || dy) session.ids.forEach((id) => {
      const initial = session.initial[id];
      if (initial) onUpdateObject(id, { x: initial.x + dx, y: initial.y + dy });
    });
    restoreSvgDragDom(session, "data-shape-id");
    finishTransform();
    return true;
  }, [finishTransform, onUpdateObject, restoreSvgDragDom]);

  useEffect(() => {
    const finishEscapedSvgDrag = () => {
      // Pointer capture is best-effort in browsers and can be lost to an
      // overlay, iframe, or window edge. The React handler clears the ref first
      // for normal releases; this fallback only commits an unfinished session.
      if (commitDrawingDrag()) return;
      commitShapeDrag();
    };
    window.addEventListener("pointerup", finishEscapedSvgDrag);
    window.addEventListener("pointercancel", finishEscapedSvgDrag);
    return () => {
      window.removeEventListener("pointerup", finishEscapedSvgDrag);
      window.removeEventListener("pointercancel", finishEscapedSvgDrag);
    };
  }, [commitDrawingDrag, commitShapeDrag]);

  const handlePointerUp = useCallback((e) => {
    if (presenterLaserActive) return;

    const wasPinching = !!pinchRef.current;
    activeTouchPointsRef.current.delete(e.pointerId);
    if (wasPinching) {
      if (activeTouchPointsRef.current.size < 2) {
        flushPan();
        pinchRef.current = null;
      }
      return;
    }

    const rect = getRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cp = screenToCanvas(sx, sy);

    // Area export selection
    const finishedArea = areaDraftRef.current;
    if (areaStartRef.current && finishedArea && finishedArea.w > 10 && finishedArea.h > 10) {
      onAreaSelected?.(finishedArea);
      areaStartRef.current = null;
      clearAreaDraft();
      return;
    }
    areaStartRef.current = null;
    clearAreaDraft();

    // End panning
    if (isPanningRef.current) {
      flushPan();
      isPanningRef.current = false;
      setIsPanning(false);
      // If right-click was quick (< 200ms) and didn't move much → show context menu
      if (e.button === 2 && rightClickStartRef.current) {
        const dt = Date.now() - rightClickStartRef.current.time;
        const dx = Math.abs(e.clientX - rightClickStartRef.current.x);
        const dy = Math.abs(e.clientY - rightClickStartRef.current.y);
        if (dt < 250 && dx < 5 && dy < 5) {
          const cp2 = screenToCanvas(sx, sy);
          setContextMenuCanvasPos({ x: cp2.x, y: cp2.y });
          setContextMenu({ x: sx, y: sy });
        }
      }
      rightClickStartRef.current = null;
      return;
    }

    // Commit drawing stroke
    if (isDrawingRef.current && ["pencil", "pen", "marker", "highlighter"].includes(tool)) {
      isDrawingRef.current = false;
      const pts = simplifyStrokePoints(livePointsRef.current, 0.75 / zoom);
      if (pts.length >= 2) {
        const style = getToolStyle(tool, drawColor, drawSize);
        const drawingObj = {
          id: Date.now().toString() + Math.random(),
          type: "drawing",
          tool,
          points: pts,
          color: style.stroke,
          size: style.strokeWidth,
          opacity: style.opacity,
          linecap: style.linecap,
        };
        onAddObject(drawingObj);
      }
      livePointsRef.current = [];
      livePathDataRef.current = "";
      lastPointRef.current = null;
      // Clear live paths
      if (livePathSvgRef.current) {
        livePathSvgRef.current.querySelectorAll("path").forEach(p => p.setAttribute("d", ""));
      }
      return;
    }

    // End brush eraser
    if (isDrawingRef.current && tool === "eraser") {
      isDrawingRef.current = false;
      lastPointRef.current = null;
      flushBrushEraser();
      finishTransform();
      return;
    }

    // Commit shape — store as x,y,w,h for easy resizing
    if (shapeStartRef.current && SHAPE_TOOLS.includes(tool)) {
      const start = shapeStartRef.current;
      const draft = shapeDraftRef.current || constrainShapeDraft(start, cp, {
        directional: DIRECTIONAL_SHAPES.includes(tool),
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });
      const dx = draft.x2 - draft.x1, dy = draft.y2 - draft.y1;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        // Lines/arrows are directional: start at drag point, end at release point
        const directional = DIRECTIONAL_SHAPES.includes(tool);
        onAddObject({
          id: Date.now().toString() + Math.random(),
          type: "shape",
          shapeType: tool,
          x: directional ? draft.x1 : Math.min(draft.x1, draft.x2),
          y: directional ? draft.y1 : Math.min(draft.y1, draft.y2),
          w: directional ? dx : Math.abs(dx),
          h: directional ? dy : Math.abs(dy),
          strokeColor: drawColor,
          fillColor: drawFillColor || "none",
          strokeWidth: drawSize,
        });
      }
      shapeStartRef.current = null;
      clearShapeDraft();
      return;
    }

    // End rotation
    if (rotateRef.current) {
      rotateRef.current = null;
      finishTransform();
      return;
    }

    // End drawing drag
    if (commitDrawingDrag()) return;

    // End shape drag
    if (commitShapeDrag()) return;

    // Commit rubber-band selection once on release. This avoids re-rendering the
    // whole board and writing parent selection state for every pointer sample.
    if (selStartRef.current) {
      const start = selStartRef.current;
      const box = selectionDraftRef.current;
      if (box) {
        const hits = objectsInSelection(spatialIndex.search(box), box);
        if (start.subtractive) onSelectIds(start.baseIds.filter((id) => !hits.includes(id)));
        else onSelectIds(start.additive ? Array.from(new Set([...start.baseIds, ...hits])) : hits);
      } else if (!start.additive) {
        onSelectIds([]);
      }
    }
    selStartRef.current = null;
    clearSelectionBox();
  }, [tool, drawColor, drawSize, objects, spatialIndex, screenToCanvas, getRect, onAddObject, onAreaSelected,
    onSelectIds, presenterLaserActive, finishTransform, flushPan, clearAreaDraft, clearSelectionBox,
    clearShapeDraft, flushBrushEraser, zoom, commitDrawingDrag, commitShapeDrag]);

  const handlePointerCancel = useCallback((e) => {
    activeTouchPointsRef.current.delete(e.pointerId);
    pinchRef.current = null;
    if (isPanningRef.current) {
      flushPan();
      isPanningRef.current = false;
      setIsPanning(false);
    }
    isDrawingRef.current = false;
    livePointsRef.current = [];
    livePathDataRef.current = "";
    lastPointRef.current = null;
    shapeStartRef.current = null;
    areaStartRef.current = null;
    selStartRef.current = null;
    rotateRef.current = null;
    [drawingDragRef.current, shapeDragRef.current].filter(Boolean).forEach((session) => session.ids.forEach((id) => {
      const entry = session.nodes?.[id];
      if (entry?.node) entry.base ? entry.node.setAttribute("transform", entry.base) : entry.node.removeAttribute("transform");
      collectOverlays(id).forEach(({ el, base }) => { el.style.transform = base; delete el.dataset.baseTransform; });
    }));
    drawingDragRef.current = null;
    shapeDragRef.current = null;
    if (objectDraggingRef.current) finishTransform();
    clearAreaDraft();
    clearSelectionBox();
    clearShapeDraft();
    livePathSvgRef.current?.querySelectorAll("path").forEach((path) => path.setAttribute("d", ""));
    eraserDraftRef.current.points = [];
    if (eraserRafRef.current) cancelAnimationFrame(eraserRafRef.current);
    eraserRafRef.current = null;
  }, [clearAreaDraft, clearSelectionBox, clearShapeDraft, finishTransform, flushPan, collectOverlays]);

  // ── Wheel zoom ─────────────────────────────────────────────────────────────
  const handleWheel = useCallback((e) => {
    if (!shouldCanvasHandleWheel(e, containerRef.current)) return;
    e.preventDefault();
    // Always zoom on vertical scroll; pan on horizontal scroll only
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) || e.ctrlKey || e.metaKey) {
      const factor = e.deltaY < 0 ? 1.08 : 0.93;
      const rect = containerRef.current?.getBoundingClientRect();
      const mx = e.clientX - (rect?.left || 0);
      const my = e.clientY - (rect?.top || 0);
      onZoomChange(z => {
        const newZ = Math.min(4, Math.max(0.1, z * factor));
        onPanChange(p => ({
          x: mx - (mx - p.x) * (newZ / z),
          y: my - (my - p.y) * (newZ / z),
        }));
        return newZ;
      });
    } else {
      onPanChange(p => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
    }
  }, [onZoomChange, onPanChange]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  // ── Context menu actions ──────────────────────────────────────────────────
  const handleContextAction = useCallback(async (action, payload) => {
    setContextMenu(null);
    if (action === "selectAll") onSelectIds(objects.map(o => o.id));
    if (action === "clearDrawings") {
      objects.filter(o => o.type === "drawing").forEach(o => onDeleteObject(o.id));
    }
    if (action === "addComment" && payload) {
      onAddComment?.({ body: payload.text, canvasPos: payload.canvasPos, objectId: selectedIds.length === 1 ? selectedIds[0] : null });
    }
    if (action === "convertTo") onConvertRequest?.();
    if (action === "toggleHiddenFromOthers") onToggleHiddenFromOthers?.();
    if (action === "linkObjects") onLinkRequest?.();
    if (action === "arrangeRows") onArrangeRequest?.("rows");
    if (action === "arrangeColumns") onArrangeRequest?.("columns");
    if (action === "arrangeGrid") onArrangeRequest?.("grid");
    if (action === "arrangeSpacing") onArrangeRequest?.("spacing");
    if (["layerFront", "layerForward", "layerBackward", "layerBack"].includes(action)) onLayerRequest?.(action);
    if (action === "aiOrganize") {
      const targets = selectedIds.length > 0
        ? objects.filter(o => selectedIds.includes(o.id) && o.x != null)
        : objects.filter(o => o.x != null && o.type !== "drawing" && o.type !== "shape" && o.type !== "pincomment");
      if (targets.length < 2) return;
      const ids = targets.map((object) => object.id);
      if (!selectedIds.length) onSelectIds(ids);
      onArrangeRequest?.("ai", ids);
    }
  }, [objects, selectedIds, onSelectIds, onDeleteObject, onConvertRequest, onArrangeRequest, onLayerRequest, onLinkRequest, onToggleHiddenFromOthers, onAddComment]);

  // ── Cursor style ───────────────────────────────────────────────────────────
  const getCursor = () => {
    if (presenterLaserActive) return "none";
    if (isPanning) return "grabbing";
    if (tool === "hand") return "grab";
    if (tool === "eraser") return "cell";
    if (["pencil", "pen", "marker", "highlighter"].includes(tool)) return "crosshair";
    if (SHAPE_TOOLS.includes(tool)) return "crosshair";
    if (selectAreaMode) return "crosshair";
    return "default";
  };

  const toolStyle = getToolStyle(tool, drawColor, drawSize);

  return (
    <div
      ref={containerRef}
      data-canvas-bg="true"
      data-performance-mode={(performanceMode === "reduced" || objects.length > 400 || isPanning || objectDraggingRef.current) ? "true" : "false"}
      className="relative w-full h-full overflow-hidden select-none"
      style={{
        cursor: getCursor(),
        background: bgStyle === "plain"
          ? (isDark ? "hsl(222 26% 8%)" : "#fff")
          : (isDark ? "hsl(222 26% 7%)" : "#f8fafc"),
        touchAction: "none",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onContextMenu={e => e.preventDefault()}
    >
      {/* Background pattern */}
      <BgPattern style={bgStyle} zoom={zoom} pan={pan} isDark={isDark} />

      {/* Canvas transform layer */}
      <div
        style={{
          position: "absolute",
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
          width: 0, height: 0,
          willChange: "transform",
        }}
      >
        {/* ── Committed drawings (one SVG stacking context per object) ── */}
          {renderObjects.filter(o => o.type === "drawing" && o.points?.length >= 2).map(o => {
            const isHoveredDrawing = hoveredIds.includes(o.id);
            const isSelectedDrawing = selectedIds.includes(o.id);
            const dRot = o.rotation || 0;
            const offset = drawingOffset(o);
            let dTransform = (offset.x || offset.y) ? `translate(${offset.x} ${offset.y})` : "";
            if (dRot) {
              const xs = o.points.map(p => p[0]), ys = o.points.map(p => p[1]);
              const dcx = (Math.min(...xs) + Math.max(...xs)) / 2;
              const dcy = (Math.min(...ys) + Math.max(...ys)) / 2;
              dTransform += `${dTransform ? " " : ""}rotate(${dRot} ${dcx} ${dcy})`;
            }
            return (
              <svg
                key={o.id}
                width={1}
                height={1}
                style={{
                  position: "absolute", left: 0, top: 0, overflow: "visible",
                  zIndex: Number(o.zIndex) || 0,
                  pointerEvents: tool === "select" || tool === "eraser" ? "auto" : "none",
                }}
              >
              <g
                data-drawing-id={o.id}
                transform={dTransform || undefined}
                onMouseEnter={() => tool === "select" && updateHovered([o.id])}
                onMouseLeave={() => tool === "select" && updateHovered([])}
                onClick={(e) => {
                  if (tool !== "select") return;
                  e.stopPropagation();
                  if (e.shiftKey || multiSelectMode) {
                    onSelectIds(selectedIds.includes(o.id) ? selectedIds.filter(id => id !== o.id) : [...selectedIds, o.id]);
                  } else {
                    onSelectIds([o.id]);
                  }
                }}
                style={{ cursor: tool === "select" ? "pointer" : "default" }}
              >
                {/* Invisible hit area */}
                <path d={buildPath(o.points)} fill="none" stroke="transparent" strokeWidth={Math.max(12, (o.size || 2) + 8)} strokeLinecap="round" />
                {/* Main stroke — selection outline handled by separate box below */}
                <path d={buildPath(o.points)} fill="none" stroke={o.color} strokeWidth={o.size} strokeLinecap={o.linecap || "round"} strokeLinejoin="round" opacity={o.opacity ?? 1} />
              </g>
              </svg>
            );
          })}

        {/* ── Shapes (one SVG stacking context per object) ── */}
          {renderObjects.filter(o => o.type === "shape").map(o => {
            // Support both old (x1,y1,x2,y2) and new (x,y,w,h) storage
            const px = o.x ?? Math.min(o.x1, o.x2);
            const py = o.y ?? Math.min(o.y1, o.y2);
            const pw = o.w ?? Math.abs((o.x2 || 0) - (o.x1 || 0));
            const ph = o.h ?? Math.abs((o.y2 || 0) - (o.y1 || 0));
            const d = buildShapePath(o.shapeType, px, py, pw, ph);
            const strokeColor = o.strokeColor || o.color || "#1e3a5f";
            const fillColor = o.fillColor || (o.fill === "solid" ? o.color : "none");
            // White fill must always show stroke
            const effectiveStroke = strokeColor;
            // Rotation about the shape's center
            const cx = px + pw / 2, cy = py + ph / 2;
            const rot = o.rotation || 0;
            return (
              <svg
                key={o.id}
                width={1}
                height={1}
                style={{
                  position: "absolute", left: 0, top: 0, overflow: "visible",
                  zIndex: Number(o.zIndex) || 0,
                  pointerEvents: tool === "select" ? "auto" : "none",
                }}
              >
              <g
                data-shape-id={o.id}
                transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}
                onMouseEnter={() => tool === "select" && updateHovered([o.id])}
                onMouseLeave={() => tool === "select" && updateHovered([])}
                onClick={(e) => {
                  if (tool !== "select") return;
                  e.stopPropagation();
                  if (e.shiftKey || multiSelectMode) {
                    onSelectIds(selectedIds.includes(o.id) ? selectedIds.filter(id => id !== o.id) : [...selectedIds, o.id]);
                  } else {
                    onSelectIds([o.id]);
                  }
                }}
                style={{ cursor: tool === "select" ? "move" : "default" }}
              >
                {/* Invisible thick hit area so the whole shape is grabbable */}
                <path d={d} fill={fillColor === "none" ? "none" : "transparent"} stroke="transparent" strokeWidth={Math.max(16, (o.strokeWidth || 2) + 14)} />
                <path
                  d={d}
                  fill={fillColor === "none" ? "none" : fillColor}
                  stroke={effectiveStroke}
                  strokeWidth={o.strokeWidth || o.size || 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={1}
                />
              </g>
              </svg>
            );
          })}

          {/* Imperative draft path: pointer movement never re-renders the board. */}
          <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: 1_000_001, pointerEvents: "none" }} width={1} height={1}>
          <path
            ref={shapeDraftPathRef}
            d=""
            fill={DIRECTIONAL_SHAPES.includes(tool) ? "none" : (drawFillColor || "none")}
            stroke={drawColor}
            strokeWidth={Math.max(1.5, drawSize)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="6 3"
            opacity={0.65}
            style={{ display: "none", pointerEvents: "none" }}
          />
          </svg>

        {/* ── Canvas objects (DOM) ──
            When a creation/drawing/shape tool is active, this layer ignores pointer
            events so clicks pass through to the canvas background instead of
            selecting whatever object happens to be underneath the cursor. */}
        <div data-objects-layer="true" style={{ position: "absolute", left: 0, top: 0, pointerEvents: (tool === "select" || tool === "hand") ? "auto" : "none" }}>
        {renderObjects.filter(o => o.type !== "drawing" && o.type !== "shape" && o.type !== "pincomment").map(o => {
          const isSelected = presenterMode ? false : selectedSet.has(o.id);
          const isHovered = presenterMode ? false : hoveredIds.includes(o.id);
          const locked = o.locked;
          const commonProps = {
            object: o, selected: isSelected, hovered: isHovered,
            onSelect: presenterMode ? () => {} : () => {
              if (additiveSelectionRef.current === o.id || selectedSet.has(o.id)) return;
              onSelectIds(multiSelectMode ? [...selectedIds, o.id] : [o.id]);
            },
            onUpdate: presenterMode ? () => {} : (u) => moveObjectDrag(o, u),
            onDelete: presenterMode ? () => {} : () => { onDeleteObject(o.id); onSelectIds([]); },
            zoom, locked: locked || presenterMode,
            onDragStart: presenterMode ? () => {} : () => beginObjectDrag(o),
            onDragEnd: presenterMode ? () => {} : () => endObjectDrag(o),
          };
          const element = (() => {
            if (o.type === "sticky") return <MemoStickyNote {...commonProps} />;
            if (o.type === "textbox") return <MemoTextBox {...commonProps} />;
            if (o.type === "doc") return <MemoFloatingDoc {...commonProps} />;
            if (o.type === "sheet") return <MemoFloatingSheet {...commonProps} />;
            if (o.type === "checklist") return <MemoChecklistObject {...commonProps} />;
            if (o.type === "image") return <MemoImageObject {...commonProps} />;
            if (o.type === "video") return <MemoVideoObject {...commonProps} />;
            if (o.type === "widget") return <MemoWidgetObject {...commonProps} />;
            if (o.type === "timeline") return <MemoTimelineObject {...commonProps} projectId={projectId} workspaceId={workspaceId} />;
            if (o.type === "graph") return <GraphObject {...commonProps} allObjects={objects} onOpenGraphBuilder={onOpenGraphBuilder} />;
            if (o.type === "code") return <MemoCodePanelObject {...commonProps} />;
            if (o.type === "task") return <MemoTaskObject {...commonProps} onOpenDetails={onOpenTaskDetails} />;
            if (o.type === "voicenote") return <MemoVoiceNotePlayer {...commonProps} presenterMode={presenterMode} />;
            if (o.type === "pdf") return <PdfObject {...commonProps} allObjects={objects} onAddObject={onAddObject} />;
            if (o.type === "office") return <OfficeObject {...commonProps} />;
            if (o.type === "presentation") return <PresentationObject {...commonProps} />;
            if (o.type === "codepreview") return <CodePreviewObject {...commonProps} />;
            if (o.type === "group") return <GroupObject {...commonProps} allObjects={objects} onMoveChildren={onMoveGroupChildren} onUngroup={onUngroup} />;
            return null;
          })();
          if (!element) return null;
          const interactionMode = editingObjectId === o.id ? "edit" : "object";
          return (
            <CanvasObjectShell
              key={o.id}
              object={o}
              selected={isSelected}
              hovered={isHovered}
              locked={locked || presenterMode}
              zoom={zoom}
              mode={interactionMode}
              editable={!['image', 'group'].includes(o.type)}
              onModeChange={(nextMode) => setEditingObjectId(nextMode === "edit" ? o.id : null)}
              onSelect={commonProps.onSelect}
              onUpdate={commonProps.onUpdate}
              onDragStart={commonProps.onDragStart}
              onDragEnd={commonProps.onDragEnd}
              registry={dragNodesRef.current}
              onPointerDownCapture={presenterMode ? undefined : (event) => {
                if (tool !== "select" || (!event.shiftKey && !multiSelectMode)) return;
                additiveSelectionRef.current = o.id;
                onSelectIds(selectedSet.has(o.id)
                  ? selectedIds.filter((id) => id !== o.id)
                  : [...selectedIds, o.id]);
                setTimeout(() => {
                  if (additiveSelectionRef.current === o.id) additiveSelectionRef.current = null;
                }, 0);
              }}
            >
              <React.Suspense fallback={<ObjectLoadingPlaceholder object={o} />}>
                {React.cloneElement(element, {
                  interactionMode,
                  interactionManaged: true,
                  onInteractionModeChange: (nextMode) => setEditingObjectId(nextMode === "edit" ? o.id : null),
                })}
              </React.Suspense>
            </CanvasObjectShell>
          );
        })}
        </div>

        {/* ── Single clean selection outline ── */}
        {!presenterMode && selectedIds.map(id => {
          const o = objects.find(ob => ob.id === id);
          if (!o) return null;

          // Drawing bounding box — single clean outline + rotation handle
          if (o.type === "drawing" && o.points?.length >= 2) {
            const xs = o.points.map(p => p[0]);
            const ys = o.points.map(p => p[1]);
            const offset = drawingOffset(o);
            const localMinX = Math.min(...xs), localMinY = Math.min(...ys);
            const minX = localMinX + offset.x, minY = localMinY + offset.y;
            const rawWidth = Math.max(1, Math.max(...xs) - localMinX), rawHeight = Math.max(1, Math.max(...ys) - localMinY);
            const bx = minX - 4, by = minY - 4;
            const bw = rawWidth + 8, bh = rawHeight + 8;
            const single = selectedIds.length === 1;
            return (
              <React.Fragment key={"sel_" + id}>
                <div data-sel-for={o.id} style={{
                  position: "absolute", left: bx, top: by, width: bw, height: bh,
                  border: "2px solid #7c3aed", borderRadius: 4, pointerEvents: "none", zIndex: 50,
                }} />
                {single && (
                  <div data-rotate-id={o.id} data-sel-for={o.id}
                    style={{
                      position: "absolute", left: bx + bw / 2 - 7, top: by - 28,
                      width: 14, height: 14, borderRadius: "50%", background: "#fff",
                      border: "2px solid #7c3aed", cursor: "grab", zIndex: 61,
                    }} />
                )}
                {single && !o.locked && (
                  <div data-sel-for={o.id} style={{ position: "absolute", left: minX, top: minY, width: rawWidth, height: rawHeight, pointerEvents: "none", zIndex: 1_000_000 }}>
                    <ResizeHandles
                      object={{ ...o, x: minX, y: minY, w: rawWidth, h: rawHeight }}
                      zoom={zoom}
                      minW={6}
                      minH={6}
                      onDragStart={() => { objectDraggingRef.current = true; onDragStart?.(); }}
                      onUpdate={(next) => {
                        const scaleX = next.w / rawWidth;
                        const scaleY = next.h / rawHeight;
                        scheduleObjectUpdate(o.id, {
                          x: next.x,
                          y: next.y,
                          points: o.points.map(([px, py]) => [(px - localMinX) * scaleX, (py - localMinY) * scaleY]),
                        });
                      }}
                      onDragEnd={finishTransform}
                    />
                  </div>
                )}
              </React.Fragment>
            );
          }

          if (o.x == null || o.type === "group") return null;
          const rawW = o.w || 100, rawH = o.h || 60;
          const w = Math.abs(rawW), h = Math.abs(rawH);
          const lx = Math.min(o.x, o.x + rawW), ly = Math.min(o.y, o.y + rawH);
          const showHandles = selectedIds.length === 1 && !o.locked && o.type !== "pincomment" && !o._minimized;
          const mins = minSizeFor(o.type, o.widgetType || o.officeKind);
          const isShape = o.type === "shape";
          const rot = o.rotation || 0;
          const showRotate = isShape && selectedIds.length === 1 && !o.locked;
          return (
            <React.Fragment key={"sel_" + id}>
              {/* Clean purple outline — always matches the object's exact bounds */}
              <div
                data-sel-for={o.id}
                style={{
                  position: "absolute",
                  left: lx - 2, top: ly - 2,
                  width: w + 4, height: h + 4,
                  border: "2px solid #7c3aed",
                  borderRadius: 8,
                  pointerEvents: "none",
                  zIndex: 50,
                  transform: rot ? `rotate(${rot}deg)` : undefined,
                  transformOrigin: "center",
                }}
              />
              {showRotate && (
                <div data-rotate-id={o.id} data-sel-for={o.id}
                  style={{
                    position: "absolute",
                    left: lx + w / 2 - 7, top: ly - 30,
                    width: 14, height: 14, borderRadius: "50%", background: "#fff",
                    border: "2px solid #7c3aed", cursor: "grab", zIndex: 61,
                    transform: rot ? `rotate(${rot}deg)` : undefined,
                    transformOrigin: `7px ${30 + h / 2}px`,
                  }} />
              )}
              {/* Unified resize handles — rendered outside the object so they're never clipped */}
              {showHandles && (
                <div data-sel-for={o.id} style={{
                  position: "absolute", left: lx, top: ly, width: w, height: h,
                  pointerEvents: "none", zIndex: 1_000_000,
                  transform: rot ? `rotate(${rot}deg)` : undefined,
                  transformOrigin: "center",
                }}>
                  <ResizeHandles
                    object={o}
                    zoom={zoom}
                    onUpdate={(u) => scheduleObjectUpdate(o.id, u)}
                    onDragStart={() => { objectDraggingRef.current = true; onDragStart?.(); }}
                    onDragEnd={finishTransform}
                    minW={mins.w}
                    minH={mins.h}
                    maintainAspect={aspectPolicyFor(o.type, o.widgetType || o.officeKind)}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
        {/* ── AI change highlight — subtle temporary glow on objects Valentara just modified ── */}
        {aiHighlightIds.length > 0 && (
          <style>{`@keyframes aiGlowPulse { 0%,100% { opacity: 0.9 } 50% { opacity: 0.35 } }`}</style>
        )}
        {aiHighlightIds.map(id => {
          const o = objects.find(ob => ob.id === id);
          if (!o || o.x == null) return null;
          const w = Math.abs(o.w || 100), h = Math.abs(o.h || 60);
          const lx = Math.min(o.x, o.x + (o.w || 100)), ly = Math.min(o.y, o.y + (o.h || 60));
          return (
            <div key={"aih_" + id} style={{
              position: "absolute", left: lx - 4, top: ly - 4, width: w + 8, height: h + 8,
              border: "2px solid #a78bfa", borderRadius: 12, pointerEvents: "none", zIndex: 48,
              boxShadow: "0 0 16px rgba(139,92,246,0.45)",
              animation: "aiGlowPulse 1.3s ease-in-out infinite",
            }} />
          );
        })}
      </div>

      {/* ── Live drawing layer (fixed, no transform) — direct DOM for perf ── */}
      <svg
        ref={livePathSvgRef}
        style={{
          position: "absolute", left: 0, top: 0, overflow: "visible",
          pointerEvents: "none", width: "100%", height: "100%",
        }}
      >
        <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
          {/* Main stroke */}
          <path
            d=""
            fill="none"
            stroke={toolStyle.stroke}
            strokeWidth={toolStyle.strokeWidth}
            strokeLinecap={toolStyle.linecap === "square" ? "square" : "round"}
            strokeLinejoin="round"
            opacity={toolStyle.opacity}
          />
          {/* Pencil grain overlay — second path at offset for texture */}
          {tool === "pencil" && (
            <path
              d=""
              fill="none"
              stroke={toolStyle.stroke}
              strokeWidth={Math.max(0.5, toolStyle.strokeWidth * 0.4)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.3}
              transform="translate(0.5, 0.5)"
            />
          )}
        </g>
      </svg>

      {/* ── Selection rubber-band box (updated directly for 60/120 Hz input) ── */}
      <div
        ref={selectionBoxRef}
        className="canvas-selection-box"
        aria-hidden="true"
        style={{
          display: "none", position: "absolute", left: 0, top: 0,
          border: "1.5px solid #7c3aed", background: "rgba(124,58,237,0.07)",
          borderRadius: 4, pointerEvents: "none", willChange: "transform,width,height",
        }}
      />

      {/* ── Export area selection draft ── */}
      <div
        ref={areaDraftNodeRef}
        aria-hidden="true"
        style={{
          display: "none", position: "absolute", left: 0, top: 0,
          border: "2px dashed #06b6d4", background: "rgba(6,182,212,0.07)",
          borderRadius: 4, pointerEvents: "none", willChange: "transform,width,height",
        }}
      />

      {/* ── Alignment guides ── */}
      <AlignmentGuides guides={alignGuides} zoom={zoom} />

      {/* ── Presence cursors ── */}
      <PresenceCursors users={presenceUsers} zoom={zoom} pan={pan} currentUserId={currentUserId} />

      <CanvasPerformanceDiagnostics objectCount={objects.length} />

      {/* ── Context menu ── */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x} y={contextMenu.y}
          canvasPos={contextMenuCanvasPos}
          selectedCount={selectedIds.length}
          canComment={Boolean(onAddComment)}
          onAction={handleContextAction}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
