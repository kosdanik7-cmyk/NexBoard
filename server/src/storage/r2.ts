import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "node:stream";
import { env, requireConfigured } from "../config.js";
import { supabaseAdmin } from "../supabase.js";

let client: S3Client | null = null;
let supabaseBucketPromise: Promise<void> | null = null;

export type StorageProvider = "r2" | "supabase";
export type UploadTarget = {
  uploadUrl: string;
  provider: StorageProvider;
  uploadProtocol: "raw" | "supabase-multipart";
  headers: Record<string, string>;
};

export function storageProvider(): StorageProvider {
  return env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY ? "r2" : "supabase";
}

async function ensureSupabaseBucket() {
  if (!supabaseBucketPromise) {
    supabaseBucketPromise = (async () => {
      const { data, error } = await supabaseAdmin.storage.getBucket(env.R2_BUCKET);
      if (data) return;
      throw new Error(`The private storage bucket '${env.R2_BUCKET}' is not provisioned. Apply the NexBoard infrastructure migrations before accepting uploads: ${error?.message || "bucket not found"}`);
    })().catch((error) => {
      supabaseBucketPromise = null;
      throw error;
    });
  }
  await supabaseBucketPromise;
}

function requireStorageResult<T>(result: { data: T | null; error: { message?: string } | null }, operation: string): T {
  if (result.error || !result.data) throw new Error(`Supabase Storage ${operation} failed: ${result.error?.message || "No response data."}`);
  return result.data;
}

export function r2Client() {
  if (client) return client;
  const accountId = requireConfigured("R2_ACCOUNT_ID", env.R2_ACCOUNT_ID);
  client = new S3Client({
    region: "auto",
    endpoint: env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requireConfigured("R2_ACCESS_KEY_ID", env.R2_ACCESS_KEY_ID) as string,
      secretAccessKey: requireConfigured("R2_SECRET_ACCESS_KEY", env.R2_SECRET_ACCESS_KEY) as string,
    },
  });
  return client;
}

export function safeObjectKey(workspaceId: string, uploadId: string, originalName: string) {
  const extension = originalName.includes(".") ? originalName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) : "";
  return `workspaces/${workspaceId}/uploads/${uploadId}${extension ? `.${extension}` : ""}`;
}

export async function createUploadTarget(objectKey: string, mimeType: string, sizeBytes: number): Promise<UploadTarget> {
  if (storageProvider() === "r2") {
    const uploadUrl = await getSignedUrl(r2Client(), new PutObjectCommand({
      Bucket: env.R2_BUCKET, Key: objectKey, ContentType: mimeType, ContentLength: sizeBytes,
      Metadata: { "nexboard-upload": "true" },
    }), { expiresIn: 10 * 60 });
    return { uploadUrl, provider: "r2", uploadProtocol: "raw", headers: { "Content-Type": mimeType } };
  }
  await ensureSupabaseBucket();
  const signed = requireStorageResult(
    await supabaseAdmin.storage.from(env.R2_BUCKET).createSignedUploadUrl(objectKey, { upsert: false }),
    "signed upload",
  );
  return {
    uploadUrl: signed.signedUrl,
    provider: "supabase",
    uploadProtocol: "supabase-multipart",
    headers: { "x-upsert": "false" },
  };
}

export async function createAccessUrl(objectKey: string, disposition: "inline" | "attachment" = "inline", expiresIn = 60 * 60) {
  if (storageProvider() === "r2") {
    return getSignedUrl(r2Client(), new GetObjectCommand({
      Bucket: env.R2_BUCKET, Key: objectKey, ResponseContentDisposition: disposition,
    }), { expiresIn });
  }
  await ensureSupabaseBucket();
  return requireStorageResult(
    await supabaseAdmin.storage.from(env.R2_BUCKET).createSignedUrl(objectKey, expiresIn, disposition === "attachment" ? { download: true } : undefined),
    "signed access",
  ).signedUrl;
}

export function publicSubmissionKey(purpose: string, uploadId: string, originalName: string) {
  const extension = originalName.includes(".") ? originalName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) : "";
  return `public-submissions/${purpose}/${uploadId}${extension ? `.${extension}` : ""}`;
}

export async function readObjectMetadata(objectKey: string) {
  if (storageProvider() === "r2") return r2Client().send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: objectKey }));
  await ensureSupabaseBucket();
  const info = requireStorageResult(await supabaseAdmin.storage.from(env.R2_BUCKET).info(objectKey), "object info");
  return { ContentLength: info.size || 0, ContentType: info.contentType, ETag: info.etag };
}

/**
 * Lists a bounded page of keys below a workspace-owned prefix. Reconciliation
 * deliberately consumes pages instead of loading the entire bucket listing.
 */
