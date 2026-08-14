import { query } from "../database/pool.js";
import { classifyStorageAsset } from "./classification.js";
import { reconcileStorageUsage } from "./entitlements.js";
import { listObjectKeys, readObjectMetadata, readObjectPrefix } from "./r2.js";

type ReconciliationDetails = {
  catalogue: "storage-v2";
  checkedAssets: number;
  repairedAssets: number;
  missingObjects: string[];
  orphanObjects: string[];
  sizeMismatches: number;
  listingComplete: boolean;
  checkedAt: string;
};

const remoteMissing = (error: unknown) => {
  const status = Number((error as { $metadata?: { httpStatusCode?: number }; statusCode?: number })?.$metadata?.httpStatusCode
    || (error as { statusCode?: number })?.statusCode || 0);
  const message = error instanceof Error ? error.message : String(error);
  return status === 404 || /not found|does not exist|object info failed/i.test(message);
};

/**
 * Repairs authoritative asset metadata against the object store. Remote calls
 * are kept outside database transactions so one slow object cannot hold locks.
 */
export async function reconcileWorkspaceStorage(workspaceId: string) {
  const details: ReconciliationDetails = {
    catalogue: "storage-v2", checkedAssets: 0, repairedAssets: 0,
    missingObjects: [], orphanObjects: [], sizeMismatches: 0,
    listingComplete: true, checkedAt: new Date().toISOString(),
  };

  await query(`insert into storage_usage(workspace_id,reconciliation_status,reconciliation_details)
    values($1,'running',$2::jsonb) on conflict(workspace_id) do update set reconciliation_status='running',
    reconciliation_details=excluded.reconciliation_details,updated_at=now()`, [workspaceId, JSON.stringify(details)]);

  let afterId = "00000000-0000-0000-0000-000000000000";
  try {
    while (true) {
      const page = await query<{
        id: string; object_key: string; size_bytes: string; mime_type: string; original_name: string;
        metadata: Record<string, unknown>; storage_category: string | null; counts_toward_quota: boolean;
      }>(`select id,object_key,size_bytes::text,mime_type,original_name,metadata,storage_category,counts_toward_quota
          from assets where workspace_id=$1 and deleted_at is null and id>$2 order by id limit 100`, [workspaceId, afterId]);
      if (!page.rowCount) break;
      for (const asset of page.rows) {
        afterId = asset.id;
        details.checkedAssets += 1;
        try {
          const metadata = await readObjectMetadata(asset.object_key);
          const actualSize = Number(metadata.ContentLength || 0);
          const signature = await readObjectPrefix(asset.object_key, 32).catch(() => Buffer.alloc(0));
          const classification = classifyStorageAsset({
            mimeType: String(metadata.ContentType || asset.mime_type || ""), originalName: asset.original_name,
            signature, metadata: asset.metadata,
          });
          const sizeChanged = actualSize > 0 && actualSize !== Number(asset.size_bytes || 0);
          const classificationChanged = classification.category !== asset.storage_category
            || classification.countsTowardQuota !== asset.counts_toward_quota
            || classification.verifiedMimeType !== asset.mime_type;
          if (sizeChanged) details.sizeMismatches += 1;
          if (sizeChanged || classificationChanged) {
            await query(`update assets set size_bytes=case when $2>0 then $2 else size_bytes end,
              mime_type=$3,storage_category=$4,counts_toward_quota=$5,
              metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('classificationReason',$6,'reconciledAt',now()),updated_at=now()
              where id=$1 and workspace_id=$7`, [asset.id, actualSize, classification.verifiedMimeType,
              classification.category, classification.countsTowardQuota, classification.reason, workspaceId]);
            details.repairedAssets += 1;
          }
        } catch (error) {
          if (!remoteMissing(error)) throw error;
          if (details.missingObjects.length < 100) details.missingObjects.push(asset.id);
        }
      }
    }

    let cursor: string | undefined;
    let listed = 0;
    do {
      const page = await listObjectKeys(`workspaces/${workspaceId}/uploads`, cursor, 500);
      listed += page.keys.length;
      if (page.keys.length) {
        const known = await query<{ object_key: string }>(`select object_key from assets where workspace_id=$1 and object_key=any($2::text[])`, [workspaceId, page.keys.map((item) => item.key)]);
        const knownKeys = new Set(known.rows.map((item) => item.object_key));
        for (const item of page.keys) if (!knownKeys.has(item.key) && details.orphanObjects.length < 100) details.orphanObjects.push(item.key);
      }
      cursor = page.cursor || undefined;
      if (listed >= 25_000 && cursor) { details.listingComplete = false; break; }
    } while (cursor);

    await reconcileStorageUsage(workspaceId);
    await query(`update storage_usage set reconciliation_status=$2,reconciliation_details=$3::jsonb,reconciled_at=now(),updated_at=now() where workspace_id=$1`, [
      workspaceId, details.missingObjects.length || details.orphanObjects.length || !details.listingComplete ? "attention" : "complete", JSON.stringify(details),
    ]);
    return details;
  } catch (error) {
    await query(`update storage_usage set reconciliation_status='failed',reconciliation_details=$2::jsonb,updated_at=now() where workspace_id=$1`, [
      workspaceId, JSON.stringify({ ...details, error: error instanceof Error ? error.message.slice(0, 500) : "Storage reconciliation failed." }),
    ]).catch(() => {});
    throw error;
  }
}
