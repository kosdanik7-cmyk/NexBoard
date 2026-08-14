export function applyCanvasOperations(currentObjects, operations = []) {
  let next = [...currentObjects];
  for (const operation of operations) {
    const type = operation.operation_type || operation.operationType;
    if (!type?.startsWith("object.")) continue;
    const objectId = operation.object_id || operation.objectId;
    const payload = operation.payload || {};
    if (type === "object.delete") { next = next.filter((object) => object.id !== objectId); continue; }
    if (type === "object.create" || type === "object.restore") {
      const created = payload.object || payload;
      next = [...next.filter((object) => object.id !== objectId), { ...created, id: objectId }];
      continue;
    }
    if (type === "object.group.translate") {
      const translatedIds = new Set([objectId, ...(payload.childIds || []).map(String)]);
      const dx = Number(payload.dx) || 0; const dy = Number(payload.dy) || 0;
      next = next.map((object) => translatedIds.has(object.id) && object.x != null && object.y != null
        ? { ...object, x: object.x + dx, y: object.y + dy }
        : object);
      continue;
    }
    const patch = payload.patch || payload;
    next = next.map((object) => object.id === objectId ? { ...object, ...patch } : object);
  }
  return next.sort((left, right) => {
    const layer = Number(left.zIndex ?? 0) - Number(right.zIndex ?? 0);
    return layer || String(left.id).localeCompare(String(right.id));
  });
}
