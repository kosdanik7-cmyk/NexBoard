import React, { useEffect, useId, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { officeClient } from "@/api/backend/officeClient";
import { backendConfig } from "@/api/backend/config";

const scriptPromises = new Map();

function loadOfficeApi(documentServerUrl) {
  const origin = String(documentServerUrl || "").replace(/\/$/, "");
  if (!origin) return Promise.reject(new Error("The office document server is not configured."));
  const officeWindow = /** @type {any} */ (window);
  if (officeWindow.DocsAPI) return Promise.resolve(officeWindow.DocsAPI);
  if (scriptPromises.has(origin)) return scriptPromises.get(origin);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${origin}/web-apps/apps/api/documents/api.js`;
    script.async = true;
    script.onload = () => officeWindow.DocsAPI ? resolve(officeWindow.DocsAPI) : reject(new Error("The office editor API did not initialise."));
    script.onerror = () => reject(new Error("The office editor service could not be reached."));
    document.head.appendChild(script);
  });
  scriptPromises.set(origin, promise);
  return promise;
}

export default function OfficeEditorHost({ assetId, mode = "edit", onStatusChange }) {
  const reactId = useId();
  const hostId = `office_editor_${reactId.replace(/[^a-z0-9_-]/gi, "")}`;
  const editorRef = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: "loading", message: "Opening secure editor…" });

  useEffect(() => {
    let cancelled = false;
    const publish = (status, message) => {
      if (cancelled) return;
      setState({ status, message });
      onStatusChange?.(status);
    };

    if (!assetId) {
      publish("unavailable", "This legacy object has no NexBoard asset yet. Re-upload the original file after the independent backend is connected.");
      return undefined;
    }
    if (backendConfig.provider !== "nexboard") {
      publish("unavailable", "Office editing is ready in this build, but the independent NexBoard API has not been connected to this deployment yet.");
      return undefined;
    }

    publish("loading", "Opening secure editor…");
    officeClient.session(assetId, mode)
      .then(async ({ documentServerUrl, config }) => {
        const DocsAPI = await loadOfficeApi(documentServerUrl);
        if (cancelled) return;
        editorRef.current?.destroyEditor?.();
        editorRef.current = new DocsAPI.DocEditor(hostId, {
          ...config,
          events: {
            onDocumentReady: () => publish("ready", "Saved automatically"),
            onDocumentStateChange: (event) => publish(event?.data ? "saving" : "saved", event?.data ? "Saving…" : "Saved"),
            onError: (event) => publish("error", event?.data?.errorDescription || "The office editor reported an error."),
          },
        });
      })
      .catch((error) => publish("error", error?.message || "The office editor is unavailable."));

    return () => {
      cancelled = true;
      editorRef.current?.destroyEditor?.();
      editorRef.current = null;
    };
  }, [assetId, attempt, hostId, mode, onStatusChange]);

  return (
    <div className="relative w-full h-full min-h-[240px] bg-slate-50">
      <div id={hostId} className="absolute inset-0" />
      {state.status !== "ready" && state.status !== "saved" && state.status !== "saving" && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-50 px-6 text-center">
          {state.status === "loading" ? <Loader2 className="h-6 w-6 animate-spin text-slate-500" /> : <RefreshCw className="h-5 w-5 text-slate-500" />}
          <p className="max-w-sm text-sm font-medium text-slate-700">{state.message}</p>
          {state.status === "error" && (
            <button type="button" onClick={() => setAttempt((value) => value + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
