import { useCallback, useEffect, useRef, useState } from "react";
import { meetingClient } from "@/api/backend/meetingClient";

const HOST_STALE_MS = 45_000;
const joinKey = (id) => `nx_meeting_joined_${id}`;
const messageFor = (error, fallback) => error?.message || fallback;

function unpack(payload) {
  return {
    meeting: payload?.meeting || null,
    messages: Array.isArray(payload?.messages) ? payload.messages : [],
    participants: Array.isArray(payload?.participants) ? payload.participants : [],
  };
}

export function useMeeting({ projectId, user }) {
  const [meeting, setMeeting] = useState(null);
  const [messages, setMessages] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [joined, setJoined] = useState(false);
  const [hostReconnecting, setHostReconnecting] = useState(false);
  const [endedNotice, setEndedNotice] = useState(null);
  const [error, setError] = useState("");
  const meetingRef = useRef(null);
  const joinedRef = useRef(false);
  const noteTimersRef = useRef(new Map());
  const noticeTimerRef = useRef(null);

  useEffect(() => { meetingRef.current = meeting; }, [meeting]);
  useEffect(() => { joinedRef.current = joined; }, [joined]);

  const applyPayload = useCallback((payload) => {
    const next = unpack(payload);
    meetingRef.current = next.meeting;
    setMeeting(next.meeting);
    setMessages(next.messages);
    setParticipants(next.participants);
    if (next.meeting) {
      const me = next.participants.find((participant) => participant.userId === user?.id || participant.email === user?.email);
      const remembered = sessionStorage.getItem(joinKey(next.meeting.id)) === "1";
      const nextJoined = !!me && (remembered || next.meeting.host_id === user?.id || next.meeting.host_email === user?.email);
      setJoined(nextJoined);
      joinedRef.current = nextJoined;
      if (nextJoined) sessionStorage.setItem(joinKey(next.meeting.id), "1");
    }
    return next.meeting;
  }, [user?.email, user?.id]);

  const clearMeeting = useCallback((previous, notify = true) => {
    meetingRef.current = null;
    setMeeting(null);
    setMessages([]);
    setParticipants([]);
    setHostReconnecting(false);
    const wasJoined = joinedRef.current;
    joinedRef.current = false;
    setJoined(false);
    if (previous?.id) sessionStorage.removeItem(joinKey(previous.id));
    if (notify && wasJoined) {
      setEndedNotice({ title: previous?.title || "Meeting" });
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => setEndedNotice(null), 6_000);
    }
  }, []);

  const validateMeeting = useCallback(async () => {
    if (!projectId) return null;
    try {
      const payload = await meetingClient.active(projectId);
      if (!payload?.meeting) {
        if (meetingRef.current) clearMeeting(meetingRef.current);
        return null;
      }
      return applyPayload(payload);
    } catch {
      return meetingRef.current;
    }
  }, [applyPayload, clearMeeting, projectId]);

  useEffect(() => {
    void validateMeeting();
    const unsubscribe = meetingClient.subscribe(projectId, () => { void validateMeeting(); });
    const onWake = () => { if (!document.hidden) void validateMeeting(); };
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    document.addEventListener("visibilitychange", onWake);
    const poll = window.setInterval(() => { if (!document.hidden) void validateMeeting(); }, 30_000);
    return () => {
      unsubscribe?.();
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
      document.removeEventListener("visibilitychange", onWake);
      window.clearInterval(poll);
      clearTimeout(noticeTimerRef.current);
      noteTimersRef.current.forEach((timer) => clearTimeout(timer));
      noteTimersRef.current.clear();
    };
  }, [projectId, validateMeeting]);

  const isHost = !!meeting && (meeting.host_id === user?.id || meeting.host_email === user?.email);
  const clearError = useCallback(() => setError(""), []);

  useEffect(() => {
    if (!meeting?.id || !joined) return undefined;
    const heartbeat = () => meetingClient.heartbeat(meeting.id).catch((heartbeatError) => {
      console.warn("Meeting heartbeat failed; the client will retry.", heartbeatError);
    });
    void heartbeat();
    const timer = window.setInterval(heartbeat, 10_000);
    return () => window.clearInterval(timer);
  }, [joined, meeting?.id]);

  useEffect(() => {
    if (!meeting?.id || isHost) { setHostReconnecting(false); return undefined; }
    const update = () => {
      const lastSeen = Number(meetingRef.current?.host_last_seen || 0);
      setHostReconnecting(Boolean(lastSeen && Date.now() - lastSeen > HOST_STALE_MS));
    };
    update();
    const timer = window.setInterval(update, 10_000);
    return () => window.clearInterval(timer);
  }, [isHost, meeting?.id]);

  const startMeeting = useCallback(async (title) => {
    if (!projectId) return null;
    setError("");
    try {
      const payload = await meetingClient.start(projectId, title || "Team meeting");
      const next = applyPayload(payload);
      if (next) {
        setJoined(true);
        joinedRef.current = true;
        sessionStorage.setItem(joinKey(next.id), "1");
      }
      return next;
    } catch (startError) {
      setError(messageFor(startError, "The meeting could not be started. Check your connection and try again."));
      return null;
    }
  }, [applyPayload, projectId]);

  const joinMeeting = useCallback(async () => {
    const current = meetingRef.current;
    if (!current?.id) return null;
    setError("");
    try {
      const payload = await meetingClient.join(current.id);
      const next = applyPayload(payload);
      setJoined(true);
      joinedRef.current = true;
      sessionStorage.setItem(joinKey(current.id), "1");
      return next;
    } catch (joinError) {
      setError(messageFor(joinError, "The meeting could not be joined. It may have ended, or your connection may be offline."));
      await validateMeeting();
      return null;
    }
  }, [applyPayload, validateMeeting]);

  const leaveMeeting = useCallback(async () => {
    const current = meetingRef.current;
    joinedRef.current = false;
    setJoined(false);
    if (!current?.id) return;
    sessionStorage.removeItem(joinKey(current.id));
    setError("");
    try {
      await meetingClient.leave(current.id);
      await validateMeeting();
      return true;
    } catch (leaveError) {
      setError(messageFor(leaveError, "NexBoard could not confirm that you left the meeting. It will retry when the connection returns."));
      await validateMeeting();
      return false;
    }
  }, [validateMeeting]);

  const sendMessage = useCallback(async (kind, text, extra = {}) => {
    const current = meetingRef.current;
    if (!current?.id || !String(text || "").trim()) return null;
    setError("");
    try {
      const created = await meetingClient.message(current.id, kind, String(text).trim(), extra);
      await validateMeeting();
      return created;
    } catch (sendError) {
      setError(messageFor(sendError, "Your meeting message was not sent. Please try again."));
      return null;
    }
  }, [validateMeeting]);

  const endMeeting = useCallback(async () => {
    const current = meetingRef.current;
    if (!current?.id) return null;
    setError("");
    try {
      await meetingClient.end(current.id);
      const summary = { ...current, status: "ended", ended_at: new Date().toISOString(), messages };
      clearMeeting(current, false);
      return summary;
    } catch (endError) {
      setError(messageFor(endError, "The meeting could not be ended. Please try again."));
      return null;
    }
  }, [clearMeeting, messages]);

  const saveNotes = useCallback((patch) => {
    const current = meetingRef.current;
    if (!current?.id) return;
    const personal = Object.prototype.hasOwnProperty.call(patch, "presenter_notes");
    const key = personal ? "personal" : "shared";
    const nextMeeting = { ...current, ...patch };
    meetingRef.current = nextMeeting;
    setMeeting(nextMeeting);
    clearTimeout(noteTimersRef.current.get(key));
    noteTimersRef.current.set(key, setTimeout(async () => {
      const latest = meetingRef.current;
      const input = personal
        ? { noteKind: "personal", body: latest?.presenter_notes || "" }
        : { noteKind: "shared", body: latest?.notes || "", decisions: latest?.decisions || "", actionItems: latest?.action_items || "" };
      try {
        await meetingClient.notes(current.id, input);
      } catch (noteError) {
        setError(messageFor(noteError, "Your meeting notes were not saved. Keep this panel open and try editing them again."));
      }
    }, 650));
  }, []);

  const updateMessage = useCallback(async (id, patch) => {
    const current = meetingRef.current;
    if (!current?.id) return;
    setError("");
    setMessages((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
    try { await meetingClient.updateMessage(current.id, id, patch); }
    catch (updateError) {
      setError(messageFor(updateError, "The meeting item was not updated. Your view has been refreshed."));
      await validateMeeting();
    }
  }, [validateMeeting]);

  const updateMeetingFields = useCallback(async (patch) => {
    const current = meetingRef.current;
    if (!current?.id) return;
    setError("");
    const allowed = Object.fromEntries(Object.entries(patch).filter(([key]) => ["chat_enabled", "reactions_enabled", "recording_active", "recordings"].includes(key)));
    if (!Object.keys(allowed).length) return;
    let normalized;
    try {
      normalized = Array.isArray(allowed.recordings)
        ? allowed
        : typeof allowed.recordings === "string"
          ? { ...allowed, recordings: JSON.parse(allowed.recordings || "[]") }
          : allowed;
    } catch {
      setError("The recording list is invalid and was not saved.");
      return;
    }
    const optimistic = { ...current, ...allowed };
    meetingRef.current = optimistic;
    setMeeting(optimistic);
    try { await meetingClient.settings(current.id, normalized); }
    catch (settingsError) {
      setError(messageFor(settingsError, "The meeting setting was not saved. Your view has been refreshed."));
      await validateMeeting();
    }
  }, [validateMeeting]);

  const toggleSetting = useCallback((key, value) => updateMeetingFields({ [key]: value }), [updateMeetingFields]);
  const setHandRaised = useCallback(async (raised) => {
    const current = meetingRef.current;
    if (!current?.id) return;
    setError("");
    try {
      await meetingClient.participant(current.id, { handRaised: !!raised });
      await validateMeeting();
      return true;
    } catch (participantError) {
      setError(messageFor(participantError, "Your participant status was not updated. Please try again."));
      await validateMeeting();
      return false;
    }
  }, [validateMeeting]);

  const setPresentation = useCallback(async (input) => {
    const current = meetingRef.current;
    if (!current?.id || !joinedRef.current) return null;
    setError("");
    try {
      const result = await meetingClient.presentation(current.id, input);
      const optimistic = { ...meetingRef.current, presentation: result.presentation };
      meetingRef.current = optimistic;
      setMeeting(optimistic);
      return result.presentation;
    } catch (presentationError) {
      setError(messageFor(presentationError, "The presentation state was not shared with the meeting."));
      await validateMeeting();
      return null;
    }
  }, [validateMeeting]);

  return {
    meeting, messages, participants, joined, isHost, hostReconnecting, endedNotice, error, clearError,
    startMeeting, endMeeting, joinMeeting, leaveMeeting, sendMessage, saveNotes,
    updateMessage, toggleSetting, updateMeetingFields, setHandRaised, setPresentation, validateMeeting,
  };
}