export async function listObjectKeys(prefix: string, cursor?: string, limit = 500) {
  const pageSize = Math.max(1, Math.min(1_000, limit));
  if (storageProvider() === "r2") {
    const result = await r2Client().send(new ListObjectsV2Command({
      Bucket: env.R2_BUCKET,
      Prefix: prefix,
      ContinuationToken: cursor || undefined,
      MaxKeys: pageSize,
    }));
    return {
      keys: (result.Contents || []).flatMap((item) => item.Key ? [{ key: item.Key, size: Number(item.Size || 0) }] : []),
      cursor: result.IsTruncated ? result.NextContinuationToken || null : null,
    };
  }
  await ensureSupabaseBucket();
  const offset = Math.max(0, Number(cursor || 0) || 0);
  const normalized = prefix.replace(/^\/+|\/+$/g, "");
  const result = await supabaseAdmin.storage.from(env.R2_BUCKET).list(normalized, {
    limit: pageSize,
    offset,
    sortBy: { column: "name", order: "asc" },
  });
  if (result.error) throw new Error(`Supabase Storage object listing failed: ${result.error.message}`);
  const keys = (result.data || []).flatMap((item) => item.name && item.id !== null ? [{
    key: `${normalized}/${item.name}`,
    size: Number(item.metadata?.size || 0),
  }] : []);
  return { keys, cursor: keys.length === pageSize ? String(offset + pageSize) : null };
}

export async function readObjectPrefix(objectKey: string, bytes = 32) {
  if (storageProvider() === "r2") {
    const result = await r2Client().send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: objectKey, Range: `bytes=0-${Math.max(0, bytes - 1)}` }));
    return result.Body ? Buffer.from(await result.Body.transformToByteArray()) : Buffer.alloc(0);
  }
  const url = await createAccessUrl(objectKey, "inline", 60);
  const response = await fetch(url, { headers: { Range: `bytes=0-${Math.max(0, bytes - 1)}` } });
  if (!response.ok) throw new Error(`Supabase Storage range read failed (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}

export async function readObjectBytes(objectKey: string, maxBytes = 32 * 1024 * 1024) {
  const metadata = await readObjectMetadata(objectKey);
  const size = Number(metadata.ContentLength || 0);
  if (size > maxBytes) throw new Error(`Object exceeds the ${maxBytes}-byte processing limit.`);
  if (storageProvider() === "r2") {
    const result = await r2Client().send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: objectKey }));
    if (!result.Body) return Buffer.alloc(0);
    const bytes = Buffer.from(await result.Body.transformToByteArray());
    if (bytes.byteLength > maxBytes) throw new Error(`Object exceeds the ${maxBytes}-byte processing limit.`);
    return bytes;
  }
  const url = await createAccessUrl(objectKey, "inline", 60);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Supabase Storage read failed (${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new Error(`Object exceeds the ${maxBytes}-byte processing limit.`);
  return bytes;
}

export async function putObject(objectKey: string, body: Uint8Array, mimeType: string) {
  if (storageProvider() === "r2") {
    await r2Client().send(new PutObjectCommand({
      Bucket: env.R2_BUCKET,
      Key: objectKey,
      Body: body,
      ContentType: mimeType,
      ContentLength: body.byteLength,
      Metadata: { "nexboard-office-revision": "true" },
    }));
    return;
  }
  await ensureSupabaseBucket();
  const result = await supabaseAdmin.storage.from(env.R2_BUCKET).upload(objectKey, body, {
    contentType: mimeType,
    cacheControl: "3600",
    upsert: false,
    metadata: { nexboardOfficeRevision: true },
  });
  if (result.error) throw result.error;
}

export async function putObjectStream(objectKey: string, body: AsyncIterable<Uint8Array>, mimeType: string, contentLength?: number) {
  const stream = Readable.from(body);
  if (storageProvider() === "r2") {
    await r2Client().send(new PutObjectCommand({
      Bucket: env.R2_BUCKET,
      Key: objectKey,
      Body: stream,
      ContentType: mimeType,
      ...(contentLength && contentLength > 0 ? { ContentLength: contentLength } : {}),
      Metadata: { "nexboard-streamed-import": "true" },
    }));
    return;
  }
  await ensureSupabaseBucket();
  const encodedKey = objectKey.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${encodeURIComponent(env.R2_BUCKET)}/${encodedKey}`, {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
      "Content-Type": mimeType,
      "x-upsert": "false",
      ...(contentLength && contentLength > 0 ? { "Content-Length": String(contentLength) } : {}),
    },
    body: stream,
    duplex: "half",
  } as unknown as RequestInit & { duplex: "half" });
  if (!response.ok) throw new Error(`Supabase Storage streamed upload failed (${response.status}).`);
}

export async function deleteObject(objectKey: string) {
  if (storageProvider() === "r2") {
    await r2Client().send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: objectKey }));
    return;
  }
  await ensureSupabaseBucket();
  const result = await supabaseAdmin.storage.from(env.R2_BUCKET).remove([objectKey]);
  if (result.error) throw result.error;
}
