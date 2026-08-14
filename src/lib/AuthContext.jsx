import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authClient, backendConfig } from "@/api/backend";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [appPublicSettings, setAppPublicSettings] = useState(null);

  const applyUser = useCallback((currentUser) => {
    const suspended = currentUser?.status === "suspended" || currentUser?.account_status === "suspended" || currentUser?.disabled === true;
    setUser(currentUser || null);
    setIsAuthenticated(Boolean(currentUser) && !suspended);
    setAuthError(suspended ? { type: "account_suspended", message: "This account has been suspended. Contact support if you believe this is a mistake." } : null);
  }, []);

  const checkUserAuth = useCallback(async () => {
    setIsLoadingAuth(true);
    try {
      const currentUser = await authClient.getUser();
      applyUser(currentUser);
      if (!currentUser) setAuthError({ type: "auth_required", message: "Please sign in to continue." });
    } catch (error) {
      applyUser(null);
      const status = error?.status || error?.response?.status;
      setAuthError(status === 401 || status === 403
        ? { type: "auth_required", message: "Please sign in to continue." }
        : { type: "backend_unavailable", message: error?.message || "The NexBoard backend is unavailable." });
    } finally { setIsLoadingAuth(false); }
  }, [applyUser]);

  const checkAppState = useCallback(async () => {
    setIsLoadingPublicSettings(true);
    setAuthError(null);
    if (!backendConfig.supabaseUrl || !backendConfig.supabasePublishableKey) {
      setAuthError({ type: "configuration_required", message: "The NexBoard authentication backend is not configured." });
      setIsLoadingAuth(false); setIsLoadingPublicSettings(false); return;
    }
    setAppPublicSettings({ provider: "nexboard", authentication: "supabase" });
    await checkUserAuth();
    setIsLoadingPublicSettings(false);
  }, [checkUserAuth]);

  useEffect(() => {
    void checkAppState();
    return authClient.onAuthStateChange(() => void checkUserAuth());
  }, [checkAppState, checkUserAuth]);

  const logout = async (shouldRedirect = true) => {
    await authClient.logout().catch(() => {});
    applyUser(null);
    if (shouldRedirect) window.location.assign("/auth");
  };

  const navigateToLogin = () => {
    const from = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.assign(`/auth?from=${encodeURIComponent(from)}`);
  };

  return <AuthContext.Provider value={{ user, isAuthenticated, isLoadingAuth, isLoadingPublicSettings, authError, appPublicSettings, logout, navigateToLogin, checkAppState }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
