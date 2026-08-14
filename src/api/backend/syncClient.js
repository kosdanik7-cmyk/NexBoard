import { applyCanvasOperations } from "@/lib/operationSync";
import { backendRequest } from "./httpClient";
import { projectClient } from "./projectClient";
import { diffCanvasDrafts } from "@/lib/canvasOperationDiff";
import { canvasOperationSchema } from "@nexboard/contracts";

const DB_NAME = "nexboard-independent-sync";
const DB_VERSION = 2;
const STORE_OPERATIONS = "operations";
const STORE_META = "projects";
const ACTIVE_STATUSES = ["pending", "waiting", "sending", "failed", "conflict", "rejected", "quarantined"];
const SENDABLE_STATUSES = ["pending", "waiting", "sending", "failed"];
const RECOVERY_STATUSES = ["conflict", "rejected", "quarantined"];
const activeFlushes = new Map();
let tabClientId;

const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("nexboard-independent-sync-v1") : null;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_OPERATIONS)) {
        const store = db.createObjectStore(STORE_OPERATIONS, { keyPath: "operationId" });
        store.createIndex("projectSequence", ["projectId", "clientSequence"], { unique: false });
        store.createIndex("projectStatus", ["projectId", "status"], { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: "projectId" });
      if (db.objectStoreNames.contains(STORE_OPERATIONS)) {
        const store = request.transaction.objectStore(STORE_OPERATIONS);
        const cursorRequest = store.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const record = cursor.value;
          const validation = validateWireOperation(record);
          if (!validation.success || record.status === "rejected") {
            const issue = validation.success ? null : validation.error.issues[0];
            cursor.update({
              ...record,
              status: "quarantined",
              quarantine: record.quarantine || {
                code: record.status === "rejected" ? record.conflict?.code || "SERVER_REJECTED" : "LOCAL_CONTRACT_INVALID",
                message: record.status === "rejected" ? record.conflict?.message || record.lastError || "The server rejected this operation." : issue?.message || "This saved operation needs repair.",
                path: issue?.path || [],
                quarantinedAt: Date.now(),
              },
            });
          }
          cursor.continue();
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}

function transactionComplete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted."));
  });
}

async function transaction(storeName, mode, work) {
  const db = await openDatabase();
  try {
    const tx = db.transaction(storeName, mode);
    const result = work(tx.objectStore(storeName), tx);
    await transactionComplete(tx);
    return await result;
  } finally { db.close(); }
}

function persistenceError(error) {
  const quota = error?.name === "QuotaExceededError" || error?.code === 22;
  const wrapped = new Error(quota
    ? "Your browser has no space left for offline changes. Keep this tab open, reconnect, and export a recovery package if saving still fails."
    : "NexBoard could not persist this change locally. Keep this tab open and retry.");
  wrapped.name = quota ? "OfflineQuotaError" : "OfflinePersistenceError";
  wrapped.cause = error;
  return wrapped;
}

export function getIndependentClientId() {
  // sessionStorage is copied when a browser tab is duplicated. A module-scoped
  // UUID is generated for every page instance, so duplicated tabs cannot share
  // a client sequence namespace.
  if (!tabClientId) tabClientId = crypto.randomUUID();
  return tabClientId;
}

// Pure helper retained for diagnostics and tests. Persisted operations always
// receive their authoritative sequence inside the IndexedDB transaction below.
export function diffCanvasOperations(projectId, previousObjects, nextObjects, baseRevision) {
  const clientId = getIndependentClientId();
  return diffCanvasDrafts(previousObjects, nextObjects).map((draft, index) => ({
    ...draft, operationId: crypto.randomUUID(), projectId, clientId, clientSequence: index + 1,
    baseRevision, localTimestamp: new Date().toISOString(), status: "pending", retryCount: 0, createdAt: Date.now(),
  }));
}

async function allocateAndStore(projectId, drafts, baseRevision) {
  if (!drafts.length) return [];
  const db = await openDatabase();
  const clientId = getIndependentClientId();
  try {
    const tx = db.transaction([STORE_OPERATIONS, STORE_META], "readwrite", { durability: "strict" });
    const operationStore = tx.objectStore(STORE_OPERATIONS);
    const metaStore = tx.objectStore(STORE_META);
    const complete = transactionComplete(tx);
    const operations = await new Promise((resolve, reject) => {
      const request = metaStore.get(projectId);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const current = request.result || { projectId, revision: Number(baseRevision) || 0, nextSequences: {}, dirtyObjectIds: [] };
        const nextSequences = { ...(current.nextSequences || {}) };
        let sequence = Number(nextSequences[clientId] || 0);
        const now = Date.now();
        const records = drafts.map((draft) => ({
          ...draft,
          operationId: crypto.randomUUID(), projectId, clientId, clientSequence: ++sequence,
          baseRevision: Number(baseRevision) || 0, localTimestamp: new Date().toISOString(),
          status: "pending", retryCount: 0, createdAt: now,
        }));
        records.forEach((record) => operationStore.add(record));
        nextSequences[clientId] = sequence;
        metaStore.put({
          ...current,
          projectId,
          revision: Number(baseRevision) || Number(current.revision) || 0,
          nextSequences,
          dirtyObjectIds: [...new Set([...(current.dirtyObjectIds || []), ...records.map((record) => record.objectId)])],
          updatedAt: now,
        });
        resolve(records);
      };
    });
    await complete;
    syncChannel?.postMessage({ type: "queued", projectId, clientId, count: operations.length });
    return operations;
  } catch (error) { throw persistenceError(error); }
  finally { db.close(); }
}

