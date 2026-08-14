import { useCallback, useEffect, useRef, useState } from "react";
import { backendConfig } from "@/api/backend/config";
import { getSupabase } from "@/api/backend/supabaseClient";

export function useBackendConnectivity(enabled = true) {
  const [browserOnline, setBrowserOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [apiReachable, setApiReachable] = useState(null);
  const [authenticated, setAuthenticated] = useState(null);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const checkingRef = useRef(null);

  const probe = useCallback(async () => {
    if (!enabled) return { browserOnline: true, apiReachable: true, authenticated: true };
    const online = typeof navigator === "undefined" || navigator.onLine;
    setBrowserOnline(online);
    const session = await getSupabase().auth.getSession().then(({ data }) => data.session).catch(() => null);
    setAuthenticated(Boolean(session));
    if (!online) { setApiReachable(false); setLastCheckedAt(Date.now()); return { browserOnline: false, apiReachable: false, authenticated: Boolean(session) }; }
    if (checkingRef.current) return checkingRef.current;
    checkingRef.current = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5_000);
      try {
        const response = await fetch(`${backendConfig.apiUrl}/v1/healthz`, { cache: "no-store", credentials: "include", signal: controller.signal, headers: { "X-Request-Id": crypto.randomUUID() } });
        const reachable = response.ok;
        setApiReachable(reachable);
        return { browserOnline: true, apiReachable: reachable, authenticated: Boolean(session) };
      } catch {
        setApiReachable(false);
        return { browserOnline: true, apiReachable: false, authenticated: Boolean(session) };
      } finally {
        clearTimeout(timeout);
        checkingRef.current = null;
        setLastCheckedAt(Date.now());
      }
    })();
    return checkingRef.current;
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onOnline = () => { setBrowserOnline(true); void probe(); };
    const onOffline = () => { setBrowserOnline(false); setApiReachable(false); };
    const onVisible = () => { if (!document.hidden) void probe(); };
    const unsubscribe = getSupabase().auth.onAuthStateChange((_event, session) => setAuthenticated(Boolean(session))).data.subscription;
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    void probe();
    const timer = setInterval(() => { if (!document.hidden) void probe(); }, 15_000);
    return () => {
      clearInterval(timer);
      unsubscribe.unsubscribe();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, probe]);

  const state = !browserOnline ? "browser_offline" : apiReachable === false ? "api_unreachable" : authenticated === false ? "auth_required" : apiReachable === true && authenticated === true ? "online" : "checking";
  return { state, browserOnline, apiReachable, authenticated, lastCheckedAt, probe };
}
