import React, { useEffect, useRef, useState } from "react";
import { authClient } from "@/api/backend/authClient";
import { backendConfig } from "@/api/backend/config";

let googleScriptPromise;
function loadGoogleIdentityServices() {
  const currentGoogle = /** @type {any} */ (window).google;
  if (currentGoogle?.accounts?.id) return Promise.resolve(currentGoogle);
  if (googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    const script = /** @type {HTMLScriptElement} */ (existing || document.createElement("script"));
    script.addEventListener("load", () => {
      const googleApi = /** @type {any} */ (window).google;
      return googleApi?.accounts?.id ? resolve(googleApi) : reject(new Error("Google Identity Services did not initialise."));
    }, { once: true });
    script.addEventListener("error", () => reject(new Error("Google sign-in could not be loaded.")), { once: true });
    if (!existing) { script.src = "https://accounts.google.com/gsi/client"; script.async = true; script.defer = true; document.head.appendChild(script); }
  }).catch((error) => { googleScriptPromise = undefined; throw error; });
  return googleScriptPromise;
}

async function createNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const nonce = btoa(String.fromCharCode(...bytes));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  const hashedNonce = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { nonce, hashedNonce };
}

export default function GoogleIdentityButton({ destination, onBusy, onError }) {
  const containerRef = useRef(null);
  const [configured] = useState(() => Boolean(backendConfig.googleAuthClientId));

  useEffect(() => {
    if (!configured || !containerRef.current) return undefined;
    let active = true;
    let renderedContainer = containerRef.current;
    (async () => {
      try {
        const [google, noncePair] = await Promise.all([loadGoogleIdentityServices(), createNonce()]);
        if (!active || !renderedContainer) return;
        google.accounts.id.initialize({
          client_id: backendConfig.googleAuthClientId,
          nonce: noncePair.hashedNonce,
          auto_select: false,
          cancel_on_tap_outside: true,
          use_fedcm_for_prompt: true,
          callback: async (response) => {
            if (!response?.credential) { onError?.(new Error("Google did not return a sign-in credential.")); return; }
            onBusy?.(true);
            try {
              const result = await authClient.signInWithGoogleIdToken(response.credential, noncePair.nonce, destination);
              window.location.assign(result.destination || destination || "/Dashboard");
            } catch (error) { onBusy?.(false); onError?.(error); }
          },
        });
        renderedContainer.replaceChildren();
        google.accounts.id.renderButton(renderedContainer, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "rectangular", logo_alignment: "left", width: Math.min(400, Math.max(260, renderedContainer.clientWidth || 360)) });
      } catch (error) { if (active) onError?.(error); }
    })();
    return () => {
      active = false;
      renderedContainer = null;
      const googleApi = /** @type {any} */ (window).google;
      googleApi?.accounts?.id?.cancel?.();
    };
  }, [configured, destination, onBusy, onError]);

  if (!configured) return <button type="button" onClick={() => onError?.(new Error("Google sign-in needs to be enabled by the NexBoard owner. Email sign-in is available now."))} className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-violet-100" aria-label="Continue with Google"><span aria-hidden="true" className="font-black text-blue-600">G</span>Continue with Google</button>;
  return <div ref={containerRef} className="flex min-h-12 w-full items-center justify-center overflow-hidden" aria-label="Continue with Google" />;
}
