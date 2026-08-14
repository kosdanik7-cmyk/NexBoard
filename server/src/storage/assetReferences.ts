export function referencedAssetIds(value: unknown, found = new Set<string>()) {
  if (!value || typeof value !== "object") return found;
  if (Array.isArray(value)) {
    value.forEach((item) => referencedAssetIds(item, found));
    return found;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (["asset_id", "assetId"].includes(key) && typeof child === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(child)) found.add(child);
    else referencedAssetIds(child, found);
  }
  return found;
}
