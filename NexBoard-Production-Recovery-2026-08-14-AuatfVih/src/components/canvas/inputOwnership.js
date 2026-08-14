const TOOL_OWNER_SELECTOR = '[data-canvas-input-owner="tool"], [data-tool-scroll-container]';

/**
 * A wheel gesture belongs to the closest active tool editor when one exists.
 * The canvas must leave those events untouched so documents, grids, code,
 * roadmaps and embedded editors retain native momentum and accessibility.
 */
export function shouldCanvasHandleWheel(event, canvasElement) {
  const target = event?.target;
  if (!target || typeof target.closest !== "function") return true;
  const owner = target.closest(TOOL_OWNER_SELECTOR);
  return !owner || !canvasElement?.contains(owner);
}

export function isEditableInputTarget(target) {
  if (!target || typeof target.closest !== "function") return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"], [data-canvas-input-owner="tool"]'));
}
