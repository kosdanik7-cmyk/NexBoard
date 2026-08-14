function cloneValue(value) {
  if (value == null) return value;
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function sameObject(left, right) {
  return left === right || JSON.stringify(left) === JSON.stringify(right);
}

// A history entry contains only objects affected by one user action. Large
// boards therefore no longer allocate a complete board snapshot per drag.
export function createHistoryEntry(beforeObjects = [], afterObjects = []) {
  const beforeById = new Map(beforeObjects.map((object) => [object.id, object]));
  const afterById = new Map(afterObjects.map((object) => [object.id, object]));
  const ids = new Set([...beforeById.keys(), ...afterById.keys()]);
  const changes = [];
  ids.forEach((id) => {
    const before = beforeById.get(id) ?? null;
    const after = afterById.get(id) ?? null;
    if (!sameObject(before, after)) changes.push({
      id,
      before: cloneValue(before),
      after: cloneValue(after),
    });
  });
  return changes.length ? { changes, createdAt: Date.now() } : null;
}

export function applyHistoryEntry(currentObjects = [], entry, direction = "redo") {
  if (!entry?.changes?.length) return currentObjects;
  const byId = new Map(currentObjects.map((object) => [object.id, object]));
  const restored = [];
  entry.changes.forEach((change) => {
    const target = direction === "undo" ? change.before : change.after;
    if (target == null) byId.delete(change.id);
    else if (byId.has(change.id)) byId.set(change.id, cloneValue(target));
    else restored.push(cloneValue(target));
  });
  return [...byId.values(), ...restored];
}

export function changedObjectCount(entries = []) {
  return entries.reduce((count, entry) => count + (entry?.changes?.length || 0), 0);
}
