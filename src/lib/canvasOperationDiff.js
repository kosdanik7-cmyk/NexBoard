const cleanObject = (object) => Object.fromEntries(Object.entries(object || {}).filter(([key]) => key !== "_sync" && key !== "objectVersion"));
const valueEqual = (left, right) => left === right || JSON.stringify(left) === JSON.stringify(right);

function changeDraft(objectId, previous, next) {
  if (!previous) return { operationType: "object.create", objectId, payload: { object: cleanObject(next) } };
  if (!next) return { operationType: "object.delete", objectId, payload: {} };
  const patch = {};
  const remove = [];
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  keys.delete("_sync"); keys.delete("objectVersion");
  keys.forEach((key) => {
    if (valueEqual(previous[key], next[key])) return;
    if (!(key in next) || next[key] === undefined) remove.push(key);
    else patch[key] = next[key];
  });
  const changed = Object.keys(patch);
  let operationType = "object.update";
  if (!remove.length && changed.length && changed.every((key) => ["x", "y"].includes(key))) operationType = "object.move";
  else if (!remove.length && changed.length && changed.every((key) => ["w", "h", "width", "height"].includes(key))) operationType = "object.resize";
  else if (!remove.length && changed.length === 1 && changed[0] === "rotation") operationType = "object.rotate";
  else if (!remove.length && changed.length === 1 && changed[0] === "locked") operationType = next.locked ? "object.lock" : "object.unlock";
  return changed.length || remove.length ? { operationType, objectId, payload: operationType === "object.update" ? { patch, remove } : patch } : null;
}

export function diffCanvasDrafts(previousObjects, nextObjects) {
  const previous = new Map((previousObjects || []).map((object) => [object.id, object]));
  const next = new Map((nextObjects || []).map((object) => [object.id, object]));
  const drafts = [];
  const parentChangesHandledByGroup = new Set();
  const translationsHandledByGroup = new Set();

  // A group drag is one domain command. Detect the coherent translation before
  // producing per-object move operations so the server, realtime peers and
  // undo history all observe a single atomic action.
  for (const [id, nextGroup] of next) {
    const previousGroup = previous.get(id);
    if (nextGroup?.type !== "group" || previousGroup?.type !== "group") continue;
    const childIds = [...new Set((nextGroup.childIds || []).map(String))];
    if (!childIds.length || !valueEqual(childIds, (previousGroup.childIds || []).map(String))) continue;
    const dx = Number(nextGroup.x) - Number(previousGroup.x);
    const dy = Number(nextGroup.y) - Number(previousGroup.y);
    if ((!dx && !dy) || !Number.isFinite(dx) || !Number.isFinite(dy)) continue;
    const groupOnlyMoved = Object.keys(nextGroup).every((key) => ["x", "y", "_sync", "objectVersion"].includes(key) || valueEqual(nextGroup[key], previousGroup[key]));
    const childrenOnlyMoved = childIds.every((childId) => {
      const before = previous.get(childId); const after = next.get(childId);
      if (!before || !after || after.parentId !== id || before.parentId !== id) return false;
      const movedByDelta = Number(after.x) - Number(before.x) === dx && Number(after.y) - Number(before.y) === dy;
      return movedByDelta && Object.keys(after).every((key) => ["x", "y", "_sync", "objectVersion"].includes(key) || valueEqual(after[key], before[key]));
    });
    if (!groupOnlyMoved || !childrenOnlyMoved) continue;
    drafts.push({ operationType: "object.group.translate", objectId: id, payload: { childIds, dx, dy } });
    translationsHandledByGroup.add(id);
    childIds.forEach((childId) => translationsHandledByGroup.add(childId));
  }

  for (const [id, object] of next) {
    if (object?.type !== "group" || previous.has(id)) continue;
    drafts.push(changeDraft(id, null, object));
    const childIds = [...new Set((object.childIds || []).map(String))];
    if (childIds.length) {
      drafts.push({ operationType: "object.group", objectId: id, payload: { childIds } });
      childIds.forEach((childId) => parentChangesHandledByGroup.add(childId));
    }
  }
  for (const [id, object] of previous) {
    if (object?.type !== "group" || next.has(id)) continue;
    const childIds = [...new Set((object.childIds || []).map(String))];
    drafts.push({ operationType: "object.ungroup", objectId: id, payload: { childIds } });
    childIds.forEach((childId) => parentChangesHandledByGroup.add(childId));
    drafts.push(changeDraft(id, object, null));
  }

  for (const id of new Set([...previous.keys(), ...next.keys()])) {
    if (translationsHandledByGroup.has(id)) continue;
    if (previous.get(id)?.type === "group" || next.get(id)?.type === "group") {
      if (!previous.has(id) || !next.has(id)) continue;
    }
    let nextObject = next.get(id);
    if (nextObject && parentChangesHandledByGroup.has(id)) {
      nextObject = { ...nextObject };
      if (Object.prototype.hasOwnProperty.call(previous.get(id) || {}, "parentId")) nextObject.parentId = previous.get(id).parentId;
      else delete nextObject.parentId;
    }
    const draft = changeDraft(id, previous.get(id), nextObject);
    if (draft) drafts.push(draft);
  }
  return drafts.filter(Boolean);
}
