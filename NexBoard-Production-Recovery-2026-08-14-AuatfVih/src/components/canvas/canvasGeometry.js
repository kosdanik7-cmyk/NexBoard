const DEFAULT_BOUNDS = { w: 100, h: 60 };

function rotatedBounds(bounds, rotation = 0) {
  if (!rotation) return bounds;
  const radians = (rotation * Math.PI) / 180;
  const width = Math.abs(bounds.w * Math.cos(radians)) + Math.abs(bounds.h * Math.sin(radians));
  const height = Math.abs(bounds.w * Math.sin(radians)) + Math.abs(bounds.h * Math.cos(radians));
  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;
  return { x: cx - width / 2, y: cy - height / 2, w: width, h: height };
}

export function getObjectBounds(object) {
  if (!object) return null;
  if (object.type === "drawing" && object.points?.length) {
    const offsetX = object.x || 0;
    const offsetY = object.y || 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    object.points.forEach(([pointX, pointY]) => {
      const x = pointX + offsetX;
      const y = pointY + offsetY;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    });
    return rotatedBounds({ x: minX, y: minY, w: maxX - minX, h: maxY - minY }, object.rotation);
  }
  if (object.type === "pincomment") {
    return { x: object.canvasX || 0, y: object.canvasY || 0, w: 40, h: 40 };
  }
  if (object.x == null || object.y == null) return null;
  const rawW = object.w ?? DEFAULT_BOUNDS.w;
  const rawH = object.h ?? DEFAULT_BOUNDS.h;
  return rotatedBounds({
    x: Math.min(object.x, object.x + rawW),
    y: Math.min(object.y, object.y + rawH),
    w: Math.abs(rawW),
    h: Math.abs(rawH),
  }, object.rotation);
}

export function normalizeSelectionBox(start, end) {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    w: Math.abs(end.x - start.x),
    h: Math.abs(end.y - start.y),
    // Professional canvas convention: left-to-right contains, right-to-left touches.
    mode: end.x >= start.x ? "contain" : "intersect",
  };
}

export function objectsInSelection(objects, box) {
  if (!box || box.w <= 0 || box.h <= 0) return [];
  const right = box.x + box.w;
  const bottom = box.y + box.h;

  return objects.filter((object) => object.type !== "pincomment").filter((object) => {
    const bounds = getObjectBounds(object);
    if (!bounds) return false;
    const objectRight = bounds.x + bounds.w;
    const objectBottom = bounds.y + bounds.h;
    if (box.mode === "contain") {
      return bounds.x >= box.x && bounds.y >= box.y && objectRight <= right && objectBottom <= bottom;
    }
    return !(bounds.x > right || objectRight < box.x || bounds.y > bottom || objectBottom < box.y);
  }).map((object) => object.id);
}

export function createSpatialIndex(objects = [], cellSize = 512) {
  const cells = new Map();
  const overflow = [];
  const all = objects.slice();
  const key = (x, y) => `${x}:${y}`;

  objects.forEach((object) => {
    const bounds = getObjectBounds(object);
    if (!bounds) { overflow.push(object); return; }
    const minX = Math.floor(bounds.x / cellSize);
    const minY = Math.floor(bounds.y / cellSize);
    const maxX = Math.floor((bounds.x + bounds.w) / cellSize);
    const maxY = Math.floor((bounds.y + bounds.h) / cellSize);
    const cellCount = (maxX - minX + 1) * (maxY - minY + 1);
    if (cellCount > 4096) { overflow.push(object); return; }
    for (let x = minX; x <= maxX; x += 1) for (let y = minY; y <= maxY; y += 1) {
      const bucketKey = key(x, y);
      const bucket = cells.get(bucketKey) || [];
      bucket.push(object);
      cells.set(bucketKey, bucket);
    }
  });

  return {
    search(bounds) {
      if (!bounds) return all.slice();
      const minX = Math.floor(bounds.x / cellSize);
      const minY = Math.floor(bounds.y / cellSize);
      const maxX = Math.floor((bounds.x + bounds.w) / cellSize);
      const maxY = Math.floor((bounds.y + bounds.h) / cellSize);
      if ((maxX - minX + 1) * (maxY - minY + 1) > 4096) return all.slice();
      const found = new Map(overflow.map((object) => [object.id, object]));
      for (let x = minX; x <= maxX; x += 1) for (let y = minY; y <= maxY; y += 1) {
        (cells.get(key(x, y)) || []).forEach((object) => found.set(object.id, object));
      }
      return Array.from(found.values());
    },
  };
}

function snapDirectionalPoint(start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (!length) return end;
  const angle = Math.atan2(dy, dx);
  const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: start.x + Math.cos(snappedAngle) * length,
    y: start.y + Math.sin(snappedAngle) * length,
  };
}

