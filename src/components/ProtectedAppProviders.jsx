import React, { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import { queryClientInstance } from "@/lib/query-client";
import UserNotRegisteredError from "@/components/UserNotRegisteredError";

function ProtectedGate({ children }) {
  const { isLoadingAuth, isLoadingPublicSettings, isAuthenticated, authError, navigateToLogin } = useAuth();
  const loading = isLoadingAuth || isLoadingPublicSettings;

  useEffect(() => {
    if (!loading && !isAuthenticated && !["user_not_registered", "account_suspended", "configuration_required", "backend_unavailable"].includes(authError?.type)) navigateToLogin();
  }, [authError?.type, isAuthenticated, loading, navigateToLogin]);

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-white">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }
  if (authError?.type === "user_not_registered") return <UserNotRegisteredError />;
  if (["account_suspended", "configuration_required", "backend_unavailable"].includes(authError?.type)) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <img src="/nexboard-logo-192.png" alt="" className="mx-auto mb-4 h-12 w-12 rounded-xl" />
          <h1 className="text-xl font-extrabold text-slate-900">
            {authError.type === "account_suspended" ? "Account unavailable" : "Unable to connect"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">{authError.message}</p>
          <div className="mt-6 flex justify-center gap-2">
            <button onClick={() => window.location.reload()} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Try again</button>
            <a href="mailto:support@nexboard.ca" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700">Contact support</a>
          </div>
        </div>
      </div>
    );
  }
  if (!isAuthenticated) return null;
  return children;
}

// Authentication, the Base44 SDK and React Query stay out of the public-site
// entry bundle. They are downloaded only when somebody opens the actual app.
export default function ProtectedAppProviders({ children }) {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <ProtectedGate>{children}</ProtectedGate>
      </QueryClientProvider>
    </AuthProvider>
  );
}
