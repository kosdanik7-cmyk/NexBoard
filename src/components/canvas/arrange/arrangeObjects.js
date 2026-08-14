// ─── Smart arrange: pure layout math for selected objects ────────────────────
// Returns [{ id, x, y }] position updates. Size-aware so nothing overlaps.

export function arrangeObjects(mode, objs) {
  const items = objs.filter(o => o.x != null).sort((a, b) => a.y - b.y || a.x - b.x);
  if (items.length < 2) return [];
  const GAP = 40;
  const minX = Math.min(...items.map(o => o.x));
  const minY = Math.min(...items.map(o => o.y));
  const updates = [];

  if (mode === "rows") {
    // One horizontal row, vertically centered
    const maxH = Math.max(...items.map(o => Math.abs(o.h || 100)));
    let x = minX;
    items.forEach(o => {
      const w = Math.abs(o.w || 100), h = Math.abs(o.h || 100);
      updates.push({ id: o.id, x, y: minY + (maxH - h) / 2 });
      x += w + GAP;
    });
  } else if (mode === "columns") {
    // One vertical column, horizontally centered
    const maxW = Math.max(...items.map(o => Math.abs(o.w || 100)));
    let y = minY;
    items.forEach(o => {
      const w = Math.abs(o.w || 100), h = Math.abs(o.h || 100);
      updates.push({ id: o.id, x: minX + (maxW - w) / 2, y });
      y += h + GAP;
    });
  } else {
    // "grid" and "spacing" — size-aware grid preserving reading order
    const cols = Math.max(2, Math.ceil(Math.sqrt(items.length)));
    const colW = {}, rowH = {};
    items.forEach((o, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      colW[c] = Math.max(colW[c] || 0, Math.abs(o.w || 100));
      rowH[r] = Math.max(rowH[r] || 0, Math.abs(o.h || 100));
    });
    const colX = {};
    let ax = minX;
    for (let c = 0; c < cols; c++) { colX[c] = ax; ax += (colW[c] || 0) + GAP; }
    const rowY = {};
    let ay = minY;
    const rows = Math.ceil(items.length / cols);
    for (let r = 0; r < rows; r++) { rowY[r] = ay; ay += (rowH[r] || 0) + GAP; }
    items.forEach((o, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      updates.push({
        id: o.id,
        x: colX[c] + ((colW[c] || 0) - Math.abs(o.w || 100)) / 2,
        y: rowY[r] + ((rowH[r] || 0) - Math.abs(o.h || 100)) / 2,
      });
    });
  }

  return updates.map(u => ({ id: u.id, x: Math.round(u.x), y: Math.round(u.y) }));
}