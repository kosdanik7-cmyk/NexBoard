import { getSupabase } from "./supabaseClient";
import { backendRequest } from "./httpClient";
import { getIndependentClientId } from "./syncClient";

export const collaborationClient = {
  /** @param {string} projectId @param {{user?: any, onOperations?: Function, onPresence?: Function, onCursor?: Function}} options */
  joinProject(projectId, options = {}) {
    const { user, onOperations, onPresence, onCursor } = options;
    const clientId = getIndependentClientId();
    let heartbeat = null;
    let activityTimer = null;
    let lastActivity = Date.now();
    let lastTrack = 0;
    let canonicalProfile = { userId: user?.id, email: user?.email || "", name: user?.full_name || user?.email || "Collaborator", color: user?.profile_color || "#8b5cf6", avatar: user?.profile_picture || "" };
    const presenceStatus = () => !document.hidden && document.hasFocus() && Date.now() - lastActivity < 60_000 ? "active" : "away";
    const reportPresence = async () => {
      try {
        const response = await backendRequest("/v1/collaboration/presence", { method: "POST", body: JSON.stringify({ clientId, projectId, route: `${location.pathname}${location.search}`, deviceCategory: innerWidth < 768 ? "mobile" : innerWidth < 1100 ? "tablet" : "desktop", status: presenceStatus(), pageVisible: !document.hidden, lastActivityAt: lastActivity }) });
        if (response.profile) canonicalProfile = { userId: response.profile.id, ...response.profile };
        await trackPresence(true);
      } catch {}
    };
    const channel = getSupabase().channel(`project:${projectId}`, { config: { presence: { key: user?.id || clientId }, broadcast: { self: false, ack: false } } });
    const presencePayload = () => ({
      userId: canonicalProfile.userId,
      clientId,
      email: canonicalProfile.email,
      name: canonicalProfile.name,
      color: canonicalProfile.color,
      avatar: canonicalProfile.avatar,
      status: presenceStatus(),
      lastActive: lastActivity,
      onlineAt: new Date().toISOString(),
    });
    const trackPresence = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastTrack < 4_000) return;
      lastTrack = now;
      await channel.track(presencePayload()).catch(() => {});
    };
    const markActivity = () => {
      lastActivity = Date.now();
      trackPresence();
    };
    const markInactive = () => trackPresence(true);
    channel.on("broadcast", { event: "operations.committed" }, ({ payload }) => {
      const foreign = (payload.operations || []).filter((operation) => operation.clientId !== clientId);
      if (foreign.length) onOperations?.(foreign, payload.revision);
    });
    channel.on("broadcast", { event: "cursor" }, ({ payload }) => payload.clientId !== clientId && onCursor?.(payload));
    channel.on("presence", { event: "sync" }, () => onPresence?.(channel.presenceState()));
    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await trackPresence(true);
        await reportPresence();
        if (!heartbeat) heartbeat = setInterval(reportPresence, 20_000);
        if (!activityTimer) activityTimer = setInterval(() => trackPresence(true), 15_000);
      }
    });
    ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"].forEach((eventName) => window.addEventListener(eventName, markActivity, { passive: true }));
    window.addEventListener("focus", markActivity);
    window.addEventListener("blur", markInactive);
    document.addEventListener("visibilitychange", markInactive);
    return {
      broadcastCursor: (cursor) => channel.send({ type: "broadcast", event: "cursor", payload: { ...cursor, ...presencePayload(), at: Date.now() } }),
      leave: async () => {
        if (heartbeat) clearInterval(heartbeat);
        if (activityTimer) clearInterval(activityTimer);
        ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"].forEach((eventName) => window.removeEventListener(eventName, markActivity));
        window.removeEventListener("focus", markActivity);
        window.removeEventListener("blur", markInactive);
        document.removeEventListener("visibilitychange", markInactive);
        await channel.untrack().catch(() => {});
        await backendRequest(`/v1/collaboration/presence/${encodeURIComponent(clientId)}`, { method: "DELETE" }).catch(() => {});
        await getSupabase().removeChannel(channel);
      },
    };
  },
};
