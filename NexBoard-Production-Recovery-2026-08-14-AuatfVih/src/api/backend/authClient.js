import { backendConfig } from "./config";
import { backendRequest } from "./httpClient";
import { getSupabase } from "./supabaseClient";

const AUTH_DESTINATION_KEY = "nexboard_auth_destination";
const destinationUrl = (path = "/auth/callback") => `${window.location.origin}${path}`;
const safeDestination = (destination) => destination?.startsWith("/") && !destination.startsWith("//") && !destination.toLowerCase().startsWith("/auth") ? destination : "/Dashboard";
let googleProviderCheck;

async function requireGoogleProvider() {
  if (!googleProviderCheck) {
    googleProviderCheck = fetch(`${backendConfig.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: backendConfig.supabasePublishableKey },
      cache: "no-store",
    }).then(async (response) => {
      if (!response.ok) throw new Error("Google sign-in could not verify the authentication service. Please try again.");
      const settings = await response.json();
      if (settings?.external?.google !== true) throw new Error("Google sign-in needs to be enabled by the NexBoard owner. Email sign-in is available now.");
      return true;
    }).catch((error) => {
      googleProviderCheck = undefined;
      throw error;
    });
  }
  return googleProviderCheck;
}
const frontendProfile = (profile, authUser) => ({
  ...profile,
  email: profile?.email || authUser?.email || "",
  full_name: profile?.full_name || authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || "",
  profile_color: profile?.profile_colour || "#7c3aed",
  profile_picture: authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture || "",
});

export const authClient = {
  // Authentication has completed its independent cutover. Keep this true so
  // an omitted or stale provider flag can never route credentials to the
  // retired authentication service.
  isIndependent: () => true,
  async getSession() {
    return (await getSupabase().auth.getSession()).data.session;
  },
  async getUser() {
    const session = await this.getSession();
    if (!session) return null;
    try {
      return (await backendRequest("/v1/me")).user;
    } catch (apiError) {
      // Authentication remains usable during a transient API cold start. RLS
      // still limits this query to the signed-in user's own profile.
      const { data, error } = await getSupabase().from("profiles").select("id,email,full_name,avatar_asset_id,profile_colour,status,created_at,updated_at,last_seen_at,onboarding_completed,default_workspace_id,migration_status").eq("id", session.user.id).single();
      if (error) throw apiError;
      return frontendProfile(data, session.user);
    }
  },
  async signInWithPassword(email, password) {
    const { data, error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async signUp(email, password, fullName = "", destination = "/Dashboard") {
    sessionStorage.setItem(AUTH_DESTINATION_KEY, safeDestination(destination));
    const { data, error } = await getSupabase().auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: destinationUrl("/auth/confirm") } });
    if (error) throw error;
    return data;
  },
  async verifyOtp(email, token) {
    const { data, error } = await getSupabase().auth.verifyOtp({ email, token, type: "signup" });
    if (error) throw error;
    return data;
  },
  async resendOtp(email) {
    const { error } = await getSupabase().auth.resend({ email, type: "signup", options: { emailRedirectTo: destinationUrl("/auth/confirm") } });
    if (error) throw error;
  },
  async signInWithGoogle(destination = "/Dashboard") {
    throw new Error(`Google Identity Services must provide an ID token before continuing to ${safeDestination(destination)}.`);
  },
  async signInWithGoogleIdToken(token, nonce, destination = "/Dashboard") {
    await requireGoogleProvider();
    const safe = safeDestination(destination);
    sessionStorage.setItem(AUTH_DESTINATION_KEY, safe);
    const { data, error } = await getSupabase().auth.signInWithIdToken({ provider: "google", token, nonce });
    if (error) throw error;
    if (!data.session) throw new Error("Google did not return a valid NexBoard session. Please try again.");
    sessionStorage.removeItem(AUTH_DESTINATION_KEY);
    return { ...data, destination: safe };
  },
  async completeOAuthCallback(code) {
    let session = await this.getSession();
    if (!session && code) {
      const { data, error } = await getSupabase().auth.exchangeCodeForSession(code);
      if (error) throw error;
      session = data.session;
    }
    if (!session) throw new Error("Google did not return a valid NexBoard session. Please try signing in again.");
    const destination = safeDestination(sessionStorage.getItem(AUTH_DESTINATION_KEY));
    sessionStorage.removeItem(AUTH_DESTINATION_KEY);
    return { session, destination };
  },
  async requestPasswordReset(email) {
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, { redirectTo: destinationUrl("/auth/reset-password") });
    if (error) throw error;
  },
  async updatePassword(password) {
    const { error } = await getSupabase().auth.updateUser({ password });
    if (error) throw error;
  },
  async updateProfile(patch) {
    try {
      return (await backendRequest("/v1/me", { method: "PATCH", body: JSON.stringify(patch) })).user;
    } catch (apiError) {
      const session = await this.getSession();
      if (!session) throw apiError;
      const allowed = {
        ...(patch.fullName !== undefined ? { full_name: patch.fullName } : {}),
        ...(patch.profileColour !== undefined ? { profile_colour: patch.profileColour } : {}),
        ...(patch.onboardingCompleted !== undefined ? { onboarding_completed: patch.onboardingCompleted } : {}),
        ...(patch.avatarAssetId !== undefined ? { avatar_asset_id: patch.avatarAssetId } : {}),
      };
      const { data, error } = await getSupabase().from("profiles").update(allowed).eq("id", session.user.id).select("id,email,full_name,avatar_asset_id,profile_colour,status,created_at,updated_at,last_seen_at,onboarding_completed,default_workspace_id,migration_status").single();
      if (error) throw apiError;
      return frontendProfile(data, session.user);
    }
  },
  async logout() {
    const { error } = await getSupabase().auth.signOut({ scope: "local" });
    if (error) throw error;
  },
  onAuthStateChange(callback) {
    const { data } = getSupabase().auth.onAuthStateChange((event, session) => callback(event, session));
    return () => data.subscription.unsubscribe();
  },
};
