import { useCallback, useEffect, useRef, useState } from "react";
import { uploadUserAsset } from "@/lib/userAssets";
import { validateBatch, validateFile } from "@/lib/uploadLimits";
import { analyticsClient } from "@/api/backend/analyticsClient";

const MAX_CONCURRENT = 2;
const keyOf = (file) => `${file.name}:${file.size}:${file.lastModified}`;
const categoryOf = (file) => {
  const mime = String(file?.type || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  if (/\.(?:docx?|xlsx?|pptx?|csv|tsv)$/i.test(file?.name || "")) return "office";
  return "file";
};

/**
 * Durable-feeling upload queue.
 * Every selected file becomes a visible item immediately (before any network
 * work), invalid files fail instantly without costing an upload, the same file
 * can't be queued twice by repeated clicks, and at most two files transfer at
 * once so the connection isn't congested.
 */
/** @param {{email?: string, plan?: string, workspaceId?: string, projectId?: string, onUploaded?: (asset: any, file: File) => void}} options */
export default function useUploadQueue({ email, plan = "free", workspaceId, projectId, onUploaded }) {
  const [items, setItems] = useState([]);
  const itemsRef = useRef([]);
  const activeKeys = useRef(new Set());
  const running = useRef(0);
  const pending = useRef([]);
  useEffect(() => { itemsRef.current = items; }, [items]);

  const patch = useCallback((id, data) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...data } : item)));
  }, []);

  const runNext = useCallback(() => {
    if (running.current >= MAX_CONCURRENT) return;
    const job = pending.current.shift();
    if (!job) return;
    running.current += 1;
    const startedAt = performance.now();
    const category = categoryOf(job.file);
    void analyticsClient.capture("upload_started", { workspaceId, projectId, properties: { category, bytes: job.file.size } });

    uploadUserAsset(job.file, { email, plan, workspaceId, projectId, onStage: (stage, progress) => patch(job.id, { stage, ...(progress == null ? {} : { progress }) }) })
      .then(({ asset, error, upgradable, reused }) => {
        if (error) {
          patch(job.id, { stage: "failed", error, upgradable });
          void analyticsClient.capture("upload_failed", { workspaceId, projectId, properties: { category, stage: "transfer", reason_code: upgradable ? "limit" : "upload_error" } });
          return;
        }
        patch(job.id, { stage: "ready", progress: 1, reused: !!reused });
        void analyticsClient.capture("upload_completed", { workspaceId, projectId, properties: { category, bytes: job.file.size, reused: Boolean(reused), duration_ms: Math.round(performance.now() - startedAt) } });
        onUploaded?.(asset, job.file);
        // Successful items disappear on their own — failures stay for retry.
        setTimeout(() => setItems((prev) => prev.filter((item) => item.id !== job.id)), 1400);
      })
      .catch((error) => {
        console.error("Upload queue failed", error);
        patch(job.id, { stage: "failed", error: "Upload failed unexpectedly. Please retry." });
        void analyticsClient.capture("upload_failed", { workspaceId, projectId, properties: { category, stage: "transfer", reason_code: error?.code || "unexpected" } });
      })
      .finally(() => {
        activeKeys.current.delete(job.key);
        running.current -= 1;
        runNext();
      });
  }, [email, plan, workspaceId, projectId, onUploaded, patch]);

  const enqueue = useCallback((job) => {
    pending.current.push(job);
    runNext();
  }, [runNext]);

  const addFiles = useCallback((fileList, { accept = null } = {}) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const batch = validateBatch(files, plan);
    if (!batch.ok) {
      setItems((prev) => [
        { id: `batch_${Date.now()}`, name: `${files.length} files`, size: 0, stage: "failed", error: batch.reason, upgradable: batch.upgradable },
        ...prev,
      ]);
      return;
    }

    files.forEach((file) => {
      const key = keyOf(file);
      if (activeKeys.current.has(key)) return; // repeated clicks can't double-upload
      const id = `up_${key}_${Math.random().toString(36).slice(2, 7)}`;
      const item = { id, key, name: file.name, size: file.size, stage: "queued", progress: 0, file };

      const reject = (reason, upgradable) => setItems((prev) => [{ ...item, stage: "failed", error: reason, upgradable }, ...prev]);

      if (accept && !accept(file)) { reject(`“${file.name}” isn’t the right file type for this panel.`, false); return; }
      const check = validateFile(file, plan);
      if (!check.ok) { reject(check.reason, check.upgradable); return; }

      activeKeys.current.add(key);
      setItems((prev) => [item, ...prev]);
      enqueue({ id, key, file });
    });
  }, [plan, enqueue]);

  const retry = useCallback((id) => {
    const item = itemsRef.current.find((candidate) => candidate.id === id);
    if (item?.file && !activeKeys.current.has(item.key)) {
      activeKeys.current.add(item.key);
      enqueue({ id, key: item.key, file: item.file });
    }
    setItems((previous) => previous.map((candidate) => candidate.id === id ? { ...candidate, stage: "queued", progress: 0, error: "" } : candidate));
  }, [enqueue]);

  const dismiss = useCallback((id) => setItems((prev) => prev.filter((item) => item.id !== id)), []);

  return { items, addFiles, retry, dismiss, busy: items.some((i) => !["failed", "ready"].includes(i.stage)) };
}
