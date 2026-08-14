import { useEffect, useRef, useCallback, useState } from "react";
import { canvasChecksum, makeCanvasEnvelope, mergeCanvasEnvelopes } from "./canvasSync";

const DB_NAME = "nexboard_offline";
const DB_VERSION = 2;
const STORE = "canvas_drafts";

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "projectId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function runStore(mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    if (request) {
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    } else {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    }
  }).finally(() => db.close());
}

async function putDraft(record) {
  return runStore("readwrite", (store) => { store.put(record); });
}

export async function getDraft(projectId) {
  return runStore("readonly", (store) => store.get(projectId));
}

async function clearDraft(projectId) {
  return runStore("readwrite", (store) => { store.delete(projectId); });
}

export function draftEnvelope(draft) {
  if (!draft) return null;
  if (draft.envelope) return draft.envelope;
  return makeCanvasEnvelope({ objects: draft.objects || [], revision: draft.revision || 0, savedAt: draft.savedAt || 0 });
}

/** Local-first persistence with one durable, compacted board snapshot per project. */
export function useCanvasOfflineSync({ projectId, objects, revision = 0, tombstones = {}, onSync, onRecover, enabled = true }) {
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastCloudSaveAt, setLastCloudSaveAt] = useState(null);
  const [reconnectNotice, setReconnectNotice] = useState(null);

  const debounceRef = useRef(null);
  const objectsRef = useRef(objects);
  const revisionRef = useRef(revision);
  const tombstonesRef = useRef(tombstones);
  const dirtyRef = useRef(false);
  const syncingRef = useRef(false);
  const retryTimerRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const onSyncRef = useRef(onSync);
  const onRecoverRef = useRef(onRecover);
  const initializedProjectRef = useRef(null);
  const wasOfflineRef = useRef(typeof navigator !== "undefined" && !navigator.onLine);

  useEffect(() => { objectsRef.current = objects; }, [objects]);
  useEffect(() => { revisionRef.current = revision; }, [revision]);
  useEffect(() => { tombstonesRef.current = tombstones; }, [tombstones]);
  useEffect(() => { onSyncRef.current = onSync; }, [onSync]);
  useEffect(() => { onRecoverRef.current = onRecover; }, [onRecover]);

  const writeDraft = useCallback(async (objs = objectsRef.current) => {
    if (!projectId) return;
    const envelope = makeCanvasEnvelope({ objects: objs, tombstones: tombstonesRef.current, revision: revisionRef.current });
    await putDraft({ projectId, envelope, checksum: envelope.checksum, savedAt: Date.now(), dirty: true, failureCount: 0 }).catch(() => {});
  }, [projectId]);

  useEffect(() => {
    if (!projectId || !enabled || initializedProjectRef.current !== projectId) return;
    dirtyRef.current = true;
    setHasPendingSync(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => writeDraft(), 180);
    return () => clearTimeout(debounceRef.current);
  }, [objects, projectId, writeDraft, enabled]);

  useEffect(() => {
    if (!projectId || !enabled) return undefined;
    const flush = () => { if (dirtyRef.current) writeDraft(); };
    const onVisibility = () => { if (document.hidden) flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [projectId, writeDraft, enabled]);

  const syncPendingDraft = useCallback(async (attempt = 0) => {
    if (!projectId || syncingRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return { status: "saved_locally" };
    const draft = await getDraft(projectId).catch(() => null);
    if (!draft?.dirty) { setHasPendingSync(false); return { status: "cloud_saved", empty: true }; }
    syncingRef.current = true;
    setIsSyncing(true);
    let result;
    try {
      result = await onSyncRef.current?.(draftEnvelope(draft).objects, false, true, draftEnvelope(draft));
      if (result?.status !== "cloud_saved") {
        const syncError = result?.error || new Error(result?.status || "Sync was not acknowledged");
        if (result?.retryAfterMs) syncError.retryAfterMs = result.retryAfterMs;
        throw syncError;
      }
      if (wasOfflineRef.current) {
        const count = Math.max(1, Number(result.operationCount) || 1);
        setReconnectNotice({ count, at: Date.now() });
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = setTimeout(() => setReconnectNotice(null), 3200);
        wasOfflineRef.current = false;
      }
      return result;
    } catch (error) {
      const status = Number(error?.response?.status || error?.status || 0);
      const retryable = !status || status === 408 || status === 429 || status >= 500;
      if (retryable && attempt < 5) {
        clearTimeout(retryTimerRef.current);
        const retryAfterHeader = Number(error?.response?.headers?.["retry-after"] || error?.response?.headers?.get?.("retry-after") || 0) * 1000;
        const delay = Math.max(Number(error?.retryAfterMs || 0), retryAfterHeader, Math.min(60000, 2000 * 2 ** attempt));
        retryTimerRef.current = setTimeout(() => syncPendingDraft(attempt + 1), delay);
      }
      return { status: typeof navigator !== "undefined" && !navigator.onLine ? "saved_locally" : "failed", error };
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [projectId]);

  const markCloudSaved = useCallback(async (confirmed) => {
    if (!projectId) return;
    const confirmedChecksum = typeof confirmed === "string"
      ? confirmed
      : canvasChecksum(confirmed || [], tombstonesRef.current);
    const currentChecksum = canvasChecksum(objectsRef.current, tombstonesRef.current);
    setLastCloudSaveAt(Date.now());
    if (confirmedChecksum !== currentChecksum) {
      dirtyRef.current = true;
      setHasPendingSync(true);
      await writeDraft();
      return;
    }
    dirtyRef.current = false;
    setHasPendingSync(false);
    await clearDraft(projectId).catch(() => {});
  }, [projectId, writeDraft]);

  useEffect(() => {
    const goOnline = () => { setIsOnline(true); syncPendingDraft(); };
    const goOffline = () => { wasOfflineRef.current = true; setIsOnline(false); };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      clearTimeout(retryTimerRef.current);
      clearTimeout(noticeTimerRef.current);
    };
  }, [syncPendingDraft]);

  useEffect(() => {
    if (!projectId || !enabled) return undefined;
    let cancelled = false;
    getDraft(projectId).then((draft) => {
      if (cancelled) return;
      initializedProjectRef.current = projectId;
      if (!draft?.dirty) return;
      const local = draftEnvelope(draft);
      const current = makeCanvasEnvelope({ objects: objectsRef.current, tombstones: tombstonesRef.current, revision: revisionRef.current });
      const merged = mergeCanvasEnvelopes(local, current);
      setHasPendingSync(true);
      dirtyRef.current = true;
      objectsRef.current = merged.objects;
      onRecoverRef.current?.(merged.objects, merged);
      if (typeof navigator === "undefined" || navigator.onLine) syncPendingDraft();
    }).catch(() => { if (!cancelled) initializedProjectRef.current = projectId; });
    return () => { cancelled = true; };
  }, [projectId, syncPendingDraft, enabled]);

  return { isOnline, hasPendingSync, isSyncing, lastCloudSaveAt, reconnectNotice, syncPendingDraft, markCloudSaved };
}
