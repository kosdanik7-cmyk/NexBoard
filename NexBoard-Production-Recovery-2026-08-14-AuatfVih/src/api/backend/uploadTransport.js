import { backendConfig } from "./config";
import { getSupabase } from "./supabaseClient";

/**
 * Uploads to either an S3-compatible raw PUT target or a Supabase signed
 * multipart target. Keeping this in one place prevents authenticated canvas
 * uploads and public resume uploads from quietly using incompatible bodies.
 */
/** @param {File} file @param {{uploadUrl: string, provider?: string, uploadProtocol?: string, headers?: Record<string, string>}} target @param {{onProgress?: (progress: number) => void, signal?: AbortSignal}} options */
export async function uploadToSignedTarget(file, target, options = {}) {
  const { onProgress, signal } = options;
  const headers = { ...(target.headers || {}) };
  /** @type {File | FormData} */
  let body = file;

  if (target.uploadProtocol === "supabase-multipart") {
    body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);
    if (backendConfig.supabasePublishableKey) headers.apikey = backendConfig.supabasePublishableKey;
    try {
      const { data } = await getSupabase().auth.getSession();
      if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
    } catch {
      // Signed upload URLs are capabilities and remain valid for public forms.
    }
    // The browser must create the multipart boundary.
    delete headers["Content-Type"];
    delete headers["content-type"];
  } else if (!headers["Content-Type"] && !headers["content-type"]) {
    headers["Content-Type"] = file.type || "application/octet-stream";
  }

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", target.uploadUrl);
    Object.entries(headers).forEach(([name, value]) => xhr.setRequestHeader(name, String(value)));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.max(0, Math.min(1, event.loaded / event.total)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve();
        return;
      }
      let detail = "";
      try { detail = JSON.parse(xhr.responseText)?.message || JSON.parse(xhr.responseText)?.error || ""; } catch { detail = xhr.responseText?.slice(0, 180) || ""; }
      reject(new Error(`${target.provider === "supabase" ? "Storage" : "Upload"} rejected the file (${xhr.status})${detail ? `: ${detail}` : "."}`));
    };
    xhr.onerror = () => reject(new Error("The upload connection failed. Check your connection and retry."));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}