function validateWireOperation(operation) {
  return canvasOperationSchema.safeParse(wireOperation(operation || {}));
}

function validOperation(operation) {
  return validateWireOperation(operation).success;
}

async function getProjectOperationRecords(projectId, statuses = ACTIVE_STATUSES) {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_OPERATIONS, "readonly");
    const complete = transactionComplete(tx);
    const index = tx.objectStore(STORE_OPERATIONS).index("projectStatus");
    const rows = (await Promise.all(statuses.map((status) => requestResult(index.getAll(IDBKeyRange.only([projectId, status])))))).flat();
    await complete;
    const valid = rows.filter(validOperation).sort((a, b) => a.createdAt - b.createdAt || a.clientSequence - b.clientSequence);
    const corrupt = rows.filter((operation) => !validOperation(operation) && operation.status !== "quarantined");
    const quarantined = rows.filter((operation) => operation.status === "quarantined");
    return { valid, corrupt, quarantined };
  } finally { db.close(); }
}

async function getProjectOperations(projectId, statuses = ACTIVE_STATUSES) {
  return (await getProjectOperationRecords(projectId, statuses)).valid;
}

async function updateOperation(operationId, patch) {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_OPERATIONS, "readwrite");
    const complete = transactionComplete(tx);
    const store = tx.objectStore(STORE_OPERATIONS);
    const current = await requestResult(store.get(operationId));
    if (current) store.put({ ...current, ...patch });
    await complete;
  } finally { db.close(); }
}

async function setMeta(projectId, patch) {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_META, "readwrite");
    const complete = transactionComplete(tx);
    const store = tx.objectStore(STORE_META);
    const current = await requestResult(store.get(projectId));
    store.put({ projectId, revision: 0, nextSequences: {}, dirtyObjectIds: [], ...current, ...patch, updatedAt: Date.now() });
    await complete;
  } catch (error) { throw persistenceError(error); }
  finally { db.close(); }
}

export async function getSyncMeta(projectId) {
  return transaction(STORE_META, "readonly", (store) => requestResult(store.get(projectId)));
}

function wireOperation(operation) {
  const { status: _status, retryCount: _retryCount, createdAt: _createdAt, confirmedAt: _confirmedAt, resultRevision: _resultRevision, lastError: _lastError, lastStatus: _lastStatus, conflict: _conflict, quarantine: _quarantine, ...wire } = operation;
  return wire;
}

function recoveryIssue(operation) {
  const details = operation.quarantine || operation.conflict || {};
  return {
    operationId: operation.operationId,
    objectId: operation.objectId || null,
    operationType: operation.operationType || "unknown",
    toolType: operation.payload?.object?.type || operation.payload?.patch?.type || null,
    status: operation.status,
    code: details.code || (operation.status === "conflict" ? "SYNC_CONFLICT" : "SYNC_OPERATION_QUARANTINED"),
    message: details.message || operation.lastError || "This change needs attention before it can sync.",
    path: Array.isArray(details.path) ? details.path : [],
    quarantinedAt: details.quarantinedAt || operation.updatedAt || operation.createdAt || Date.now(),
  };
}