export function constrainShapeDraft(start, end, { directional = false, shiftKey = false, altKey = false } = {}) {
  let nextEnd = { ...end };
  if (directional && shiftKey) nextEnd = snapDirectionalPoint(start, nextEnd);

  if (!directional && shiftKey) {
    const dx = nextEnd.x - start.x;
    const dy = nextEnd.y - start.y;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    nextEnd = {
      x: start.x + (dx < 0 ? -side : side),
      y: start.y + (dy < 0 ? -side : side),
    };
  }

  if (!directional && altKey) {
    return {
      x1: start.x - (nextEnd.x - start.x),
      y1: start.y - (nextEnd.y - start.y),
      x2: nextEnd.x,
      y2: nextEnd.y,
    };
  }

  return { x1: start.x, y1: start.y, x2: nextEnd.x, y2: nextEnd.y };
}

export function boundingBoxForObjects(objects) {
  const bounds = objects.map(getObjectBounds).filter(Boolean);
  if (!bounds.length) return null;
  const x = Math.min(...bounds.map((item) => item.x));
  const y = Math.min(...bounds.map((item) => item.y));
  const right = Math.max(...bounds.map((item) => item.x + item.w));
  const bottom = Math.max(...bounds.map((item) => item.y + item.h));
  return { x, y, w: right - x, h: bottom - y };
}

function segmentDistanceSquared(point, start, end) {
  let x = start[0];
  let y = start[1];
  const dx = end[0] - x;
  const dy = end[1] - y;
  if (dx || dy) {
    const t = Math.max(0, Math.min(1, ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy)));
    x += dx * t;
    y += dy * t;
  }
  const px = point[0] - x;
  const py = point[1] - y;
  return px * px + py * py;
}

// Iterative Ramer-Douglas-Peucker simplification. It removes the dense,
// collinear interpolation points used for a smooth live preview while keeping
// corners and endpoints, making saved strokes much smaller and faster to draw.
export function simplifyStrokePoints(points, tolerance = 0.75) {
  if (!Array.isArray(points) || points.length <= 2) return points || [];
  const threshold = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const ranges = [[0, points.length - 1]];

  while (ranges.length) {
    const [first, last] = ranges.pop();
    let furthest = -1;
    let furthestDistance = threshold;
    for (let index = first + 1; index < last; index += 1) {
      const distance = segmentDistanceSquared(points[index], points[first], points[last]);
      if (distance > furthestDistance) {
        furthest = index;
        furthestDistance = distance;
      }
    }
    if (furthest !== -1) {
      keep[furthest] = 1;
      ranges.push([first, furthest], [furthest, last]);
    }
  }

  return points.filter((_, index) => keep[index]);
}

// Removes points touched by a brush and returns separate surviving segments so
// the renderer never draws an accidental bridge across the erased gap.
export function eraseStroke(points, eraserPoints, radius) {
  if (!points?.length || !eraserPoints?.length || radius <= 0) return { changed: false, segments: [points || []] };
  const radiusSquared = radius * radius;
  const touchesStroke = points.some((point, index) => eraserPoints.some((eraser) =>
    index === 0
      ? segmentDistanceSquared(eraser, point, point) < radiusSquared
      : segmentDistanceSquared(eraser, points[index - 1], point) < radiusSquared));
  if (!touchesStroke) return { changed: false, segments: [points] };

  // Saved strokes are simplified, so a long straight section may contain only
  // two endpoints. Temporarily sample segments around the brush before cutting.
  const expanded = [points[0]];
  const sampleSpacing = Math.max(1, radius * 0.4);
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const steps = Math.max(1, Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / sampleSpacing));
    for (let step = 1; step <= steps; step += 1) {
      expanded.push([
        start[0] + ((end[0] - start[0]) * step) / steps,
        start[1] + ((end[1] - start[1]) * step) / steps,
      ]);
    }
  }

  const segments = [];
  let segment = [];
  let changed = false;

  for (const point of expanded) {
    const erased = eraserPoints.some((eraser) => {
      const dx = point[0] - eraser[0];
      const dy = point[1] - eraser[1];
      return dx * dx + dy * dy < radiusSquared;
    });
    if (erased) {
      changed = true;
      if (segment.length >= 2) segments.push(simplifyStrokePoints(segment, Math.max(0.1, radius * 0.08)));
      segment = [];
    } else {
      segment.push(point);
    }
  }
  if (segment.length >= 2) segments.push(simplifyStrokePoints(segment, Math.max(0.1, radius * 0.08)));
  return { changed, segments };
}
