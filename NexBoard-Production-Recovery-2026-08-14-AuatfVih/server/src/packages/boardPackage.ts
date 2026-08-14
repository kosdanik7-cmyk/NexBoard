import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import JSZip from "jszip";
import { z } from "zod";
import { pool } from "../database/pool.js";
import { putObject, readObjectBytes } from "../storage/r2.js";
import { env } from "../config.js";

export const BOARD_PACKAGE_SCHEMA_VERSION = 2;
const MAX_PACKAGE_BYTES = 220 * 1024 * 1024;
const MAX_EMBEDDED_BYTES = 55 * 1024 * 1024;
const objectTypes = new Set(["sticky", "textbox", "doc", "sheet", "checklist", "image", "video", "widget", "timeline", "graph", "code", "task", "voicenote", "audio", "file", "pdf", "office", "presentation", "codepreview", "group", "drawing", "shape", "pincomment"]);

const assetSchema = z.object({
  id: z.string().uuid(), originalName: z.string().max(500), mimeType: z.string().max(200),
  sizeBytes: z.number().int().nonnegative(), sha256: z.string().nullable(), metadata: z.record(z.unknown()),
  contentPath: z.string().max(1_000).optional(), contentBase64: z.string().max(80_000_000).optional(),
}).strict();
const dataSchema = z.object({
  project: z.object({ name: z.string().min(1).max(160), description: z.string().max(20_000), boardTheme: z.record(z.unknown()), settings: z.record(z.unknown()) }).strict(),
  objects: z.array(z.record(z.unknown())).max(50_000), records: z.array(z.record(z.unknown())).max(50_000),
  comments: z.array(z.record(z.unknown())).max(100_000), branches: z.array(z.record(z.unknown())).max(10_000),
  snapshots: z.array(z.record(z.unknown())).max(10_000), assets: z.array(assetSchema).max(10_000),
}).strict();
const commonManifest = {
  sourceProjectId: z.string().uuid(), sourceWorkspaceId: z.string().uuid(), exportedAt: z.string().datetime(),
  mode: z.enum(["full", "board", "selection"]), assetMode: z.enum(["embedded", "referenced", "none"]),
  appVersion: z.string(), checksum: z.string().regex(/^[a-f0-9]{64}$/), counts: z.record(z.number().int().nonnegative()),
};
const legacySchema = z.object({
  format: z.literal("nexboard"), schemaVersion: z.literal(1),
  manifest: z.object(commonManifest).strict(), data: dataSchema,
}).strict();
const v2ManifestSchema = z.object({
  format: z.literal("nexboard"), schemaVersion: z.literal(2), ...commonManifest,
  entries: z.record(z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), sizeBytes: z.number().int().nonnegative() }).strict()),
}).strict();

export type ParsedBoardPackage = {
  schemaVersion: 1 | 2;
  manifest: z.infer<typeof legacySchema>["manifest"] & { entries?: Record<string, { sha256: string; sizeBytes: number }> };
  data: z.infer<typeof dataSchema>;
};

