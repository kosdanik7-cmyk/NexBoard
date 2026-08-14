// ─── Individual AI action undo ───────────────────────────────────────────────
// Each applied AI action stores an undo snapshot (previous values of modified
// objects, deleted objects, and created ids). These helpers restore exactly
// that action without touching unrelated changes, and detect conflicts with
// newer manual edits.

export function parseUndo(action) {
  try {
    return action?.undo_data ? JSON.parse(action.undo_data) : null;
  } catch {
    return null;
  }
}

// Objects touched by the action that have been edited AFTER the action ran
export function detectConflicts(objects, undo, actionTime) {
  if (!undo) return [];
  const t = actionTime ? new Date(actionTime).getTime() : 0;
  const byId = {};
  objects.forEach(o => { byId[o.id] = o; });
  const conflicts = [];
  const check = (id) => {
    const cur = byId[id];
    if (cur?.updated_at && new Date(cur.updated_at).getTime() > t + 2000) conflicts.push(cur);
  };
  (undo.modified || []).forEach(m => check(m.id));
  (undo.createdIds || []).forEach(check);
  return conflicts;
}

// Pure: compute the objects array with this single AI action reverted
export function applyUndo(prevObjects, undo) {
  const restoredIds = [];
  const created = new Set(undo.createdIds || []);
  let next = prevObjects.filter(o => !created.has(o.id));

  const modMap = {};
  (undo.modified || []).forEach(m => { modMap[m.id] = m; });
  next = next.map(o => {
    if (!modMap[o.id]) return o;
    restoredIds.push(o.id);
    return { ...modMap[o.id] };
  });

  for (const d of undo.deleted || []) {
    if (!next.find(o => o.id === d.id)) {
      next.push({ ...d });
      restoredIds.push(d.id);
    }
  }
  return { next, restoredIds };
}