export const syncClient = {
  diffCanvasOperations,
  async recover(projectId) {
    const [meta, records] = await Promise.all([getSyncMeta(projectId), getProjectOperationRecords(projectId, ACTIVE_STATUSES)]);
    const localObjects = meta?.confirmedObjects?.length ? applyCanvasOperations(meta.confirmedObjects, records.valid) : [];
    const pending = records.valid.filter((operation) => SENDABLE_STATUSES.includes(operation.status));
    const issues = [...records.valid.filter((operation) => RECOVERY_STATUSES.includes(operation.status) && operation.status !== "quarantined"), ...records.quarantined].map(recoveryIssue);
    return { meta: { ...meta, localObjects }, pending, issues, corruption: records.corrupt };
  },
  async queueCanvas(projectId, previousObjects, nextObjects, baseRevision) {
    const drafts = diffCanvasDrafts(previousObjects, nextObjects);
    return allocateAndStore(projectId, drafts, baseRevision);
  },
  async pendingCount(projectId) { return (await getProjectOperations(projectId, SENDABLE_STATUSES)).length; },
  async getRecoveryIssues(projectId) {
    const records = await getProjectOperationRecords(projectId, RECOVERY_STATUSES);
    return [...records.valid.filter((operation) => operation.status !== "quarantined"), ...records.quarantined].map(recoveryIssue).sort((a, b) => b.quarantinedAt - a.quarantinedAt);
  },
  async retryQuarantined(projectId, operationId) {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_OPERATIONS, "readwrite");
      const complete = transactionComplete(tx);
      const store = tx.objectStore(STORE_OPERATIONS);
      const current = await requestResult(store.get(operationId));
      if (!current || current.projectId !== projectId || !RECOVERY_STATUSES.includes(current.status)) throw new Error("This recovery operation is no longer available.");
      const validation = validateWireOperation(current);
      if (!validation.success) {
        const issue = validation.error.issues[0];
        throw new Error(`${issue?.message || "The operation is still invalid"}${issue?.path?.length ? ` (${issue.path.join(".")})` : ""}.`);
      }
      store.put({ ...current, status: "pending", retryCount: 0, lastError: null, lastStatus: null, conflict: null, quarantine: null, updatedAt: Date.now() });
      await complete;
      syncChannel?.postMessage({ type: "queued", projectId, clientId: getIndependentClientId(), count: 1 });
      return true;
    } finally { db.close(); }
  },
  async flush(projectId, options = {}) {
    const connectionState = () => options.getConnectionState?.() || options.connectionState || "online";
    const apiReachable = () => connectionState() === "online";
    const existing = activeFlushes.get(projectId);
    if (existing) {
      const result = await existing;
      const queued = await getProjectOperations(projectId, SENDABLE_STATUSES);
      if (queued.length && apiReachable()) {
        if (activeFlushes.get(projectId) === existing) activeFlushes.delete(projectId);
        return this.flush(projectId, options);
      }
      return result;
    }
    const run = (async () => {
      const { onRemoteOperations, onRemoteSnapshot, onConflict, onStatus } = options;
      if (!apiReachable()) { onStatus?.("offline"); return { status: "saved_locally", pending: await this.pendingCount(projectId), connectionState: connectionState() }; }
      onStatus?.("synchronising");
      const meta = await getSyncMeta(projectId) || { revision: 0 };
      let cursor = Number(meta.revision) || 0;
      let revision = cursor;
      while (true) {
        const remote = await projectClient.operationsSince(projectId, cursor);
        if (remote.historyGap) {
          const local = await getProjectOperations(projectId, SENDABLE_STATUSES);
          if (!onRemoteSnapshot) throw new Error("Sync history was compacted and this client cannot safely restore the current snapshot.");
          await onRemoteSnapshot(remote.snapshot || [], remote.revision, local);
          await Promise.all(local.map((operation) => updateOperation(operation.operationId, { baseRevision: remote.revision, status: operation.status === "sending" ? "waiting" : operation.status })));
          await setMeta(projectId, { revision: remote.revision, confirmedObjects: remote.snapshot || [] });
          cursor = remote.revision;
          revision = remote.revision;
          break;
        }
        if (remote.operations?.length) await onRemoteOperations?.(remote.operations, remote.throughRevision);
        cursor = Number(remote.throughRevision ?? remote.revision);
        revision = Number(remote.revision);
        if (!remote.hasMore) break;
      }
      const acknowledgements = [];
      let batch = [];
      try {
        while (apiReachable()) {
          batch = (await getProjectOperations(projectId, SENDABLE_STATUSES)).slice(0, 250);
          if (!batch.length) break;
          await Promise.all(batch.map((operation) => updateOperation(operation.operationId, { status: "sending" })));
          let result;
          for (let attempt = 0; ; attempt += 1) {
            try {
              result = await backendRequest(`/v1/projects/${encodeURIComponent(projectId)}/operations`, { method: "POST", body: JSON.stringify({ operations: batch.map(wireOperation) }) });
              break;
            } catch (error) {
              const status = Number(error?.status || 0);
              const retryable = !status || status === 408 || status === 429 || status >= 500;
              if (!apiReachable() || !retryable || attempt >= 3) throw error;
              const delay = Math.max(Number(error?.retryAfterMs) || 0, 350 * (2 ** attempt) + Math.random() * 150);
              await new Promise((resolve) => setTimeout(resolve, Math.min(delay, 15_000)));
            }
          }
          revision = result.revision;
          acknowledgements.push(...result.acknowledgements);
          for (const acknowledgement of result.acknowledgements) {
            if (["conflict", "rejected", "dependency_rejected"].includes(acknowledgement.status)) {
              const rejected = acknowledgement.status === "rejected" || acknowledgement.status === "dependency_rejected";
              const details = acknowledgement.rejection || acknowledgement.conflict || {};
              await updateOperation(acknowledgement.operationId, rejected
                ? { status: "quarantined", quarantine: { ...details, quarantinedAt: Date.now() }, lastError: details.message || "The server rejected this operation.", lastStatus: 400 }
                : { status: "conflict", conflict: details });
              onConflict?.(acknowledgement);
            } else await updateOperation(acknowledgement.operationId, { status: "confirmed", confirmedAt: Date.now(), resultRevision: acknowledgement.resultRevision });
          }
          await setMeta(projectId, { revision });
        }
        await this.pruneConfirmed(projectId);
        const remaining = await this.pendingCount(projectId);
        const hasConflict = (await this.getRecoveryIssues(projectId)).length > 0;
        const status = hasConflict ? "conflict" : remaining ? "waiting" : apiReachable() ? "cloud_saved" : "saved_locally";
        onStatus?.(hasConflict ? "conflict" : remaining ? "waiting" : apiReachable() ? "saved" : "offline");
        return { status, revision, pending: remaining, acknowledgements };
      } catch (error) {
        const httpStatus = Number(error?.status || 0);
        const revisionRace = httpStatus === 409 && ["REVISION_AHEAD", "SYNC_REVISION_AHEAD", "PROJECT_REVISION_CHANGED"].includes(String(error?.code || ""));
        const permanent = [400, 403, 422].includes(httpStatus) || (httpStatus === 409 && !revisionRace);
        await Promise.all(batch.map((operation) => updateOperation(operation.operationId, permanent
          ? { status: "quarantined", quarantine: { code: error?.code || "OPERATION_BATCH_REJECTED", message: error?.message || "The server rejected this operation batch.", quarantinedAt: Date.now() }, retryCount: (operation.retryCount || 0) + 1, lastError: error.message, lastStatus: httpStatus }
          : { status: "waiting", retryCount: (operation.retryCount || 0) + 1, lastError: error.message, lastStatus: httpStatus || null })));
        const savedLocally = !permanent;
        onStatus?.(permanent ? "conflict" : "offline");
        return { status: permanent ? "conflict" : "saved_locally", error, revision, pending: await this.pendingCount(projectId), connectionState: connectionState() };
      }
    })();
    activeFlushes.set(projectId, run);
    try { return await run; }
    finally { if (activeFlushes.get(projectId) === run) activeFlushes.delete(projectId); }
  },
  async setConfirmedState(projectId, revision, objects) {
    await setMeta(projectId, { revision, confirmedObjects: objects, dirtyObjectIds: [] });
  },
  async pruneConfirmed(projectId, olderThan = Date.now() - 24 * 60 * 60 * 1000) {
    const confirmed = await getProjectOperations(projectId, ["confirmed"]);
    const expired = confirmed.filter((operation) => Number(operation.confirmedAt) < olderThan);
    if (!expired.length) return 0;
    await transaction(STORE_OPERATIONS, "readwrite", (store) => expired.forEach((operation) => store.delete(operation.operationId)));
    return expired.length;
  },
  async exportRecovery(projectId) {
    const [meta, records] = await Promise.all([getSyncMeta(projectId), getProjectOperationRecords(projectId, ACTIVE_STATUSES)]);
    const payload = { format: "nexboard-recovery", version: 2, exportedAt: new Date().toISOString(), projectId, revision: Number(meta?.revision) || 0, operations: records.valid, quarantinedOperations: records.quarantined, corruptRecords: records.corrupt };
    return { filename: `nexboard-${projectId}-${Date.now()}.nexboard-recovery`, blob: new Blob([JSON.stringify(payload, null, 2)], { type: "application/vnd.nexboard.recovery+json" }) };
  },
  async importRecovery(source, expectedProjectId) {
    const text = typeof source === "string" ? source : await source.text();
    const payload = JSON.parse(text);
    if (payload?.format !== "nexboard-recovery" || ![1, 2].includes(payload?.version) || payload?.projectId !== expectedProjectId || !Array.isArray(payload.operations) || payload.operations.length > 10_000) throw new Error("This is not a valid recovery package for the current project.");
    const drafts = payload.operations.filter(validOperation).map(({ operationType, objectId, payload: operationPayload }) => ({ operationType, objectId, payload: operationPayload }));
    if (!drafts.length) throw new Error("The recovery package contains no valid operations.");
    return allocateAndStore(expectedProjectId, drafts, Number(payload.revision) || 0);
  },
};