function stableJson(value: unknown): string {
  if (value === undefined) return "null";
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(",")}}`;
  return JSON.stringify(value);
}

export function packageChecksum(data: unknown) { return createHash("sha256").update(stableJson(data)).digest("hex"); }
const bytesChecksum = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
export function derivePackageKey(password: string, salt: Buffer) { return scryptSync(password, salt, 32, { N: 16_384, r: 8, p: 1 }); }

export function encryptPackage(bytes: Buffer, key: Buffer, salt: Buffer) {
  const iv = randomBytes(12); const cipher = createCipheriv("aes-256-gcm", key, iv); const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]); const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from(`NXBENC2\n${JSON.stringify({ salt: salt.toString("base64"), iv: iv.toString("base64"), tag: tag.toString("base64") })}\n`, "utf8"), encrypted]);
}

export function decryptPackage(bytes: Buffer, password: string) {
  const magic = bytes.subarray(0, 8).toString("utf8");
  if (magic !== "NXBENC1\n" && magic !== "NXBENC2\n") return bytes;
  if (!password) throw new Error("This Board Package is password protected.");
  const headerEnd = bytes.indexOf(10, 8); if (headerEnd < 0 || headerEnd > 4_096) throw new Error("Encrypted package header is invalid.");
  const header = z.object({ salt: z.string(), iv: z.string(), tag: z.string() }).strict().parse(JSON.parse(bytes.toString("utf8", 8, headerEnd)));
  const key = derivePackageKey(password, Buffer.from(header.salt, "base64")); const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(header.iv, "base64")); decipher.setAuthTag(Buffer.from(header.tag, "base64"));
  try { return Buffer.concat([decipher.update(bytes.subarray(headerEnd + 1)), decipher.final()]); } catch { throw new Error("The Board Package password is incorrect or the package was modified."); }
}

function validateObjects(data: z.infer<typeof dataSchema>) {
  const seenObjectIds = new Set<string>();
  for (const object of data.objects) {
    if (!objectTypes.has(String(object.type || ""))) throw new Error(`Unsupported canvas object type: ${String(object.type || "unknown")}`);
    const objectId = String(object.id || "");
    if (!objectId || objectId.length > 200) throw new Error("Every canvas object must have a valid ID.");
    if (seenObjectIds.has(objectId)) throw new Error(`Duplicate canvas object ID: ${objectId}`);
    seenObjectIds.add(objectId);
    if (new TextEncoder().encode(JSON.stringify(object)).byteLength > 512 * 1024) throw new Error("A canvas object exceeds the safe import limit.");
  }
}

function safeZipPath(path: string) {
  return path.length <= 1_000 && !path.startsWith("/") && !path.startsWith("\\") && !/^[a-z]:/i.test(path) && !path.split(/[\\/]+/).includes("..");
}

export async function parseBoardPackage(bytes: Buffer, password = ""): Promise<ParsedBoardPackage> {
  const plain = decryptPackage(bytes, password);
  if (plain.byteLength > MAX_PACKAGE_BYTES) throw new Error("Board Package exceeds the 220 MB import limit.");
  if (plain.subarray(0, 1).toString("utf8") === "{") {
    const parsed = legacySchema.parse(JSON.parse(plain.toString("utf8")));
    if (packageChecksum(parsed.data) !== parsed.manifest.checksum) throw new Error("Board Package checksum verification failed.");
    validateObjects(parsed.data);
    return {
      schemaVersion: 1,
      manifest: parsed.manifest as ParsedBoardPackage["manifest"],
      data: parsed.data as ParsedBoardPackage["data"],
    };
  }
  const zip = await JSZip.loadAsync(plain, { checkCRC32: true, createFolders: false });
  const names = Object.keys(zip.files);
  if (names.length > 10_050 || names.some((name) => !safeZipPath(name))) throw new Error("Board Package contains unsafe or excessive entries.");
  const manifestEntry = zip.file("manifest.json"); const boardEntry = zip.file("board.json");
  if (!manifestEntry || !boardEntry) throw new Error("Board Package is missing manifest.json or board.json.");
  const manifest = v2ManifestSchema.parse(JSON.parse(await manifestEntry.async("string")));
  const boardBytes = Buffer.from(await boardEntry.async("uint8array"));
  if (boardBytes.byteLength > 50 * 1024 * 1024 || bytesChecksum(boardBytes) !== manifest.checksum) throw new Error("Board Package board checksum verification failed.");
  const data = dataSchema.parse(JSON.parse(boardBytes.toString("utf8")));
  let embeddedBytes = 0;
  for (const asset of data.assets) {
    if (!asset.contentPath) continue;
    if (!safeZipPath(asset.contentPath) || !asset.contentPath.startsWith("assets/")) throw new Error("Board Package contains an unsafe asset path.");
    const expected = manifest.entries[asset.contentPath]; const entry = zip.file(asset.contentPath);
    if (!expected || !entry) throw new Error(`Board Package asset is missing: ${asset.originalName}`);
    const content = Buffer.from(await entry.async("uint8array")); embeddedBytes += content.byteLength;
    if (embeddedBytes > MAX_EMBEDDED_BYTES || content.byteLength !== expected.sizeBytes || bytesChecksum(content) !== expected.sha256 || content.byteLength !== asset.sizeBytes) throw new Error(`Board Package asset failed verification: ${asset.originalName}`);
    asset.contentBase64 = content.toString("base64");
  }
  validateObjects(data);
  return {
    schemaVersion: 2,
    manifest: manifest as ParsedBoardPackage["manifest"],
    data: data as ParsedBoardPackage["data"],
  };
}

function safeAssetName(name: string) { return name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 180) || "asset"; }

export async function buildBoardPackage(packageId: string, encryptionKey?: string, encryptionSalt?: string) {
  const record = await pool.query<any>(`select bp.*,p.workspace_id,p.name,p.description,p.board_theme,p.settings from board_packages bp join projects p on p.id=bp.project_id where bp.id=$1`, [packageId]);
  const request = record.rows[0]; if (!request || request.status === "ready") return request?.status || "missing";
  await pool.query(`update board_packages set status='processing',updated_at=now() where id=$1`, [packageId]);
  try {
    const selection = request.package_mode === "selection" ? request.object_ids : [];
    const objects = await pool.query<any>(`select jsonb_build_object('id',id,'type',type,'x',x,'y',y,'w',width,'h',height,'rotation',rotation,'zIndex',z_index,'parentId',parent_id,'locked',locked,'hidden',hidden,'hiddenFromOthers',private_to_user_id is not null)||data object from canvas_objects where project_id=$1 and deleted_at is null and (private_to_user_id is null or private_to_user_id=$3) and (cardinality($2::text[])=0 or id=any($2::text[])) order by z_index,id`, [request.project_id, selection, request.requested_by]);
    const objectIds = objects.rows.map((row) => String(row.object.id));
    const records = await pool.query<any>(`select id,title,description,status,priority,assignee_id,start_at,due_at,tags,checklist,dependency_ids,estimate_minutes,custom_fields,attachment_ids,linked_object_id,sort_key from structured_records where project_id=$1 and deleted_at is null and ($2<>'selection' or linked_object_id=any($3::text[])) order by sort_key,id`, [request.project_id, request.package_mode, objectIds]);
    const comments = request.package_mode === "full" ? await pool.query<any>(`select id,object_id,body,position,resolved,created_at,updated_at from project_comments where project_id=$1 and deleted_at is null and (visibility_user_id is null or visibility_user_id=$2) order by created_at`, [request.project_id, request.requested_by]) : { rows: [] };
    const branches = request.package_mode === "full" ? await pool.query<any>(`select id,name,description,source_snapshot_id,source_revision,status,created_at from project_branches where project_id=$1 and deleted_at is null order by created_at`, [request.project_id]) : { rows: [] };
    const snapshots = { rows: [] as any[] };
    const assetRows = request.asset_mode === "none" ? { rows: [] as any[] } : await pool.query<any>(`select distinct a.id,a.object_key,a.original_name,a.mime_type,a.size_bytes,a.sha256,a.metadata from assets a join asset_references r on r.asset_id=a.id where r.project_id=$1 and a.deleted_at is null and ($2::boolean=false or r.object_id=any($3::text[])) order by a.id`, [request.project_id, request.package_mode === "selection", objectIds]);
    let embeddedBytes = 0; const embedded = new Map<string, Buffer>(); const assets: any[] = [];
    for (const asset of assetRows.rows) {
      const metadata = Object.fromEntries(Object.entries(asset.metadata || {}).filter(([key]) => !["objectKey", "signedUrl", "accessUrl"].includes(key)));
      const entry: any = { id: asset.id, originalName: asset.original_name, mimeType: asset.mime_type, sizeBytes: Number(asset.size_bytes), sha256: asset.sha256, metadata };
      if (request.asset_mode === "embedded") {
        if (embeddedBytes + Number(asset.size_bytes) > MAX_EMBEDDED_BYTES) throw new Error("Embedded assets exceed the 55 MB package limit. Use referenced assets or a smaller selection.");
        const content = await readObjectBytes(asset.object_key, MAX_EMBEDDED_BYTES); embeddedBytes += content.byteLength;
        entry.contentPath = `assets/${asset.id}/${safeAssetName(asset.original_name)}`; embedded.set(entry.contentPath, content);
      }
      assets.push(entry);
    }
    const data = dataSchema.parse(JSON.parse(JSON.stringify({ project: { name: request.name, description: request.description, boardTheme: request.board_theme || {}, settings: request.settings || {} }, objects: objects.rows.map((row) => row.object), records: records.rows, comments: comments.rows, branches: branches.rows, snapshots: snapshots.rows, assets })));
    const boardBytes = Buffer.from(JSON.stringify(data), "utf8"); const entries: Record<string, { sha256: string; sizeBytes: number }> = { "board.json": { sha256: bytesChecksum(boardBytes), sizeBytes: boardBytes.byteLength } };
    for (const [path, content] of embedded) entries[path] = { sha256: bytesChecksum(content), sizeBytes: content.byteLength };
    const manifest = v2ManifestSchema.parse({ format: "nexboard", schemaVersion: 2, sourceProjectId: request.project_id, sourceWorkspaceId: request.workspace_id, exportedAt: new Date().toISOString(), mode: request.package_mode, assetMode: request.asset_mode, appVersion: env.APP_VERSION, checksum: bytesChecksum(boardBytes), counts: { objects: data.objects.length, records: data.records.length, comments: data.comments.length, branches: data.branches.length, snapshots: data.snapshots.length, assets: data.assets.length }, entries });
    const zip = new JSZip(); zip.file("manifest.json", JSON.stringify(manifest, null, 2)); zip.file("board.json", boardBytes);
    for (const [path, content] of embedded) zip.file(path, content, { binary: true });
    let bytes = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 }, platform: "UNIX" });
    if (encryptionKey && encryptionSalt) bytes = encryptPackage(bytes, Buffer.from(encryptionKey, "base64"), Buffer.from(encryptionSalt, "base64"));
    const objectKey = `workspaces/${request.workspace_id}/packages/${packageId}.nexboard`; await putObject(objectKey, bytes, "application/vnd.nexboard.package");
    await pool.query(`update board_packages set status='ready',schema_version=$2,manifest_sha256=$3,object_key=$4,size_bytes=$5,expires_at=now()+interval '7 days',updated_at=now() where id=$1`, [packageId, BOARD_PACKAGE_SCHEMA_VERSION, bytesChecksum(bytes), objectKey, bytes.byteLength]);
    return "ready";
  } catch (error) {
    await pool.query(`update board_packages set status='failed',error=$2::jsonb,updated_at=now() where id=$1`, [packageId, JSON.stringify({ code: "BOARD_PACKAGE_BUILD_FAILED", message: error instanceof Error ? error.message : "Board Package build failed." })]); throw error;
  }
}
