import type { PoolClient } from "pg";
import { z } from "zod";
import { referencedAssetIds } from "../storage/assetReferences.js";

export const snapshotObjectSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.string().min(1).max(100),
  x: z.number().finite().min(-10_000_000).max(10_000_000),
  y: z.number().finite().min(-10_000_000).max(10_000_000),
  w: z.number().finite().min(1).max(1_000_000),
  h: z.number().finite().min(1).max(1_000_000),
  rotation: z.number().finite().min(-360_000).max(360_000).default(0),
  zIndex: z.number().int().min(-1_000_000).max(1_000_000).default(0),
  parentId: z.string().max(200).nullable().optional(),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
}).passthrough();

export type SnapshotObject = z.infer<typeof snapshotObjectSchema>;

export function parseSnapshot(value: unknown): SnapshotObject[] {
  return z.array(snapshotObjectSchema).max(100_000).parse(value ?? []);
}

function removeEphemeralAssetUrls(value: unknown, availableIds: Set<string>, missingIds: Set<string>): unknown {
  if (Array.isArray(value)) return value.map((child) => removeEphemeralAssetUrls(child, availableIds, missingIds));
  if (!value || typeof value !== "object") return value;
  const source = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  const assetId = typeof source.asset_id === "string" ? source.asset_id : typeof source.assetId === "string" ? source.assetId : null;
  if (assetId && !availableIds.has(assetId)) missingIds.add(assetId);
  for (const [key, child] of Object.entries(source)) {
    if (["file_url", "signed_url", "download_url", "audio_url", "imageUrl"].includes(key)) continue;
    if (key === "src" || key === "url") {
      if (assetId) continue;
      if (typeof child === "string" && /^https?:\/\//i.test(child)) continue;
    }
    output[key] = removeEphemeralAssetUrls(child, availableIds, missingIds);
  }
  return output;
}

export async function validateSnapshotAssets(client: PoolClient, workspaceId: string, objects: SnapshotObject[]) {
  const referenced = new Set<string>();
  for (const object of objects) referencedAssetIds(object, referenced);
  if (!referenced.size) return { objects, validAssetIds: new Set<string>(), warnings: [] as string[] };
  const assets = await client.query<{ id: string }>(
    `select id from assets where workspace_id=$1 and id=any($2::uuid[]) and deleted_at is null and status='ready'`,
    [workspaceId, [...referenced]],
  );
  const validAssetIds = new Set(assets.rows.map((asset) => asset.id));
  const missingIds = new Set<string>();
  const cleaned = objects.map((object) => removeEphemeralAssetUrls(object, validAssetIds, missingIds) as SnapshotObject);
  return {
    objects: cleaned.map((object) => missingIds.size && [...referencedAssetIds(object)].some((id) => missingIds.has(id))
      ? { ...object, restoreWarning: "One or more source files are no longer available.", missingAssetIds: [...referencedAssetIds(object)].filter((id) => missingIds.has(id)) }
      : object),
    validAssetIds,
    warnings: [...missingIds].map((id) => `Asset ${id} is no longer available; its canvas object was restored as a placeholder.`),
  };
}

export async function insertSnapshotObjects(client: PoolClient, projectId: string, actorId: string, objects: SnapshotObject[], validAssetIds: Set<string>) {
  for (const object of objects) {
    const { id, type, x, y, w, h, rotation, zIndex, parentId, locked, hidden, ...data } = object;
    await client.query(
      `insert into canvas_objects(id,project_id,type,x,y,width,height,rotation,z_index,parent_id,locked,hidden,data,object_version,created_by,updated_by)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,0,$14,$14)`,
      [id, projectId, type, x, y, w, h, rotation, zIndex, parentId || null, locked, hidden, JSON.stringify(data), actorId],
    );
    for (const assetId of referencedAssetIds(object)) {
      if (!validAssetIds.has(assetId)) continue;
      await client.query(
        `insert into asset_references(asset_id,project_id,object_id,reference_type) values($1,$2,$3,'canvas_object') on conflict do nothing`,
        [assetId, projectId, id],
      );
    }
  }
}

export function compareSnapshots(left: SnapshotObject[], right: SnapshotObject[]) {
  const leftMap = new Map(left.map((object) => [object.id, object]));
  const rightMap = new Map(right.map((object) => [object.id, object]));
  const added = right.filter((object) => !leftMap.has(object.id)).map((object) => object.id);
  const removed = left.filter((object) => !rightMap.has(object.id)).map((object) => object.id);
  const changed = right.flatMap((object) => {
    const previous = leftMap.get(object.id);
    if (!previous || JSON.stringify(previous) === JSON.stringify(object)) return [];
    const fields = [...new Set([...Object.keys(previous), ...Object.keys(object)])].filter((key) => JSON.stringify(previous[key]) !== JSON.stringify(object[key]));
    return [{ objectId: object.id, fields, geometryChanged: fields.some((field) => ["x", "y", "w", "h", "rotation"].includes(field)), layerChanged: fields.includes("zIndex"), textChanged: fields.some((field) => ["text", "content", "title", "body"].includes(field)) }];
  });
  return { added, removed, changed };
}
