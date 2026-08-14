export const SEARCH_PANEL_TOP_PX = 76;
export const SEARCH_INDICATOR_GAP_PX = 14;
export const SEARCH_INDICATOR_MAX_SIZE_PX = 46;

export function edgeIndicatorPosition({ cx, cy, width, height, size = SEARCH_INDICATOR_MAX_SIZE_PX }) {
  const radius = size / 2;
  const left = SEARCH_INDICATOR_GAP_PX + radius;
  const top = SEARCH_INDICATOR_GAP_PX + radius;
  const right = Math.max(left, width - SEARCH_INDICATOR_GAP_PX - radius);
  const bottom = Math.max(top, height - SEARCH_INDICATOR_GAP_PX - radius);
  const centerX = width / 2;
  const centerY = height / 2;
  const dx = cx - centerX;
  const dy = cy - centerY;
  const tx = Math.abs(dx) < 0.001 ? Infinity : (dx > 0 ? right - centerX : left - centerX) / dx;
  const ty = Math.abs(dy) < 0.001 ? Infinity : (dy > 0 ? bottom - centerY : top - centerY) / dy;
  const scale = Math.max(0, Math.min(tx > 0 ? tx : Infinity, ty > 0 ? ty : Infinity, 1));
  return {
    x: Math.max(left, Math.min(right, centerX + dx * scale)),
    y: Math.max(top, Math.min(bottom, centerY + dy * scale)),
  };
}
