import React, { Suspense, lazy, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { analyticsClient, assetClient, authClient, backendConfig, collaborationClient, commentClient, projectClient, syncClient } from "@/api/backend";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import CanvasToolbar from "@/components/canvas/CanvasToolbar.jsx";
import CanvasBoard from "@/components/canvas/CanvasBoard.jsx";
import CanvasSidebar from "@/components/canvas/CanvasSidebar";
import CanvasHeader from "@/components/canvas/CanvasHeader";
// MiniMap removed per user request
// AIContextToolbar removed
import PresenterMode from "@/components/canvas/PresenterMode";
import CanvasTutorial from "@/components/canvas/CanvasTutorial";
import ShortcutsPanel from "@/components/canvas/ShortcutsPanel.jsx";

import { doExport, exportCanvasBlob } from "@/components/canvas/exportCanvas.jsx";
import FrameStrip from "@/components/canvas/FrameStrip";
import OfflineBanner from "@/components/canvas/OfflineBanner";
import CommentIndicators from "@/components/canvas/CommentIndicators";
import { draftEnvelope, getDraft, useCanvasOfflineSync } from "@/lib/useCanvasOfflineSync";
import {
  createId,
  getCanvasClientId,
  makeCanvasEnvelope,
  mergeCanvasEnvelopes,
  parseCanvasEnvelope,
  reconcileStampedObjects,
  stampNewObject,
  stampObjectPatch,
  versionStamp,
} from "@/lib/canvasSync";
import WatermarkOverlay from "@/components/canvas/themes/WatermarkOverlay";
import OnboardingCoach from "@/components/canvas/onboarding/OnboardingCoach";
import { useBoardTheme } from "@/hooks/useBoardTheme";
import { useCanvasShortcuts } from "@/hooks/useCanvasShortcuts";
import { trackEvent } from "@/lib/analytics";
import SelectionToolbar from "@/components/canvas/SelectionToolbar";
import SaveStatusIndicator from "@/components/canvas/SaveStatusIndicator";
import FollowPresenterBanner from "@/components/canvas/FollowPresenterBanner";
import LinkBadges from "@/components/canvas/links/LinkBadges";
import { useMeeting } from "@/components/canvas/meeting/useMeeting";
import MeetingLayer from "@/components/canvas/meeting/MeetingLayer";
import { useLiveLinks } from "@/hooks/useLiveLinks";
import { useConvertArrange } from "@/hooks/useConvertArrange";
import { ThemeScope, useTheme } from "@/lib/ThemeContext";
import { TEMPLATE_DATA } from "@/components/canvas/templateData";
import { useFrames } from "@/hooks/useFrames";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAdaptivePerformance } from "@/hooks/useAdaptivePerformance";
import { useBackendConnectivity } from "@/hooks/useBackendConnectivity";
import MobileToolbar from "@/components/canvas/mobile/MobileToolbar";
import MobilePropertiesSheet from "@/components/canvas/mobile/MobilePropertiesSheet";
import { boundingBoxForObjects } from "@/components/canvas/canvasGeometry";
import { defaultSizeFor } from "@/components/canvas/objectSizeRegistry";
import { applyCanvasOperations } from "@/lib/operationSync";
import { applyHistoryEntry, createHistoryEntry } from "@/lib/operationHistory";
import { usePresentationController } from "@/components/canvas/presentation/PresentationController";
import { CheckSquare, ListTodo, FileText, Table, BarChart3, Code2, Timer, Vote, Mic, Image as ImageIcon, Layers, MessageSquare, Sparkles, History, Search as SearchIcon, Presentation, Download, Circle, ArrowRight, Minus } from "lucide-react";

const USER_COLORS = ["#ef4444","#f97316","#eab308","#22c55e","#06b6d4","#3b82f6","#8b5cf6","#ec4899","#14b8a6","#f59e0b"];

const AssetLibrary = lazy(() => import("@/components/canvas/AssetLibrary"));
const CanvasSearch = lazy(() => import("@/components/canvas/search/CanvasSearch"));
const ChatPanel = lazy(() => import("@/components/canvas/ChatPanel"));
const CommentPanel = lazy(() => import("@/components/canvas/CommentPanel"));
const ConvertModal = lazy(() => import("@/components/canvas/convert/ConvertModal"));
const DriveSaveModal = lazy(() => import("@/components/canvas/DriveSaveModal"));
const ExportModal = lazy(() => import("@/components/canvas/ExportModal"));
const GraphBuilder = lazy(() => import("@/components/canvas/graphs/GraphBuilder"));
const LinkObjectsModal = lazy(() => import("@/components/canvas/links/LinkObjectsModal"));
const PdfReaderHost = lazy(() => import("@/components/canvas/pdf/PdfReaderHost"));
const SaveTemplateModal = lazy(() => import("@/components/canvas/SaveTemplateModal"));
const TagPanel = lazy(() => import("@/components/canvas/TagPanel"));
const TaskDetailsPanel = lazy(() => import("@/components/canvas/TaskDetailsPanel"));
const ThemePanel = lazy(() => import("@/components/canvas/themes/ThemePanel"));
const UpgradeModal = lazy(() => import("@/components/canvas/UpgradeModal"));
const ValentaraAIPanelV2 = lazy(() => import("@/components/canvas/ValentaraAIPanelV2"));
const VersionHistory = lazy(() => import("@/components/canvas/VersionHistory"));
const VoiceNoteRecorder = lazy(() => import("@/components/canvas/VoiceNoteRecorder"));

function OverlayFallback() {
  return (
    <div className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center" role="status" aria-live="polite">
      <div className="rounded-full border border-gray-200 bg-white/90 px-4 py-2 text-xs font-semibold text-gray-500 shadow-lg backdrop-blur">
        Opening tool…
      </div>
    </div>
  );
}

export default function Canvas() {
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("id");
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const isMobile = useIsMobile();
  const independentBackend = backendConfig.provider === "nexboard" && backendConfig.newSync;
  const backendConnectivity = useBackendConnectivity(independentBackend);
  const independentOnline = backendConnectivity.state === "online";
  const connectivityStateRef = useRef(backendConnectivity.state);
  connectivityStateRef.current = backendConnectivity.state;

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tool, setTool] = useState("select");
  const [objects, setObjects] = useState([]);
  const objectsRef = useRef([]);
  objectsRef.current = objects;
  // Compute canvas mutations from the synchronous ref, then commit a concrete
  // value to React. This keeps history, persistence and telemetry outside React
  // updater callbacks, which may be replayed in Strict Mode.
  const replaceObjectsState = useCallback((nextOrProducer) => {
    const next = typeof nextOrProducer === "function" ? nextOrProducer(objectsRef.current) : nextOrProducer;
    if (!Array.isArray(next)) return objectsRef.current;
    objectsRef.current = next;
    setObjects(next);
    return next;
  }, []);
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [tombstones, setTombstones] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [showMobileProperties, setShowMobileProperties] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showSidebar, setShowSidebar] = useState(false);
  const [showAssets, setShowAssets] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [allComments, setAllComments] = useState([]);
  const [showTags, setShowTags] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [presenterMode, setPresenterMode] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [activeTagFilter, setActiveTagFilter] = useState(null);
  const [drawColor, setDrawColor] = useState("#1e3a5f");
  const [drawSize, setDrawSize] = useState(3);
  const [drawFillColor, setDrawFillColor] = useState("none");
  const [eraserMode, setEraserMode] = useState("immediate");
  const [user, setUser] = useState(null);
  const [presenceUsers, setPresenceUsers] = useState([]);
  const [showExport, setShowExport] = useState(false);
  const [driveSave, setDriveSave] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [exportRegion, setExportRegion] = useState(null);
  const [selectAreaMode, setSelectAreaMode] = useState(false);
  const [settings, setSettings] = useState({
    bgStyle: "dots", snapToGrid: false, showCursors: true, autoSave: true, animations: true, performanceMode: "auto"
  });
  const [showTutorial, setShowTutorial] = useState(false);
  const [presenterLaserActive, setPresenterLaserActive] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(0);
  // Refs mirror history state so callbacks always read the latest values (no stale closures)
  const historyRef = useRef([]);
  const historyIndexRef = useRef(0);
  const historyBaselineRef = useRef([]);
  const clipboardRef = useRef([]); // copied objects for paste
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [voiceRecorderCoords, setVoiceRecorderCoords] = useState(null);
  const [taskDetailsId, setTaskDetailsId] = useState(null);
  const [aiHighlightIds, setAiHighlightIds] = useState([]);
  const aiHighlightTimerRef = useRef(null);
  const [showSearch, setShowSearch] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [showGraphBuilder, setShowGraphBuilder] = useState(null); // { id: objectId|null }
  const [showMeetingPanel, setShowMeetingPanel] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const [showUpgradeFeature, setShowUpgradeFeature] = useState(null);
  const [saveStatus, setSaveStatus] = useState("idle");
  const versionThrottleRef = useRef(Date.now()); // last automatic version snapshot
  const clientIdRef = useRef(getCanvasClientId());
  const syncMetaRef = useRef({ revision: 0, checksum: "", operationId: "" });
  const tombstonesRef = useRef({});
  const uploadCacheRef = useRef({ checksum: "", url: "" });
  const independentQueuedObjectsRef = useRef([]);
  const collaborationRef = useRef(null);
  const previousConnectivityRef = useRef(backendConnectivity.state);
  const [independentPendingSync, setIndependentPendingSync] = useState(false);
  const [independentSyncing, setIndependentSyncing] = useState(false);
  const [independentReconnectNotice, setIndependentReconnectNotice] = useState(0);
  const [syncRecoveryIssues, setSyncRecoveryIssues] = useState([]);
  const adaptivePerformance = useAdaptivePerformance(objects, settings.performanceMode);

  const invalidateHistoryForRemote = useCallback((nextObjects) => {
    historyBaselineRef.current = nextObjects.slice();
    historyRef.current = [];
    historyIndexRef.current = 0;
    setHistory([]);
    setHistoryIndex(0);
  }, []);

  // Anonymous feature-usage analytics: fires a named event when a panel is
  // opened (consent-gated, production-only; never sends any canvas content).
  const featureUsageRef = useRef({});
  useEffect(() => {
    const open = { valentara_ai: showAI, chat: showChat, comments: showComments, assets: showAssets, version_history: showVersionHistory, themes: showThemes, meetings: showMeetingPanel, presenter_mode: presenterMode, tags: showTags };
    Object.entries(open).forEach(([feature, isOpen]) => {
      if (isOpen && !featureUsageRef.current[feature]) trackEvent("feature_opened", { feature });
    });
    featureUsageRef.current = open;
  }, [showAI, showChat, showComments, showAssets, showVersionHistory, showThemes, showMeetingPanel, presenterMode, showTags]);

  const saveCanvasRef = useRef(null);
  const { isOnline, hasPendingSync, isSyncing, reconnectNotice, syncPendingDraft, markCloudSaved } = useCanvasOfflineSync({
    projectId,
    objects,
    revision: canvasRevision,
    tombstones,
    enabled: !loading && !independentBackend,
    onRecover: (recoveredObjects, envelope) => {
      replaceObjectsState(recoveredObjects);
      if (envelope?.tombstones) {
        tombstonesRef.current = envelope.tombstones;
        setTombstones(envelope.tombstones);
      }
    },
    onSync: (objs, createVersion, final, envelope) => saveCanvasRef.current?.(objs, createVersion, final, envelope),
  });
  const markCloudSavedRef = useRef(null);
  useEffect(() => { markCloudSavedRef.current = markCloudSaved; }, [markCloudSaved]);

  const saveTimerRef = useRef(null);
  const presenceTimerRef = useRef(null);
  const presenceRecordRef = useRef(null);
  const userRef = useRef(null);
  const isDraggingRef = useRef(false); // don't save mid-drag
  const dragChangedRef = useRef(false);
  const lastCursorUpdateRef = useRef(0);
  const presenceDebounceRef = useRef(null);
  const subscriptionCleanupRef = useRef([]);
  const activeProjectRef = useRef(projectId);

  useEffect(() => { userRef.current = user; }, [user]);
  useEffect(() => { tombstonesRef.current = tombstones; }, [tombstones]);
  const refreshComments = useCallback(async () => {
    if (!projectId || !independentBackend) return [];
    const result = await commentClient.list(projectId);
    if (activeProjectRef.current === projectId) setAllComments(result.comments || []);
    return result.comments || [];
  }, [independentBackend, projectId]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const updateViewport = () => {
      const height = viewport?.height || window.innerHeight;
      document.documentElement.style.setProperty("--nexboard-visual-height", `${Math.round(height)}px`);
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("orientationchange", updateViewport);
    return () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("orientationchange", updateViewport);
      document.documentElement.style.removeProperty("--nexboard-visual-height");
    };
  }, []);

  // ── Presence activity tracking ──
  // Instantly flip is_active on tab focus/blur, and send a heartbeat every 5s so
  // other users can tell "online & present" vs "tab open but away" vs "offline".
  useEffect(() => {
    if (independentBackend) return undefined;
    const setActive = (active) => {
      if (!presenceRecordRef.current) return;
      base44.entities.Presence.update(presenceRecordRef.current, {
        is_active: active,
        last_active: Date.now(),
      }).catch(() => {});
    };
    const onVisibility = () => setActive(!document.hidden);
    const onFocus = () => setActive(true);
    const onBlur = () => setActive(false);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);

    // Heartbeat keeps last_active fresh even when idle so we're not marked offline.
    const heartbeat = setInterval(() => {
      if (!presenceRecordRef.current) return;
      base44.entities.Presence.update(presenceRecordRef.current, {
        is_active: !document.hidden && document.hasFocus(),
        last_active: Date.now(),
      }).catch(() => {});
    }, 5000);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      clearInterval(heartbeat);
    };
  }, [projectId, independentBackend]);

  useEffect(() => {
    if (!projectId) { navigate(createPageUrl("Dashboard")); return; }
    activeProjectRef.current = projectId;
    loadProject();
    return () => {
      activeProjectRef.current = null;
      subscriptionCleanupRef.current.forEach((unsubscribe) => unsubscribe?.());
      subscriptionCleanupRef.current = [];
      if (presenceTimerRef.current) clearInterval(presenceTimerRef.current);
      if (presenceDebounceRef.current) clearTimeout(presenceDebounceRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      collaborationRef.current?.leave?.();
      collaborationRef.current = null;
      if (!independentBackend && presenceRecordRef.current) {
        base44.entities.Presence.delete(presenceRecordRef.current).catch(() => {});
        presenceRecordRef.current = null;
      }
    };
  }, [projectId, independentBackend, invalidateHistoryForRemote]);

  const loadProject = async () => {
    setLoadError("");
    setLoading(true);
    if (independentBackend) {
      try {
        const [u, payload, recovery] = await Promise.all([
          authClient.getUser(),
          projectClient.getProject(projectId),
          syncClient.recover(projectId),
        ]);
        if (activeProjectRef.current !== projectId) return;
        const recoveredObjects = (recovery.pending?.length || recovery.issues?.length) && recovery.meta?.localObjects?.length
          ? recovery.meta.localObjects
          : payload.objects || [];
        const hydratedObjects = await assetClient.hydrateUrls(recoveredObjects);
        const proj = { ...payload.project };
        setUser(u); userRef.current = u; setProject(proj);
        void analyticsClient.capture("project_opened", { workspaceId: proj.workspace_id, projectId, properties: { source: "canvas" } });
        syncMetaRef.current = { revision: Number(payload.revision) || 0, checksum: "", operationId: "" };
        setCanvasRevision(syncMetaRef.current.revision);
        replaceObjectsState(hydratedObjects);
        independentQueuedObjectsRef.current = hydratedObjects.slice();
        setIndependentPendingSync(Boolean(recovery.pending?.length));
        setSyncRecoveryIssues([...(recovery.issues || []), ...(recovery.corruption || []).map((item) => ({ operationId: item.operationId || "corrupt", objectId: item.objectId || null, operationType: item.operationType || "unknown", code: "LOCAL_RECORD_CORRUPT", message: "A saved offline record could not be read." }))]);
        if (recovery.issues?.length || recovery.corruption?.length) setSaveStatus("conflict");
        if (!recovery.pending?.length) await syncClient.setConfirmedState(projectId, syncMetaRef.current.revision, hydratedObjects);
        setLoading(false);

        collaborationRef.current = collaborationClient.joinProject(projectId, {
          user: { ...u, id: u.id },
          onOperations: (operations, revision) => {
            const merged = applyCanvasOperations(objectsRef.current, operations);
            independentQueuedObjectsRef.current = merged.slice();
            invalidateHistoryForRemote(merged);
            replaceObjectsState(merged);
            syncMetaRef.current.revision = Math.max(syncMetaRef.current.revision, Number(revision) || 0);
            setCanvasRevision(syncMetaRef.current.revision);
          },
          onPresence: (presenceState) => {
            const grouped = new Map();
            Object.values(presenceState || {}).flat().forEach((presence) => {
              if (!presence?.userId) return;
              const current = grouped.get(presence.userId);
              const rank = presence.status === "active" ? 2 : 1;
              const currentRank = current?.status === "active" ? 2 : 1;
              if (!current || rank > currentRank || Number(presence.lastActive) > Number(current.lastActive)) grouped.set(presence.userId, presence);
            });
            setPresenceUsers(Array.from(grouped.values()).map((presence) => ({
              id: presence.userId,
              user_id: presence.userId,
              user_email: presence.email || "",
              user_name: presence.name || presence.email || "Collaborator",
              user_color: presence.color || "#8b5cf6",
              profile_picture: presence.avatar || "",
              status: presence.status || "away",
              is_active: presence.status === "active",
              last_active: Number(presence.lastActive) || Date.now(),
              client_id: presence.clientId,
            })));
          },
          onCursor: (cursor) => setPresenceUsers((current) => current.map((presence) => presence.user_id === cursor.userId ? {
            ...presence,
            user_email: cursor.email || presence.user_email,
            user_name: cursor.name || presence.user_name,
            user_color: cursor.color || presence.user_color,
            profile_picture: cursor.avatar || presence.profile_picture,
            cursor_x: cursor.x, cursor_y: cursor.y, last_active: cursor.at,
          } : presence)),
        });
        await refreshComments().catch((error) => console.warn("Comments could not be loaded", error?.code || error?.message || error));
        subscriptionCleanupRef.current.push(commentClient.subscribe(projectId, () => {
          void refreshComments().catch((error) => console.warn("Realtime comments refresh failed", error?.code || error?.message || error));
        }));
        if (recovery.pending?.length && connectivityStateRef.current === "online") {
          setIndependentSyncing(true);
          const result = await syncClient.flush(projectId, {
            getConnectionState: () => connectivityStateRef.current,
            onRemoteOperations: (operations, revision) => {
              const merged = applyCanvasOperations(objectsRef.current, operations);
              independentQueuedObjectsRef.current = merged.slice();
              invalidateHistoryForRemote(merged);
              replaceObjectsState(merged);
              syncMetaRef.current.revision = revision;
              setCanvasRevision(revision);
            },
            onRemoteSnapshot: async (snapshot, revision, pending) => {
              const merged = await assetClient.hydrateUrls(applyCanvasOperations(snapshot, pending));
              independentQueuedObjectsRef.current = merged.slice();
              invalidateHistoryForRemote(merged);
              replaceObjectsState(merged);
              syncMetaRef.current.revision = revision;
              setCanvasRevision(revision);
            },
            onStatus: (status) => setSaveStatus(status === "saved" ? "idle" : status),
            onConflict: () => setSaveStatus("conflict"),
          });
          setIndependentSyncing(false);
          setIndependentPendingSync(result.pending > 0);
          setSyncRecoveryIssues(await syncClient.getRecoveryIssues(projectId));
          if (result.status === "cloud_saved") setIndependentReconnectNotice((value) => value + 1);
        }
      } catch (error) {
        if (activeProjectRef.current !== projectId) return;
        setLoadError(error?.message || "This workspace could not be loaded from the NexBoard backend.");
        setLoading(false);
      }
      return;
    }
    const pendingDraft = getDraft(projectId).catch(() => null);
    let u;
    let pList;
    try {
      [u, pList] = await Promise.all([
        base44.auth.me(),
        base44.entities.Project.filter({ id: projectId })
      ]);
    } catch (error) {
      if (activeProjectRef.current !== projectId) return;
      setLoadError(error?.response?.data?.message || error?.message || "This workspace could not be loaded.");
      setLoading(false);
      return;
    }
    if (activeProjectRef.current !== projectId) return;
    setUser(u);
    userRef.current = u;
    const proj = Array.isArray(pList) ? pList[0] : pList;
    if (!proj) { navigate(createPageUrl("Dashboard")); return; }
    setProject(proj);
    let remoteEnvelope = parseCanvasEnvelope({}, proj);
    if (proj.canvas_data) {
      let data;
      try {
        if (proj.canvas_data.startsWith("http")) {
          const res = await fetch(proj.canvas_data);
          data = await res.json();
        } else {
          data = JSON.parse(proj.canvas_data);
        }
        remoteEnvelope = parseCanvasEnvelope(data, proj);
        const objs = remoteEnvelope.objects || [];
        // If first load and template has starter data, use it
        if (objs.length === 0 && proj.template && TEMPLATE_DATA[proj.template]) {
          remoteEnvelope = makeCanvasEnvelope({
            objects: TEMPLATE_DATA[proj.template].objects.map(o => stampNewObject({ ...o, id: o.id + "_" + Date.now() }, clientIdRef.current)),
            revision: Number(proj.canvas_revision) || 0,
            clientId: clientIdRef.current,
          });
        }
      } catch (e) { console.warn("canvas parse error", e); }
    } else if (proj.template && TEMPLATE_DATA[proj.template]) {
      remoteEnvelope = makeCanvasEnvelope({
        objects: TEMPLATE_DATA[proj.template].objects.map(o => stampNewObject({ ...o, id: o.id + "_" + Date.now() }, clientIdRef.current)),
        revision: Number(proj.canvas_revision) || 0,
        clientId: clientIdRef.current,
      });
    }
    const localDraft = await pendingDraft;
    const initialEnvelope = localDraft?.dirty
      ? mergeCanvasEnvelopes(draftEnvelope(localDraft), remoteEnvelope, clientIdRef.current)
      : remoteEnvelope;
    syncMetaRef.current = {
      revision: Math.max(Number(proj.canvas_revision) || 0, remoteEnvelope.revision || 0),
      checksum: remoteEnvelope.checksum || proj.canvas_checksum || "",
      operationId: remoteEnvelope.operationId || "",
    };
    setCanvasRevision(syncMetaRef.current.revision);
    tombstonesRef.current = initialEnvelope.tombstones || {};
    setTombstones(tombstonesRef.current);
    replaceObjectsState(initialEnvelope.objects || []);
    setLoading(false);

    // First-run onboarding is handled by OnboardingCoach (per-user, persisted).

    if (u) {
      // Clean up any stale presence records for this user in this project
      const existingPresence = await base44.entities.Presence.filter({ project_id: projectId, user_email: u.email }).catch(() => []);
      for (const old of existingPresence) {
        await base44.entities.Presence.delete(old.id).catch(() => {});
      }
      if (activeProjectRef.current !== projectId) return;
      const color = u.profile_color || USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
      const rec = await base44.entities.Presence.create({
        project_id: projectId, user_email: u.email,
        user_name: u.full_name || u.email, user_color: color,
        profile_picture: u.profile_picture || "",
        is_active: !document.hidden,
        last_active: Date.now(),
        cursor_x: 0, cursor_y: 0,
      }).catch(() => null);
      if (rec) presenceRecordRef.current = rec.id;
    }

    // Load once, then apply realtime deltas instead of refetching the full list.
    const comments = await base44.entities.ChatMessage.filter({ project_id: projectId }).catch(() => []);
    if (activeProjectRef.current !== projectId) return;
    setAllComments(comments || []);
    subscriptionCleanupRef.current.push(base44.entities.ChatMessage.subscribe((event) => {
      if (event.data?.project_id !== projectId) return;
      setAllComments((current) => {
        if (event.type === "delete") return current.filter((comment) => comment.id !== event.id);
        const exists = current.some((comment) => comment.id === event.data.id);
        return exists
          ? current.map((comment) => comment.id === event.data.id ? event.data : comment)
          : [...current, event.data];
      });
    }));

    subscriptionCleanupRef.current.push(base44.entities.Project.subscribe(async (event) => {
      if (event.data?.id === projectId && event.type === "update") {
        const raw = event.data.canvas_data || "{}";
        try {
          const data = raw.startsWith("http") ? await fetch(raw).then((response) => response.json()) : JSON.parse(raw);
          const incoming = parseCanvasEnvelope(data, event.data);
          if ((incoming.revision || 0) < syncMetaRef.current.revision) return;
          if (incoming.clientId === clientIdRef.current) {
            syncMetaRef.current = { revision: incoming.revision, checksum: incoming.checksum, operationId: incoming.operationId };
            setCanvasRevision(incoming.revision);
            setProject(event.data);
            return;
          }
          const current = makeCanvasEnvelope({
            objects: objectsRef.current,
            tombstones: tombstonesRef.current,
            revision: syncMetaRef.current.revision,
            clientId: clientIdRef.current,
          });
          const merged = mergeCanvasEnvelopes(current, incoming, clientIdRef.current);
          syncMetaRef.current = { revision: incoming.revision, checksum: incoming.checksum, operationId: incoming.operationId };
          setCanvasRevision(incoming.revision);
          tombstonesRef.current = merged.tombstones;
          setTombstones(merged.tombstones);
          replaceObjectsState(merged.objects);
        } catch (error) {
          console.warn("A realtime canvas update could not be merged; the next reconciliation will retry it.", error);
        }
        setProject(event.data);
      }
    }));

    subscriptionCleanupRef.current.push(base44.entities.Presence.subscribe((event) => {
      if (event.data?.project_id !== projectId) return;
      setPresenceUsers((current) => {
        if (event.type === "delete") return current.filter((item) => item.id !== event.id);
        const exists = current.some((item) => item.id === event.data.id);
        return exists
          ? current.map((item) => item.id === event.data.id ? event.data : item)
          : [...current, event.data];
      });
    }));
    loadPresence(projectId);

    // Infrequent reconciliation removes stale records; realtime events handle movement.
    presenceTimerRef.current = setInterval(() => loadPresence(projectId), 10000);
  };

  const loadPresence = async (pid) => {
    const p = await base44.entities.Presence.filter({ project_id: pid }).catch(() => []);
    // Hide fully-offline users: no heartbeat in the last 15s means tab closed / PC off.
    // Users with the tab open but not focused still have a fresh heartbeat and stay visible (just not "active").
    const now = Date.now();
    const live = (p || []).filter(u => !u.last_active || (now - u.last_active) < 15000);
    setPresenceUsers(live);
  };

  const saveCanvas = useCallback(async (objs, createVersion = false, isInteractionFinal = false, suppliedEnvelope = null) => {
    if (!projectId) return { status: "failed" };
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    if (independentBackend) {
      const saveOperations = async () => {
        try {
          const previous = independentQueuedObjectsRef.current;
          const operations = await syncClient.queueCanvas(projectId, previous, objs, syncMetaRef.current.revision);
          independentQueuedObjectsRef.current = objs.slice();
          const pending = await syncClient.pendingCount(projectId);
          setIndependentPendingSync(pending > 0);
          if (connectivityStateRef.current !== "online") {
            setSaveStatus("saved_locally");
            return { status: "saved_locally", operationCount: operations.length };
          }
          if (!pending) {
            setSaveStatus("idle");
            return { status: "cloud_saved", revision: syncMetaRef.current.revision, operationCount: 0 };
          }
          setIndependentSyncing(true); setSaveStatus("saving");
          const result = await syncClient.flush(projectId, {
            getConnectionState: () => connectivityStateRef.current,
            onRemoteOperations: (remote, revision) => {
              const merged = applyCanvasOperations(objectsRef.current, remote);
              independentQueuedObjectsRef.current = merged.slice();
              invalidateHistoryForRemote(merged);
              replaceObjectsState(merged);
              syncMetaRef.current.revision = revision;
              setCanvasRevision(revision);
            },
            onRemoteSnapshot: async (snapshot, revision, pending) => {
              const merged = await assetClient.hydrateUrls(applyCanvasOperations(snapshot, pending));
              independentQueuedObjectsRef.current = merged.slice();
              invalidateHistoryForRemote(merged);
              replaceObjectsState(merged);
              syncMetaRef.current.revision = revision;
              setCanvasRevision(revision);
            },
            onConflict: () => setSaveStatus("conflict"),
          });
          syncMetaRef.current.revision = Math.max(syncMetaRef.current.revision, Number(result.revision) || 0);
          setCanvasRevision(syncMetaRef.current.revision);
          setIndependentPendingSync(result.pending > 0);
          setSyncRecoveryIssues(await syncClient.getRecoveryIssues(projectId));
          setSaveStatus(result.status === "cloud_saved" ? "idle" : result.status);
          if (result.status === "cloud_saved" && createVersion) await projectClient.createSnapshot(projectId, "manual_save");
          return { ...result, operationCount: operations.length };
        } catch (error) {
          setSaveStatus(connectivityStateRef.current === "online" ? "failed" : "saved_locally");
          setIndependentPendingSync(true);
          return { status: connectivityStateRef.current === "online" ? "failed" : "saved_locally", error };
        } finally { setIndependentSyncing(false); }
      };
      if (createVersion || isInteractionFinal) return saveOperations();
      saveTimerRef.current = setTimeout(saveOperations, 650);
      return { status: "queued" };
    }

    const doSave = async (attempt = 0, sourceEnvelope = suppliedEnvelope) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSaveStatus("saved_locally");
        return { status: "saved_locally" };
      }

      const baseRevision = syncMetaRef.current.revision || 0;
      const operationId = sourceEnvelope?.operationId && attempt === 0 ? sourceEnvelope.operationId : createId("op");
      const envelope = makeCanvasEnvelope({
        objects: sourceEnvelope?.objects || objs,
        tombstones: sourceEnvelope?.tombstones || tombstonesRef.current,
        revision: baseRevision + 1,
        clientId: clientIdRef.current,
        operationId,
      });
      const json = JSON.stringify(envelope);
      let canvasData = json;
      setSaveStatus("saving");

      try {
        // Inline storage avoids producing a new uploaded file for every normal edit.
        // Exceptional boards use a checksum cache so retries never duplicate uploads.
        if (new TextEncoder().encode(json).byteLength > 5 * 1024 * 1024) {
          if (uploadCacheRef.current.checksum === envelope.checksum && uploadCacheRef.current.url) {
            canvasData = uploadCacheRef.current.url;
          } else {
            const file = new File([json], `canvas-${envelope.checksum}.json`, { type: "application/json" });
            const { file_url: fileUrl } = await base44.integrations.Core.UploadFile({ file });
            canvasData = fileUrl;
            uploadCacheRef.current = { checksum: envelope.checksum, url: fileUrl };
          }
        }
        const thumbnailJson = JSON.stringify(envelope.objects.filter(o => o.x != null && o.type !== "drawing").slice(0, 20).map(o => ({
          type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, color: o.color, text: o.text?.slice(0, 40), title: o.title?.slice(0, 30),
        })));
        let acknowledgement;
        try {
          const response = await base44.functions.invoke("projectActions", {
            action: "saveCanvas",
            project_id: projectId,
            canvas_data: canvasData,
            thumbnail_json: thumbnailJson,
            base_revision: baseRevision,
            operation_id: operationId,
            client_id: clientIdRef.current,
            checksum: envelope.checksum,
          });
          acknowledgement = response?.data || response || {};
        } catch (functionError) {
          if (functionError?.response?.status !== 404) throw functionError;
          // Local clones can point at a hosted Base44 app before its functions
          // bundle is deployed. Owners/admins still get optimistic revision
          // checks instead of a broken Save button; editors keep using the
          // server function once deployed because entity RLS is intentionally stricter.
          const latestList = await base44.entities.Project.filter({ id: projectId });
          const latestProject = Array.isArray(latestList) ? latestList[0] : latestList;
          if (!latestProject) throw new Error("Project no longer exists.");
          const latestRaw = latestProject.canvas_data || "{}";
          const latestData = latestRaw.startsWith("http") ? await fetch(latestRaw).then((result) => result.json()) : JSON.parse(latestRaw);
          const latestEnvelope = parseCanvasEnvelope(latestData, latestProject);
          if (latestEnvelope.revision !== baseRevision) {
            const conflictError = Object.assign(new Error("Canvas revision conflict"), {
              response: { status: 409, data: { code: "CANVAS_REVISION_CONFLICT", revision: latestEnvelope.revision, checksum: latestEnvelope.checksum, canvas_data: latestRaw } },
            });
            throw conflictError;
          }
          await base44.entities.Project.update(projectId, { canvas_data: canvasData, thumbnail_json: thumbnailJson });
          acknowledgement = { ok: true, compatibility_mode: true, acknowledged_operation_id: operationId, revision: baseRevision + 1, checksum: envelope.checksum };
        }
        if (acknowledgement.acknowledged_operation_id !== operationId) throw new Error("The cloud did not acknowledge this save operation.");
        const acknowledgedRevision = Number(acknowledgement.revision) || (baseRevision + 1);
        syncMetaRef.current = { revision: acknowledgedRevision, checksum: acknowledgement.checksum || envelope.checksum, operationId };
        setCanvasRevision(acknowledgedRevision);
        setSaveStatus("idle");
        await markCloudSavedRef.current?.(envelope.checksum);
        setProject((current) => current ? {
          ...current,
          canvas_revision: acknowledgedRevision,
          canvas_checksum: acknowledgement.checksum || envelope.checksum,
          canvas_last_operation_id: operationId,
        } : current);

        const wantVersion = createVersion || (Date.now() - versionThrottleRef.current > 900000);
        if (wantVersion) {
          versionThrottleRef.current = Date.now();
          try {
            const currentUser = userRef.current;
            const versionFile = new File([json], `canvas-version-${envelope.checksum}.json`, { type: "application/json" });
            const { file_url: snapshotUrl } = await base44.integrations.Core.UploadFile({ file: versionFile });
            await base44.entities.CanvasVersion.create({
              project_id: projectId,
              snapshot_url: snapshotUrl,
              user_name: currentUser?.full_name || currentUser?.email || "Unknown",
              user_email: currentUser?.email || "",
              description: `${createVersion ? "Manual save" : "Autosave"} · ${new Date().toLocaleTimeString()}`,
            });
          } catch (versionError) { console.error("Version snapshot failed after the canvas was saved", versionError); }
        }
        return { status: "cloud_saved", revision: acknowledgedRevision, checksum: envelope.checksum, operationCount: 1 };
      } catch (error) {
        const status = Number(error?.response?.status || error?.status || 0);
        const conflict = status === 409 || error?.response?.data?.code === "CANVAS_REVISION_CONFLICT";
        if (conflict && attempt < 2) {
          try {
            const detail = error.response.data;
            const raw = detail.canvas_data || "{}";
            const remoteData = raw.startsWith("http") ? await fetch(raw).then((result) => result.json()) : JSON.parse(raw);
            const remote = parseCanvasEnvelope(remoteData, { canvas_revision: detail.revision, canvas_checksum: detail.checksum });
            const merged = mergeCanvasEnvelopes(envelope, remote, clientIdRef.current);
            syncMetaRef.current = { revision: remote.revision, checksum: remote.checksum, operationId: remote.operationId };
            setCanvasRevision(remote.revision);
            tombstonesRef.current = merged.tombstones;
            setTombstones(merged.tombstones);
            objectsRef.current = merged.objects;
            replaceObjectsState(merged.objects);
            return doSave(attempt + 1, merged);
          } catch (mergeError) {
            console.error("Canvas conflict could not be merged", mergeError);
            setSaveStatus("conflict");
            return { status: "conflict", error: mergeError };
          }
        }
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setSaveStatus("saved_locally");
          return { status: "saved_locally", error };
        }
        if (status === 429) {
          const retryAfter = Number(error?.response?.headers?.["retry-after"] || error?.response?.headers?.get?.("retry-after") || 0);
          setSaveStatus("saved_locally");
          return { status: "saved_locally", error, retryAfterMs: retryAfter > 0 ? retryAfter * 1000 : 15000 };
        }
        const temporaryFailure = !status || status === 408 || status >= 500;
        if (temporaryFailure && attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
          return doSave(attempt + 1, sourceEnvelope);
        }
        console.error("Canvas save failed", error);
        setSaveStatus("failed");
        return { status: "failed", error };
      }
    };

    if (createVersion || isInteractionFinal) return doSave();
    saveTimerRef.current = setTimeout(doSave, 650);
    return { status: "queued" };
  }, [projectId, independentBackend, invalidateHistoryForRemote]);

  useEffect(() => { saveCanvasRef.current = saveCanvas; }, [saveCanvas]);

  useEffect(() => {
    if (!independentBackend) return undefined;
    let cancelled = false;
    const previous = previousConnectivityRef.current;
    previousConnectivityRef.current = backendConnectivity.state;
    if (backendConnectivity.state !== "online") {
      if (independentPendingSync) setSaveStatus("saved_locally");
      return undefined;
    }
    const reconnect = async () => {
      const hadPending = (await syncClient.pendingCount(projectId)) > 0;
      if (cancelled) return;
      if (!hadPending) { setIndependentPendingSync(false); return; }
      const result = await saveCanvasRef.current?.(objectsRef.current, false, true);
      if (!cancelled && previous !== "online" && result?.status === "cloud_saved") setIndependentReconnectNotice((value) => value + 1);
    };
    void reconnect();
    return () => { cancelled = true; };
  }, [backendConnectivity.state, independentBackend, independentPendingSync, projectId]);

  const updateCursor = useCallback((x, y) => {
    if (independentBackend) {
      const now = Date.now();
      if (now - lastCursorUpdateRef.current < adaptivePerformance.cursorInterval) return;
      lastCursorUpdateRef.current = now;
      collaborationRef.current?.broadcastCursor?.({ x, y });
      return;
    }
    if (!presenceRecordRef.current) return;
    const now = Date.now();
    // Network presence updates need not match pointer frequency; peers interpolate them.
    if (now - lastCursorUpdateRef.current < 100) return;
    lastCursorUpdateRef.current = now;
    base44.entities.Presence.update(presenceRecordRef.current, { cursor_x: x, cursor_y: y }).catch(() => {});
  }, [independentBackend, adaptivePerformance.cursorInterval]);

  // Record only the objects changed by a user action. This keeps undo memory
  // proportional to the edit instead of multiplying the entire board state.
  const pushHistory = useCallback((newObjects) => {
    const entry = createHistoryEntry(historyBaselineRef.current, newObjects);
    historyBaselineRef.current = newObjects.slice();
    if (!entry) return;
    const idx = historyIndexRef.current;
    const prev = historyRef.current;
    let next = [...prev.slice(0, idx), entry];
    const historyLimit = newObjects.length > 500 ? 100 : 200;
    if (next.length > historyLimit) next = next.slice(next.length - historyLimit);
    const newIdx = next.length;
    historyRef.current = next;
    historyIndexRef.current = newIdx;
    setHistory(next);
    setHistoryIndex(newIdx);
  }, []);

  const commitObjects = useCallback((producer, { history = true, save = true, final = false } = {}) => {
    const previous = objectsRef.current;
    const next = typeof producer === "function" ? producer(previous) : producer;
    if (!Array.isArray(next) || next === previous) return previous;
    replaceObjectsState(next);
    if (history) pushHistory(next);
    if (save) void saveCanvas(next, false, final);
    return next;
  }, [pushHistory, replaceObjectsState, saveCanvas]);

  // Seed the comparison baseline once the canvas is loaded. No board snapshot
  // is retained in the undo stack.
  const historySeededRef = useRef(false);
  useEffect(() => {
    if (!loading && !historySeededRef.current) {
      historySeededRef.current = true;
      historyBaselineRef.current = objects.slice();
      historyRef.current = [];
      historyIndexRef.current = 0;
      setHistory([]);
      setHistoryIndex(0);
    }
  }, [loading, objects]);

  const addObject = useCallback((obj) => {
    const stamped = stampNewObject(obj, clientIdRef.current);
    if (tombstonesRef.current[stamped.id]) {
      const nextTombstones = { ...tombstonesRef.current };
      delete nextTombstones[stamped.id];
      tombstonesRef.current = nextTombstones;
      setTombstones(nextTombstones);
    }
    commitObjects((previous) => [...previous, stamped]);
  }, [commitObjects]);

  const updateObject = useCallback((id, updates) => {
    if (isDraggingRef.current) dragChangedRef.current = true;
    let patch = { ...updates };
    const immediate = Boolean(patch.__immediate);
    delete patch.__immediate;
    if (settings.snapToGrid && (patch.x != null || patch.y != null)) {
      const grid = 24;
      if (patch.x != null) patch = { ...patch, x: Math.round(patch.x / grid) * grid };
      if (patch.y != null) patch = { ...patch, y: Math.round(patch.y / grid) * grid };
    }
    const current = objectsRef.current.find((object) => object.id === id);
    if (!current || !Object.entries(patch).some(([key, value]) => current[key] !== value)) return;
    commitObjects(
      (previous) => previous.map((object) => object.id === id ? stampObjectPatch(object, patch, clientIdRef.current) : object),
      { history: immediate || !isDraggingRef.current, save: immediate || !isDraggingRef.current },
    );
  }, [commitObjects, settings.snapToGrid]);

  // Called when a drag starts/ends — flush save on drag end
  const handleDragStart = useCallback(() => {
    isDraggingRef.current = true;
    dragChangedRef.current = false;
  }, []);
  const handleDragEnd = useCallback(() => {
    isDraggingRef.current = false;
    if (!dragChangedRef.current) return;
    dragChangedRef.current = false;
    const current = objectsRef.current;
    pushHistory(current);
    void saveCanvas(current, false, true);
  }, [saveCanvas, pushHistory]);

  const replaceDrawingsDuringTransform = useCallback((nextDrawings) => {
    dragChangedRef.current = true;
    replaceObjectsState((previous) => {
      const previousById = new Map(previous.map((object) => [object.id, object]));
      return [
        ...previous.filter((object) => object.type !== "drawing"),
        ...nextDrawings.map((drawing) => {
          const before = previousById.get(drawing.id);
          return before ? stampObjectPatch(before, { points: drawing.points }, clientIdRef.current) : stampNewObject(drawing, clientIdRef.current);
        }),
      ];
    });
  }, [replaceObjectsState]);

  const deleteObject = useCallback((id) => {
    if (isDraggingRef.current) dragChangedRef.current = true;
    const nextTombstones = { ...tombstonesRef.current, [id]: versionStamp(clientIdRef.current) };
    tombstonesRef.current = nextTombstones;
    setTombstones(nextTombstones);
    setSelectedIds((ids) => ids.filter((item) => item !== id));
    commitObjects((previous) => previous.filter((object) => object.id !== id), {
      history: !isDraggingRef.current,
      save: !isDraggingRef.current,
    });
  }, [commitObjects]);

  const [hoveredIdsForDelete, setHoveredIdsForDelete] = useState([]);

  const handleGroupSelected = useCallback(() => {
    if (selectedIds.length < 2) return;
    const groupId = "group_" + Date.now();
    // Filter out any objects that are already inside a group
    const validIds = selectedIds.filter(id => objects.find(o => o.id === id && o.type !== "group"));
    if (validIds.length < 2) return;
    const children = objects.filter(o => validIds.includes(o.id) && o.x != null);
    const pad = 14;
    const bx = Math.min(...children.map(o => o.x)) - pad;
    const by = Math.min(...children.map(o => o.y)) - pad;
    const bw = Math.max(...children.map(o => o.x + (o.w || 100))) + pad - bx;
    const bh = Math.max(...children.map(o => o.y + (o.h || 100))) + pad - by;
    const groupObj = stampNewObject({ id: groupId, type: "group", childIds: validIds, x: bx, y: by, w: bw, h: bh }, clientIdRef.current);
    commitObjects((previous) => [
      ...previous.map((object) => validIds.includes(object.id)
        ? stampObjectPatch(object, { parentId: groupId }, clientIdRef.current)
        : object),
      groupObj,
    ]);
    setSelectedIds([groupId]);
  }, [selectedIds, objects, commitObjects]);

  const handleUngroup = useCallback((groupId) => {
    const nextTombstones = { ...tombstonesRef.current, [groupId]: versionStamp(clientIdRef.current) };
    tombstonesRef.current = nextTombstones;
    setTombstones(nextTombstones);
    const group = objectsRef.current.find((object) => object.id === groupId);
    if (!group) return;
    const childIds = new Set(group.childIds || []);
    commitObjects((previous) => previous
      .filter((object) => object.id !== groupId)
      .map((object) => childIds.has(object.id)
        ? stampObjectPatch(object, { parentId: null }, clientIdRef.current)
        : object));
    setSelectedIds(group.childIds || []);
  }, [commitObjects]);

  const handleUngroupSelected = useCallback(() => {
    const grpId = selectedIds.find(id => objects.find(o => o.id === id && o.type === "group"));
    if (grpId) handleUngroup(grpId);
  }, [selectedIds, objects, handleUngroup]);

  const handleMoveGroupChildren = useCallback((childIds, dx, dy) => {
    dragChangedRef.current = true;
    const groupId = objectsRef.current.find((object) => object.type === "group" && childIds.length === (object.childIds || []).length && childIds.every((id) => object.childIds?.includes(id)))?.id;
    replaceObjectsState((previous) => previous.map(o => (childIds.includes(o.id) || o.id === groupId) && o.x != null
        ? stampObjectPatch(o, { x: o.x + dx, y: o.y + dy }, clientIdRef.current)
        : o
      ));
  }, [replaceObjectsState]);

  const selectedHasGroup = (selectedIds || []).some(id => (objects || []).find(o => o.id === id && o.type === "group"));

  // ── Frame (slides) management ──
  const { frames, activeFrameId, frameTransitioning, handleAddFrame, handleSwitchFrame, handleDeleteFrame, handleRenameFrame } = useFrames({ objects, setObjects: replaceObjectsState, setSelectedIds });

  const deleteSelected = useCallback(() => {
    const toDelete = new Set([...selectedIds, ...hoveredIdsForDelete]);
    if (toDelete.size === 0) return;
    const deletionVersion = versionStamp(clientIdRef.current);
    const nextTombstones = { ...tombstonesRef.current };
    toDelete.forEach((id) => { nextTombstones[id] = deletionVersion; });
    tombstonesRef.current = nextTombstones;
    setTombstones(nextTombstones);
    setSelectedIds([]);
    commitObjects((previous) => previous.filter((object) => !toDelete.has(object.id)));
  }, [selectedIds, hoveredIdsForDelete, commitObjects]);

  const centerCoords = useCallback(() => {
    const el = document.querySelector("[data-canvas-bg]");
    const rect = el?.getBoundingClientRect();
    const cw = rect?.width || 800;
    const ch = rect?.height || 600;
    return {
      x: (-pan.x + cw / 2) / zoom,
      y: (-pan.y + ch / 2) / zoom,
    };
  }, [pan, zoom]);

  const geometryAtCenter = useCallback((type, subtype) => {
    const center = centerCoords();
    const size = defaultSizeFor(type, subtype);
    return { x: center.x - size.w / 2, y: center.y - size.h / 2, ...size };
  }, [centerCoords]);

  const addProjectPlan = useCallback(() => {
    const center = centerCoords();
    const size = defaultSizeFor("timeline");
    const today = new Date();
    const end = new Date(today);
    end.setMonth(end.getMonth() + 6);
    addObject({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: "timeline",
      x: center.x - size.w / 2,
      y: center.y - size.h / 2,
      ...size,
      title: "Project Plan",
      projectPlanVersion: 2,
      projectPlanView: "timeline",
      projectPlanScale: "month",
      projectPlanItems: [],
      startDate: today.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    });
  }, [addObject, centerCoords]);

  // Jump the viewport so the given collaborator's cursor lands in the center of my screen.
  const handleSnapToUser = useCallback((u) => {
    if (!u || u.cursor_x == null || u.cursor_y == null) return;
    const el = document.querySelector("[data-canvas-bg]");
    const rect = el?.getBoundingClientRect();
    const cw = rect?.width || 800;
    const ch = rect?.height || 600;
    setPan({
      x: cw / 2 - u.cursor_x * zoom,
      y: ch / 2 - u.cursor_y * zoom,
    });
  }, [zoom]);

  // ── Copy / Paste / Duplicate ──
  const handleCopy = useCallback(() => {
    if (!selectedIds.length) return;
    const copied = objects.filter(o => selectedIds.includes(o.id) && o.x != null);
    if (copied.length) clipboardRef.current = JSON.parse(JSON.stringify(copied));
  }, [selectedIds, objects]);

  const handlePaste = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || !clip.length) return;
    const stamp = Date.now();
    // Paste at the center of the user's CURRENT viewport (wherever they are on the
    // infinite canvas) rather than the origin. We shift the whole copied group so its
    // center aligns with the viewport center, preserving relative layout.
    const minX = Math.min(...clip.map(o => o.x || 0));
    const minY = Math.min(...clip.map(o => o.y || 0));
    const maxX = Math.max(...clip.map(o => (o.x || 0) + (o.w || 0)));
    const maxY = Math.max(...clip.map(o => (o.y || 0) + (o.h || 0)));
    const groupCX = (minX + maxX) / 2;
    const groupCY = (minY + maxY) / 2;
    const center = centerCoords();
    const dx = center.x - groupCX;
    const dy = center.y - groupCY;
    const newObjs = clip.map((o, i) => stampNewObject({
      ...JSON.parse(JSON.stringify(o)),
      _sync: undefined,
      id: `${stamp}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      x: (o.x || 0) + dx,
      y: (o.y || 0) + dy,
    }, clientIdRef.current));
    commitObjects((previous) => [...previous, ...newObjs]);
    setSelectedIds(newObjs.map(o => o.id));
  }, [commitObjects, centerCoords]);

  const handleDuplicate = useCallback(() => {
    handleCopy();
    // paste on next tick so clipboard is populated
    setTimeout(() => handlePaste(), 0);
  }, [handleCopy, handlePaste]);

  useEffect(() => {
    const pinPreview = (event) => {
      const detail = event.detail || {};
      const center = centerCoords();
      const size = defaultSizeFor("codepreview");
      addObject({ id: `codepreview_${Date.now()}`, type: "codepreview", x: center.x - size.w / 2, y: center.y - size.h / 2, ...size, title: detail.title || "Interactive preview", code: detail.code || "", language: detail.language || "html", files: detail.files || [], packages: detail.packages || [] });
    };
    window.addEventListener("nexboard-pin-code-preview", pinPreview);
    return () => window.removeEventListener("nexboard-pin-code-preview", pinPreview);
  }, [addObject, centerCoords]);

  // Apply many position updates as a SINGLE history step (used by Valentara AI
  // when it reorganizes the canvas) so one undo reverts the whole reorganization.
  const applyBulkPositions = useCallback((updates) => {
    if (!Array.isArray(updates) || !updates.length) return;
    const map = {};
    updates.forEach(u => { map[u.id] = u; });
    commitObjects((previous) => previous.map((object) => map[object.id]
      ? stampObjectPatch(object, { x: map[object.id].x, y: map[object.id].y }, clientIdRef.current)
      : object));
  }, [commitObjects]);

  const handleLayerSelected = useCallback((action) => {
    if (!selectedIds.length) return;
    const selected = new Set(selectedIds);
    commitObjects((previous) => {
      const ordered = previous.map((object, index) => ({ object, index }))
        .sort((a, b) => (Number(a.object.zIndex) || a.index * 10) - (Number(b.object.zIndex) || b.index * 10))
        .map(({ object }) => object);
      if (action === "layerFront") {
        const chosen = ordered.filter((object) => selected.has(object.id));
        const rest = ordered.filter((object) => !selected.has(object.id));
        ordered.splice(0, ordered.length, ...rest, ...chosen);
      } else if (action === "layerBack") {
        const chosen = ordered.filter((object) => selected.has(object.id));
        const rest = ordered.filter((object) => !selected.has(object.id));
        ordered.splice(0, ordered.length, ...chosen, ...rest);
      } else if (action === "layerForward") {
        for (let index = ordered.length - 2; index >= 0; index -= 1) {
          if (selected.has(ordered[index].id) && !selected.has(ordered[index + 1].id)) [ordered[index], ordered[index + 1]] = [ordered[index + 1], ordered[index]];
        }
      } else if (action === "layerBackward") {
        for (let index = 1; index < ordered.length; index += 1) {
          if (selected.has(ordered[index].id) && !selected.has(ordered[index - 1].id)) [ordered[index], ordered[index - 1]] = [ordered[index - 1], ordered[index]];
        }
      }
      const levels = new Map(ordered.map((object, index) => [object.id, (index + 1) * 10]));
      const next = previous.map((object) => Number(object.zIndex) === levels.get(object.id) ? object : stampObjectPatch(object, { zIndex: levels.get(object.id) }, clientIdRef.current));
      return next;
    });
  }, [commitObjects, selectedIds]);

  // Apply an arbitrary AI transformation of the objects array as ONE history
  // step (create/update/delete/convert/connect/group in a single transaction).
  const applyAITransaction = useCallback((computeNext) => {
    const previous = objectsRef.current;
    const computed = computeNext(previous);
    if (!Array.isArray(computed)) return;
    const next = reconcileStampedObjects(previous, computed, clientIdRef.current);
    const previousIds = new Set(previous.map((object) => object.id));
      const nextIds = new Set(next.map((object) => object.id));
      const removed = Array.from(previousIds).filter((id) => !nextIds.has(id));
      if (removed.length) {
        const deletionVersion = versionStamp(clientIdRef.current);
        const nextTombstones = { ...tombstonesRef.current };
        removed.forEach((id) => { nextTombstones[id] = deletionVersion; });
        tombstonesRef.current = nextTombstones;
        setTombstones(nextTombstones);
      }
    commitObjects(next);
  }, [commitObjects]);

  // Briefly highlight objects Valentara AI just changed (subtle glow, auto-clears)
  const flashAIHighlight = useCallback((ids) => {
    if (!Array.isArray(ids) || !ids.length) return;
    setAiHighlightIds(ids);
    clearTimeout(aiHighlightTimerRef.current);
    aiHighlightTimerRef.current = setTimeout(() => setAiHighlightIds([]), 4000);
  }, []);

  // Keep secondary features on the same field-versioned sync model as direct
  // canvas edits so concurrent changes merge instead of overwriting each other.
  const prepareObjectsForMutation = useCallback((previous, next) => (
    reconcileStampedObjects(previous, next, clientIdRef.current)
  ), []);

  const markObjectsDeleted = useCallback((ids) => {
    if (!ids?.length) return;
    const deletionVersion = versionStamp(clientIdRef.current);
    const nextTombstones = { ...tombstonesRef.current };
    ids.forEach((id) => { nextTombstones[id] = deletionVersion; });
    tombstonesRef.current = nextTombstones;
    setTombstones(nextTombstones);
  }, []);

  // Live-linked objects (load, auto-sync, manual sync, create, disconnect)
  const { canvasLinks, handleLinkSyncNow, handleCreateLink, handleDisconnectLink } = useLiveLinks({
    projectId, user, objects, setObjects: replaceObjectsState, saveCanvas, pushHistory, flashAIHighlight, isDraggingRef,
    prepareObjects: prepareObjectsForMutation,
  });

  // Universal object conversion + smart arrange with preview
  const { handleConvert, handleArrange, layoutPreview, applyLayoutPreview, cancelLayoutPreview } = useConvertArrange({
    objects, selectedIds, setObjects: replaceObjectsState, setSelectedIds, pushHistory, saveCanvas, flashAIHighlight,
    prepareObjects: prepareObjectsForMutation,
    onObjectsRemoved: markObjectsDeleted,
  });

  // ── Board theme & watermark (persisted per project, live-synced to everyone) ──
  const { themeConfig, theme, watermark, applyTheme, saveWatermark } = useBoardTheme({ project, projectId, plan: project?.plan_id || user?.subscription_plan || "free", applyAITransaction, setSettings });

  // Center the viewport on a specific object (health checker "Go to object")
  const handleGoToObject = useCallback((id) => {
    const o = objects.find(ob => ob.id === id);
    if (!o || o.x == null) return;
    const rect = document.querySelector("[data-canvas-bg]")?.getBoundingClientRect();
    if (!rect) return;
    setPan({ x: rect.width / 2 - (o.x + (o.w || 100) / 2) * zoom, y: rect.height / 2 - (o.y + (o.h || 60) / 2) * zoom });
    setSelectedIds([o.id]);
  }, [objects, zoom]);

  // ── My role in this project ──
  const projectCapabilities = project?.capabilities || {};
  const myRole = projectCapabilities.role
    ? projectCapabilities.role[0].toUpperCase() + projectCapabilities.role.slice(1)
    : "Viewer";
  const readOnly = projectCapabilities.canEdit !== true;
  const canComment = projectCapabilities.canComment === true;
  const canHostMeeting = projectCapabilities.canStartMeeting === true;

  // ── Graph Builder ──
  const openGraphBuilder = useCallback((id) => setShowGraphBuilder({ id: id || null }), []);
  const handleGraphSave = useCallback((spec, graphTitle) => {
    const editId = showGraphBuilder?.id;
    setShowGraphBuilder(null);
    if (editId) {
      updateObject(editId, { graphSpec: spec, title: graphTitle, __immediate: true });
      flashAIHighlight([editId]);
    } else {
      const id = Date.now().toString();
      addObject({ id, type: "graph", ...geometryAtCenter("graph"), title: graphTitle, graphSpec: spec });
      setSelectedIds([id]);
    }
  }, [showGraphBuilder, updateObject, addObject, geometryAtCenter, flashAIHighlight]);

  // ── Live meetings ──
  const meetingApi = useMeeting({ projectId, user });
  const presentationController = usePresentationController();
  useEffect(() => {
    presentationController.configureMeeting({
      meetingId: meetingApi.meeting?.id || null,
      joined: meetingApi.joined,
      isHost: meetingApi.isHost,
      broadcast: meetingApi.setPresentation,
    });
    return () => presentationController.configureMeeting(null);
  }, [meetingApi.isHost, meetingApi.joined, meetingApi.meeting?.id, meetingApi.setPresentation, presentationController]);
  useEffect(() => {
    const state = meetingApi.meeting?.presentation;
    if (!meetingApi.joined || meetingApi.isHost || !state?.active) {
      presentationController.stopFollowing();
      return;
    }
    const presentation = objectsRef.current.find((object) => object.id === state.objectId && object.type === "presentation");
    if (presentation) presentationController.follow(presentation, state.slideIndex);
  }, [meetingApi.isHost, meetingApi.joined, meetingApi.meeting?.presentation, presentationController]);
  const handleOpenMeeting = useCallback(async () => {
    if (!meetingApi.meeting) await meetingApi.startMeeting(`${project?.name || "Project"} meeting`);
    setShowMeetingPanel(true);
  }, [meetingApi, project?.name]);
  const handleJoinMeeting = useCallback(() => {
    if (!meetingApi.meeting) return;
    meetingApi.joinMeeting();
    setShowMeetingPanel(true);
    // Sync my viewport to the host's current view if they're presenting
    const host = presenceUsers.find(p => p.user_email === meetingApi.meeting.host_email);
    if (host?.presenting && host.view_zoom != null && host.view_cx != null) {
      const rect = document.querySelector("[data-canvas-bg]")?.getBoundingClientRect();
      if (rect) {
        const z = host.view_zoom || 1;
        setZoom(z);
        setPan({ x: rect.width / 2 - host.view_cx * z, y: rect.height / 2 - host.view_cy * z });
      }
    }
  }, [meetingApi, presenceUsers]);
  const handleAddRecordingToCanvas = useCallback((rec) => {
    const c = centerCoords();
    addObject({ id: Date.now().toString(), type: "video", x: c.x - 200, y: c.y - 120, w: 400, h: 240, src: rec.url, title: rec.name });
  }, [centerCoords, addObject]);

  // ── Make selected objects private to the current account (toggle) ──
  const handleToggleHiddenFromOthers = useCallback(() => {
    const sel = objects.filter(o => selectedIds.includes(o.id));
    if (!sel.length) return;
    const hide = sel.some(o => !o.hiddenFromOthers);
    commitObjects((previous) => previous.map((object) => selectedIds.includes(object.id)
      ? stampObjectPatch(object, { hiddenFromOthers: hide }, clientIdRef.current)
      : object));
  }, [objects, selectedIds, commitObjects]);

  const handleCreateComment = useCallback(async ({ body, canvasPos, objectId }) => {
    if (!canComment || !body?.trim()) return;
    const target = objectsRef.current.find((object) => object.id === objectId);
    const width = Math.abs(Number(target?.w || 100));
    const height = Math.abs(Number(target?.h || 60));
    const position = target ? {
      anchorKind: "object",
      localX: (canvasPos.x - Math.min(target.x, target.x + Number(target.w || width))) / Math.max(width, 1),
      localY: (canvasPos.y - Math.min(target.y, target.y + Number(target.h || height))) / Math.max(height, 1),
      lastWorldX: canvasPos.x,
      lastWorldY: canvasPos.y,
    } : { anchorKind: "canvas", worldX: canvasPos.x, worldY: canvasPos.y };
    try {
      await commentClient.create(projectId, { body: body.trim(), objectId: target?.id || null, position });
      await refreshComments();
      setShowComments(true);
    } catch (error) {
      console.error("Comment could not be created", error);
      setSaveStatus("failed");
    }
  }, [canComment, projectId, refreshComments]);

  // ── Presenter viewport broadcast: while presenting, share the viewport center
  // and zoom (canvas space, so followers on any screen size can mirror it).
  useEffect(() => {
    if (!presenceRecordRef.current) return;
    const t = setTimeout(() => {
      const el = document.querySelector("[data-canvas-bg]");
      const rect = el?.getBoundingClientRect();
      const payload = presenterMode && rect
        ? {
            presenting: true,
            view_cx: (-pan.x + rect.width / 2) / zoom,
            view_cy: (-pan.y + rect.height / 2) / zoom,
            view_zoom: zoom,
          }
        : { presenting: false };
      base44.entities.Presence.update(presenceRecordRef.current, payload).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [presenterMode, pan, zoom]);

  // Mirror a presenter's broadcast viewport onto my own screen
  const handleFollowView = useCallback((p) => {
    const el = document.querySelector("[data-canvas-bg]");
    const rect = el?.getBoundingClientRect();
    if (!rect) return;
    const z = p.view_zoom || 1;
    setZoom(z);
    setPan({ x: rect.width / 2 - p.view_cx * z, y: rect.height / 2 - p.view_cy * z });
  }, []);

  const handleManualSave = useCallback(async () => {
    const startedAt = performance.now();
    const result = await saveCanvas(objectsRef.current, true);
    const scope = { workspaceId: project?.workspace_id, projectId };
    if (result?.status === "cloud_saved") {
      void analyticsClient.capture("save_completed", { ...scope, properties: { source: "manual", duration_ms: Math.round(performance.now() - startedAt), operation_count: Number(result.operationCount) || 0, result: "cloud_saved" } });
    } else {
      void analyticsClient.capture("save_failed", { ...scope, properties: { source: "manual", reason_code: result?.status || "unknown", connection_state: connectivityStateRef.current } });
    }
    return result;
  }, [project?.workspace_id, projectId, saveCanvas]);

  const handleExportRecovery = useCallback(async () => {
    const recovery = await syncClient.exportRecovery(projectId);
    const url = URL.createObjectURL(recovery.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = recovery.filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [projectId]);

  const handleImportRecovery = useCallback(async (file) => {
    try {
      await syncClient.importRecovery(file, projectId);
      setIndependentPendingSync(true);
      await saveCanvas(objectsRef.current, false, true);
    } catch (error) {
      setSaveStatus("failed");
      setLoadError(error?.message || "The recovery file could not be imported.");
    }
  }, [projectId, saveCanvas]);

  const handleRetryRecovery = useCallback(async (operationId) => {
    try {
      await syncClient.retryQuarantined(projectId, operationId);
      setSyncRecoveryIssues(await syncClient.getRecoveryIssues(projectId));
      setIndependentPendingSync(true);
      await saveCanvas(objectsRef.current, false, true);
    } catch (error) {
      setSyncRecoveryIssues((current) => current.map((issue) => issue.operationId === operationId ? { ...issue, message: error?.message || "This saved change still needs repair before it can sync." } : issue));
      setSaveStatus("conflict");
    }
  }, [projectId, saveCanvas]);

  const handleRestoreVersion = useCallback((restoredObjects) => {
    const restored = reconcileStampedObjects(objectsRef.current, restoredObjects, clientIdRef.current);
    const nextTombstones = { ...tombstonesRef.current };
    restored.forEach((object) => { delete nextTombstones[object.id]; });
    tombstonesRef.current = nextTombstones;
    setTombstones(nextTombstones);
    replaceObjectsState(restored);
    saveCanvas(restored, true);
  }, [saveCanvas]);

  // Visible objects based on tag filter
  const visibleObjects = useMemo(() => activeTagFilter
    ? (objects || []).filter(o => !o.tags?.length || o.tags.some(t => t.id === activeTagFilter.id) || (o.type === "drawing" || o.type === "shape"))
    : (objects || []), [objects, activeTagFilter]);



  const handleUndo = useCallback(() => {
    const idx = historyIndexRef.current;
    if (idx > 0) {
      const newIdx = idx - 1;
      historyIndexRef.current = newIdx;
      setHistoryIndex(newIdx);
      const restored = reconcileStampedObjects(objectsRef.current, applyHistoryEntry(objectsRef.current, historyRef.current[newIdx], "undo"), clientIdRef.current);
      const nextTombstones = { ...tombstonesRef.current };
      const restoredIds = new Set(restored.map((object) => object.id));
      objectsRef.current.forEach((object) => { if (!restoredIds.has(object.id)) nextTombstones[object.id] = versionStamp(clientIdRef.current); });
      restored.forEach((object) => { delete nextTombstones[object.id]; });
      tombstonesRef.current = nextTombstones;
      setTombstones(nextTombstones);
      replaceObjectsState(restored);
      historyBaselineRef.current = restored.slice();
      setSelectedIds([]);
      saveCanvas(restored);
    }
  }, [saveCanvas]);

  const handleRedo = useCallback(() => {
    const idx = historyIndexRef.current;
    if (idx < historyRef.current.length) {
      const newIdx = idx + 1;
      historyIndexRef.current = newIdx;
      setHistoryIndex(newIdx);
      const restored = reconcileStampedObjects(objectsRef.current, applyHistoryEntry(objectsRef.current, historyRef.current[idx], "redo"), clientIdRef.current);
      const nextTombstones = { ...tombstonesRef.current };
      const restoredIds = new Set(restored.map((object) => object.id));
      objectsRef.current.forEach((object) => { if (!restoredIds.has(object.id)) nextTombstones[object.id] = versionStamp(clientIdRef.current); });
      restored.forEach((object) => { delete nextTombstones[object.id]; });
      tombstonesRef.current = nextTombstones;
      setTombstones(nextTombstones);
      replaceObjectsState(restored);
      historyBaselineRef.current = restored.slice();
      setSelectedIds([]);
      saveCanvas(restored);
    }
  }, [saveCanvas]);

  const handleZoomFit = useCallback(() => {
    const pos = objects.filter(o => o.x != null && o.y != null);
    if (!pos.length) { setZoom(1); setPan({ x: 0, y: 0 }); return; }
    const minX = Math.min(...pos.map(o => o.x)), minY = Math.min(...pos.map(o => o.y));
    const maxX = Math.max(...pos.map(o => o.x + (o.w||0))), maxY = Math.max(...pos.map(o => o.y + (o.h||0)));
    const W = maxX - minX + 80, H = maxY - minY + 80;
    const el = document.querySelector("[data-canvas-bg]");
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const z = Math.min(0.9, Math.min(width/W, height/H));
    setZoom(z);
    setPan({ x: (width - W*z)/2 - (minX-40)*z, y: (height - H*z)/2 - (minY-40)*z });
  }, [objects]);

  const handleFocusSelection = useCallback(() => {
    const bounds = boundingBoxForObjects(objects.filter((object) => selectedIds.includes(object.id)));
    const element = document.querySelector("[data-canvas-bg]");
    if (!bounds || !element) return;
    const { width, height } = element.getBoundingClientRect();
    const padding = isMobile ? 36 : 96;
    const nextZoom = Math.min(2, Math.max(0.1, Math.min(
      (width - padding * 2) / Math.max(bounds.w, 1),
      (height - padding * 2) / Math.max(bounds.h, 1),
    )));
    setZoom(nextZoom);
    setPan({
      x: width / 2 - (bounds.x + bounds.w / 2) * nextZoom,
      y: height / 2 - (bounds.y + bounds.h / 2) * nextZoom,
    });
  }, [isMobile, objects, selectedIds]);

  // Global canvas keyboard shortcuts (extracted to a hook)
  useCanvasShortcuts({
    readOnly, objects, selectedIds, setSelectedIds, setTool, setSelectAreaMode, setShowSearch,
    deleteSelected, handleManualSave, handleGroupSelected, handleZoomFit,
    handleUndo, handleRedo, handleCopy, handlePaste, handleDuplicate,
    addObject, centerCoords, stickyColor: theme.stickyColors[0],
  });

  const handleExport = async ({ format, quality, resolution, region, destination }) => {
    setShowExport(false);
    const saveResult = await saveCanvas(objectsRef.current, false, true);
    if (saveResult?.status && !["cloud_saved", "no_changes"].includes(saveResult.status)) {
      setSaveStatus("failed");
      setLoadError("Export paused because the latest board changes are not safely stored yet. Retry Save, then export again.");
      return;
    }
    const opts = {
      objects: objectsRef.current.filter((object) => !object.hiddenFromOthers),
      bgStyle: settings.bgStyle,
      region: region || null,
      resolution,
      format,
      quality,
      projectName: project?.name || "nexboard",
      watermark,
    };
    if (destination === "drive") {
      const { blob, fileName, mimeType } = await exportCanvasBlob(opts);
      setDriveSave({ blob, fileName, mimeType });
    } else {
      await doExport(opts);
    }
    setExportRegion(null);
  };

  const handleSelectAreaForExport = () => { setShowExport(false); setSelectAreaMode(true); };
  const handleAreaSelected = (region) => { setExportRegion(region); setSelectAreaMode(false); setShowExport(true); };

  const snapToGridFn = useCallback((x, y) => {
    if (!settings.snapToGrid) return { x, y };
    const g = 24;
    return { x: Math.round(x / g) * g, y: Math.round(y / g) * g };
  }, [settings.snapToGrid]);

  if (loading) {
    return (
      <ThemeScope>
        <div className="h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <img src="/nexboard-logo-192.png" alt="NexBoard" className="w-10 h-10 object-contain mx-auto mb-4" />
            <p className="text-sm text-gray-500">Loading workspace...</p>
          </div>
        </div>
      </ThemeScope>
    );
  }

  if (loadError) {
    return (
      <ThemeScope>
        <div className="min-h-[100dvh] bg-gray-50 grid place-items-center p-5">
          <div className="w-full max-w-md rounded-3xl border border-red-100 bg-white p-7 text-center shadow-xl">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-red-50 text-xl">!</div>
            <h1 className="text-xl font-black text-gray-900">Workspace unavailable</h1>
            <p className="mt-2 text-sm leading-6 text-gray-500">{loadError}</p>
            <div className="mt-6 flex justify-center gap-2"><button onClick={loadProject} className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-bold text-white">Try again</button><button onClick={() => navigate(createPageUrl("Dashboard"))} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-600">Dashboard</button></div>
          </div>
        </div>
      </ThemeScope>
    );
  }

  // In presenter mode, show canvas with restricted interactions + presenter bar
  // Users can play media but cannot edit
  if (presenterMode) {
    return (
      <ThemeScope>
      <div className="h-screen overflow-hidden bg-gray-50 relative" data-presenter-mode="true">
        <CanvasBoard
            projectId={project?.id || projectId}
            workspaceId={project?.workspace_id}
            objects={visibleObjects}
            selectedIds={[]}
            onSelectIds={() => {}}
            onUpdateObject={() => {}}
            onDeleteObject={() => {}}
            onAddObject={() => {}}
            tool="select"
            zoom={zoom}
            onZoomChange={setZoom}
            pan={pan}
            onPanChange={setPan}
            drawColor={drawColor}
            drawSize={drawSize}
            eraserMode={eraserMode}
            presenceUsers={[]}
            onCursorMove={() => {}}
            currentUserId={user?.id}
            bgStyle={settings.bgStyle}
            selectAreaMode={false}
            onAreaSelected={() => {}}
            snapToGrid={false}
            onHoveredIdsChange={() => {}}
            onDragStart={() => {}}
            onDragEnd={() => {}}
            onMoveGroupChildren={() => {}}
            onUngroup={() => {}}
            presenterLaserActive={presenterLaserActive}
            presenterMode={true}
            isDark={isDark}
            performanceMode={adaptivePerformance.mode}
          />
        <PresenterMode
          frames={frames}
          activeFrameId={activeFrameId}
          onSwitchFrame={handleSwitchFrame}
          onExit={() => { setPresenterMode(false); setPresenterLaserActive(false); }}
          onLaserActiveChange={setPresenterLaserActive}
          onOpenMeeting={canHostMeeting ? handleOpenMeeting : undefined}
          meetingActive={!!meetingApi.meeting}
        />
        <MeetingLayer
          meetingApi={meetingApi}
          user={user}
          canEditSharedNotes={canHostMeeting}
          showPanel={showMeetingPanel}
          onClosePanel={() => setShowMeetingPanel(false)}
          onJoin={handleJoinMeeting}
          onAddRecordingToCanvas={handleAddRecordingToCanvas}
        />
        <WatermarkOverlay watermark={watermark} context="presentation" />
      </div>
      </ThemeScope>
    );
  }

  return (
    <ThemeScope>
    <div data-canvas-app="true" className="flex flex-col bg-gray-50 overflow-hidden" style={{ height: "var(--nexboard-visual-height, 100dvh)" }}>
      <style>{`
        @keyframes docExpand { from { opacity:0; transform:scale(0.85) } to { opacity:1; transform:scale(1) } }
        @keyframes fadeSlideIn { from { opacity:0; transform:translateX(-6px) } to { opacity:1; transform:translateX(0) } }
        @keyframes fadeIn { from { opacity:0 } to { opacity:1 } }
        @keyframes popIn { from { opacity:0; transform:scale(0.9) } to { opacity:1; transform:scale(1) } }
        @keyframes canvasFadeIn { from { opacity:0; transform:scale(0.98) } to { opacity:1; transform:scale(1) } }
      `}</style>

      <OfflineBanner
        isOnline={independentBackend ? independentOnline : isOnline}
        connectionState={independentBackend ? backendConnectivity.state : (isOnline ? "online" : "browser_offline")}
        hasPendingSync={independentBackend ? independentPendingSync : hasPendingSync}
        isSyncing={independentBackend ? independentSyncing : isSyncing}
        reconnectNotice={independentBackend ? independentReconnectNotice : reconnectNotice}
        onSyncNow={independentBackend ? () => saveCanvas(objectsRef.current, false, true) : syncPendingDraft}
      />

      <CanvasHeader
        project={project}
        onSave={handleManualSave}
        onBack={() => navigate(createPageUrl("Dashboard"))}
        user={user}
        zoom={zoom}
        onZoomChange={setZoom}
        showSidebar={showSidebar}
        onToggleSidebar={() => setShowSidebar(s => !s)}
        presenceUsers={presenceUsers.filter(p => p.user_email !== user?.email)}
        onExport={() => setShowExport(true)}
        onZoomFit={handleZoomFit}
        showSettings={showSettings}
        onToggleSettings={() => setShowSettings(s => !s)}
        settings={settings}
        onSettingsChange={setSettings}
        showAssets={showAssets}
        onToggleAssets={() => setShowAssets(s => !s)}
        showVersionHistory={showVersionHistory}
        onToggleVersionHistory={() => setShowVersionHistory(s => !s)}
        showChat={showChat}
        onToggleChat={() => setShowChat(s => !s)}
        showComments={showComments}
        onToggleComments={() => setShowComments(s => !s)}
        commentCount={allComments.filter(c => c.object_id).length}
        showTags={showTags}
        onToggleTags={() => setShowTags(s => !s)}
        showAI={showAI}
        onToggleAI={() => setShowAI(s => !s)}
        presenterMode={presenterMode}
        onTogglePresenter={() => setPresenterMode(s => !s)}
        onShowShortcuts={() => setShowShortcuts(true)}
        onSaveTemplate={() => setShowSaveTemplate(true)}
        onRestartTutorial={() => setShowTutorial(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length}
        objects={objects}
        onSnapToUser={handleSnapToUser}
        meeting={meetingApi.meeting}
        meetingJoined={meetingApi.joined}
        meetingParticipantCount={meetingApi.participants.length}
        onJoinMeeting={handleJoinMeeting}
        onOpenBranding={() => { setShowSettings(false); setShowThemes(true); }}
      />

      <div className="flex flex-col flex-1 overflow-hidden" style={frameTransitioning ? { opacity: 0, transition: "opacity 0.18s ease" } : { opacity: 1, transition: "opacity 0.18s ease" }}>
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {!readOnly && !isMobile && <CanvasToolbar
          tool={tool}
          onToolChange={setTool}
          drawColor={drawColor}
          onColorChange={setDrawColor}
          drawSize={drawSize}
          onSizeChange={setDrawSize}
          drawFillColor={drawFillColor}
          onFillColorChange={setDrawFillColor}
          eraserMode={eraserMode}
          onEraserModeChange={setEraserMode}
          onAddSticky={() => addObject({ id: Date.now().toString(), type: "sticky", ...geometryAtCenter("sticky"), text: "", color: theme.stickyColors[0] })}
          onAddTextbox={() => addObject({ id: Date.now().toString(), type: "textbox", ...geometryAtCenter("textbox"), text: "", fontSize: 16, color: "#111827" })}
          onAddDoc={() => addObject({ id: Date.now().toString(), type: "doc", ...geometryAtCenter("doc"), title: "Untitled Document", content: "" })}
          onAddSheet={() => addObject({ id: Date.now().toString(), type: "sheet", ...geometryAtCenter("sheet"), title: "Untitled Sheet", rows: [] })}
          onAddChecklist={() => addObject({ id: Date.now().toString(), type: "checklist", ...geometryAtCenter("checklist"), title: "Checklist", items: [] })}
          onAddTask={() => addObject({ id: Date.now().toString(), type: "task", ...geometryAtCenter("task"), title: "New Task", description: "", status: "not_started", priority: "normal", assignee: "", due_date: "", start_date: "", completed: false, completion: 0, tags: [], subtasks: [], dependencies: [], attachments: [], created_by: user?.email || "", created_at: new Date().toISOString() })}
          selectedIds={selectedIds}
          onDeleteSelected={deleteSelected}
          onAddImage={addObject}
          userPlan={project?.plan_id || user?.subscription_plan || "free"}
          user={user}
          onGroupSelected={handleGroupSelected}
          onUngroupSelected={handleUngroupSelected}
          selectedHasGroup={selectedHasGroup}
          onAddTimeline={addProjectPlan}
          onAddGraph={() => openGraphBuilder(null)}
          onAddCode={() => addObject({ id: Date.now().toString(), type: "code", ...geometryAtCenter("code"), title: "Code", language: "javascript", code: "// Write your code here\n" })}
          onAddWidget={(widgetType) => {
            if (widgetType === "timer") addObject({ id: Date.now().toString(), type: "widget", widgetType: "timer", ...geometryAtCenter("widget", "timer"), duration: 300, elapsed: 0, running: false, mode: "countdown" });
            if (widgetType === "poll") addObject({ id: Date.now().toString(), type: "widget", widgetType: "poll", ...geometryAtCenter("widget", "poll"), question: "What do you think?", options: [{id:"o1",text:"Option A",votes:0},{id:"o2",text:"Option B",votes:0}] });
          }}
          onRecordVoiceNote={() => {
            const c = centerCoords();
            setVoiceRecorderCoords({ x: c.x - 150, y: c.y - 60 });
            setShowVoiceRecorder(true);
          }}
        />}


        <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
          <CanvasBoard
            projectId={project?.id || projectId}
            workspaceId={project?.workspace_id}
            objects={visibleObjects}
            selectedIds={selectedIds}
            onSelectIds={setSelectedIds}
            onUpdateObject={readOnly ? () => {} : updateObject}
            onDeleteObject={readOnly ? () => {} : deleteObject}
            onAddObject={readOnly ? () => {} : addObject}
            onReplaceDrawings={readOnly ? () => {} : replaceDrawingsDuringTransform}
            tool={readOnly ? "hand" : tool}
            zoom={zoom}
            onZoomChange={setZoom}
            pan={pan}
            onPanChange={setPan}
            drawColor={drawColor}
            drawSize={drawSize}
            drawFillColor={drawFillColor}
            eraserMode={eraserMode}
            presenceUsers={settings.showCursors !== false ? presenceUsers : []}
            onCursorMove={updateCursor}
            currentUserId={user?.email}
            bgStyle={settings.bgStyle}
            selectAreaMode={selectAreaMode}
            onAreaSelected={handleAreaSelected}
            snapToGrid={settings.snapToGrid}
            onHoveredIdsChange={setHoveredIdsForDelete}
            onDragStart={readOnly ? () => {} : handleDragStart}
            onDragEnd={readOnly ? () => {} : handleDragEnd}
            onMoveGroupChildren={readOnly ? () => {} : handleMoveGroupChildren}
            onUngroup={readOnly ? () => {} : handleUngroup}
            presenterLaserActive={presenterLaserActive}
            isDark={isDark}
            aiHighlightIds={aiHighlightIds}
            onOpenTaskDetails={setTaskDetailsId}
            onConvertRequest={() => setShowConvertModal(true)}
            onArrangeRequest={handleArrange}
            onLayerRequest={readOnly ? () => {} : handleLayerSelected}
            onLinkRequest={() => setShowLinkModal(true)}
            onOpenGraphBuilder={openGraphBuilder}
            onToggleHiddenFromOthers={readOnly ? () => {} : handleToggleHiddenFromOthers}
            onAddComment={canComment ? handleCreateComment : null}
            presenterMode={readOnly}
            multiSelectMode={multiSelectMode}
            performanceMode={adaptivePerformance.mode}
          />
          <CommentIndicators
            comments={allComments}
            objects={visibleObjects}
            pan={pan}
            zoom={zoom}
            onOpen={() => setShowComments(true)}
          />
          <SaveStatusIndicator
            status={saveStatus}
            revision={canvasRevision}
            hasPendingSync={independentBackend ? independentPendingSync : hasPendingSync}
            isOnline={independentBackend ? independentOnline : isOnline}
            connectionState={independentBackend ? backendConnectivity.state : (isOnline ? "online" : "browser_offline")}
            onRetry={() => saveCanvas(objects, false, true)}
            onExportRecovery={independentBackend ? handleExportRecovery : undefined}
            onImportRecovery={independentBackend ? handleImportRecovery : undefined}
            recoveryIssues={independentBackend ? syncRecoveryIssues : []}
            onRetryRecovery={independentBackend ? handleRetryRecovery : undefined}
          />
          {!readOnly && isMobile && (
            <MobileToolbar
              tool={tool}
              onToolChange={setTool}
              drawColor={drawColor}
              onColorChange={setDrawColor}
              drawSize={drawSize}
              onSizeChange={setDrawSize}
              drawFillColor={drawFillColor}
              onFillColorChange={setDrawFillColor}
              eraserMode={eraserMode}
              onEraserModeChange={setEraserMode}
              onUndo={handleUndo}
              onRedo={handleRedo}
              multiSelectMode={multiSelectMode}
              onToggleMultiSelect={() => setMultiSelectMode((value) => !value)}
              canUndo={historyIndex > 0}
              canRedo={historyIndex < history.length}
              canOpenProperties={selectedIds.length === 1}
              onOpenProperties={() => setShowMobileProperties(true)}
              onAddSticky={() => addObject({ id: Date.now().toString(), type: "sticky", ...geometryAtCenter("sticky"), text: "", color: theme.stickyColors[0] })}
              onAddTextbox={() => addObject({ id: Date.now().toString(), type: "textbox", ...geometryAtCenter("textbox"), text: "", fontSize: 16, color: "#111827" })}
              drawerActions={[
                { group: "Shapes", label: "Rectangle", Icon: Layers, onSelect: () => setTool("rect") },
                { group: "Shapes", label: "Circle", Icon: Circle, onSelect: () => setTool("circle") },
                { group: "Shapes", label: "Arrow", Icon: ArrowRight, onSelect: () => setTool("arrow") },
                { group: "Shapes", label: "Line", Icon: Minus, onSelect: () => setTool("line") },
                { group: "Create", label: "Checklist", Icon: CheckSquare, onSelect: () => addObject({ id: Date.now().toString(), type: "checklist", ...geometryAtCenter("checklist"), title: "Checklist", items: [] }) },
                { group: "Create", label: "Task", Icon: ListTodo, onSelect: () => addObject({ id: Date.now().toString(), type: "task", ...geometryAtCenter("task"), title: "New Task", status: "not_started", priority: "normal", subtasks: [], created_by: user?.email || "", created_at: new Date().toISOString() }) },
                { group: "Create", label: "Document", Icon: FileText, onSelect: () => addObject({ id: Date.now().toString(), type: "doc", ...geometryAtCenter("doc"), title: "Untitled Document", content: "" }) },
                { group: "Data", label: "Sheet", Icon: Table, onSelect: () => addObject({ id: Date.now().toString(), type: "sheet", ...geometryAtCenter("sheet"), title: "Untitled Sheet", rows: [] }) },
                { group: "Data", label: "Graph", Icon: BarChart3, onSelect: () => openGraphBuilder(null) },
                { group: "Data", label: "Project Plan", Icon: Layers, onSelect: addProjectPlan },
                { group: "Developer", label: "Code", Icon: Code2, onSelect: () => addObject({ id: Date.now().toString(), type: "code", ...geometryAtCenter("code"), title: "Code", language: "javascript", code: "" }) },
                { group: "Create", label: "Timer", Icon: Timer, onSelect: () => addObject({ id: Date.now().toString(), type: "widget", widgetType: "timer", ...geometryAtCenter("widget", "timer"), duration: 300, elapsed: 0, running: false, mode: "countdown" }) },
                { group: "Create", label: "Poll", Icon: Vote, onSelect: () => addObject({ id: Date.now().toString(), type: "widget", widgetType: "poll", ...geometryAtCenter("widget", "poll"), question: "What do you think?", options: [{id:"o1",text:"Option A",votes:0},{id:"o2",text:"Option B",votes:0}] }) },
                { group: "Media", label: "Voice note", Icon: Mic, onSelect: () => { const c = centerCoords(); setVoiceRecorderCoords({ x: c.x - 150, y: c.y - 60 }); setShowVoiceRecorder(true); } },
                { group: "Media", label: "Assets", Icon: ImageIcon, onSelect: () => setShowAssets(true) },
                { group: "Structure", label: "Layers", Icon: Layers, onSelect: () => setShowSidebar(true) },
                { group: "Collaboration", label: "Comments", Icon: MessageSquare, onSelect: () => setShowComments(true) },
                { group: "Collaboration", label: "Chat", Icon: MessageSquare, onSelect: () => setShowChat(true) },
                { group: "AI", label: "Valentara AI", Icon: Sparkles, onSelect: () => setShowAI(true) },
                { group: "Board settings", label: "History", Icon: History, onSelect: () => setShowVersionHistory(true) },
                { group: "Present", label: "Search", Icon: SearchIcon, onSelect: () => setShowSearch(true) },
                { group: "Present", label: "Present", Icon: Presentation, onSelect: () => setPresenterMode(true) },
                { group: "Present", label: "Export", Icon: Download, onSelect: () => setShowExport(true) },
              ]}
            />
          )}
          {!readOnly && isMobile && showMobileProperties && selectedIds.length === 1 && (
            <MobilePropertiesSheet
              object={objects.find((object) => object.id === selectedIds[0])}
              onUpdate={updateObject}
              onClose={() => setShowMobileProperties(false)}
            />
          )}
          {!readOnly && selectedIds.length >= 2 && (
            <SelectionToolbar
              count={selectedIds.length}
              onGroup={handleGroupSelected}
              onDuplicate={handleDuplicate}
              onDelete={deleteSelected}
              onFocus={handleFocusSelection}
              onToggleHiddenFromOthers={handleToggleHiddenFromOthers}
              onClear={() => setSelectedIds([])}
            />
          )}
          {theme.canvasColor && <style>{`[data-canvas-bg]{background:${theme.canvasColor} !important} [data-canvas-bg] > div:first-child{background:${theme.canvasColor} !important}`}</style>}
          <WatermarkOverlay watermark={watermark} context="canvas" />
          <FollowPresenterBanner
            presenceUsers={presenceUsers}
            currentUserEmail={user?.email}
            onFollowView={handleFollowView}
            onJoinMeeting={handleJoinMeeting}
            onLeaveMeeting={() => { meetingApi.leaveMeeting(); setShowMeetingPanel(false); }}
          />
          {showSearch && (
            <CanvasSearch
              projectId={projectId}
              objects={objects}
              pan={pan}
              zoom={zoom}
              onPanChange={setPan}
              selectedIds={selectedIds}
              onClose={() => setShowSearch(false)}
            />
          )}
          <LinkBadges
            objects={visibleObjects}
            links={canvasLinks}
            pan={pan}
            zoom={zoom}
            onSyncNow={handleLinkSyncNow}
            onDisconnect={handleDisconnectLink}
          />
          {layoutPreview && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 bg-white border border-gray-200 rounded-2xl shadow-2xl px-4 py-2.5 flex items-center gap-3"
              style={{ animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
              <span className="text-xs font-semibold text-gray-700">Layout preview</span>
              <button onClick={applyLayoutPreview}
                className="px-3 py-1.5 rounded-xl text-white text-xs font-semibold hover:shadow-md transition-all"
                style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Apply
              </button>
              <button onClick={cancelLayoutPreview}
                className="px-3 py-1.5 rounded-xl border border-gray-200 text-gray-500 text-xs font-semibold hover:bg-gray-50 transition-colors">
                Cancel
              </button>
            </div>
          )}
        </div>



        <Suspense fallback={<OverlayFallback />}>
        {showSidebar && (
          <CanvasSidebar
            objects={objects}
            selectedIds={selectedIds}
            onSelectIds={setSelectedIds}
            onUpdateObject={updateObject}
            onDeleteObject={deleteObject}
            onGoToObject={handleGoToObject}
          />
        )}

        {showVersionHistory && (
          <VersionHistory
            projectId={projectId}
            onRestore={handleRestoreVersion}
            onClose={() => setShowVersionHistory(false)}
          />
        )}

        {showAssets && (
          <AssetLibrary
            onAddImage={addObject}
            onClose={() => setShowAssets(false)}
            pan={pan}
            zoom={zoom}
            user={user}
            userPlan={project?.plan_id || user?.subscription_plan || "free"}
          />
        )}

        {showTags && (
          <TagPanel
            objects={objects}
            selectedIds={selectedIds}
            onUpdateObject={updateObject}
            onClose={() => setShowTags(false)}
            activeTagFilter={activeTagFilter}
            onTagFilterChange={setActiveTagFilter}
          />
        )}

        {showChat && (
          <ChatPanel
            projectId={projectId}
            user={user}
            onClose={() => setShowChat(false)}
          />
        )}

        {showComments && (
          <CommentPanel
            projectId={projectId}
            user={user}
            objects={objects}
            comments={allComments}
            onCommentsChange={setAllComments}
            canComment={canComment}
            onClose={() => setShowComments(false)}
          />
        )}

        {showShortcuts && <ShortcutsPanel onClose={() => setShowShortcuts(false)} />}

        {showGraphBuilder && (
          <GraphBuilder
            objects={objects}
            initial={showGraphBuilder.id ? objects.find(o => o.id === showGraphBuilder.id) : null}
            onSave={handleGraphSave}
            onClose={() => setShowGraphBuilder(null)}
          />
        )}

        <MeetingLayer
          meetingApi={meetingApi}
          user={user}
          canEditSharedNotes={canHostMeeting}
          showPanel={showMeetingPanel}
          onClosePanel={() => setShowMeetingPanel(false)}
          onJoin={handleJoinMeeting}
          onAddRecordingToCanvas={handleAddRecordingToCanvas}
        />

        {showThemes && (
          <ThemePanel themeConfig={themeConfig} plan={project?.plan_id || user?.subscription_plan || "free"} readOnly={readOnly}
            onApplyTheme={applyTheme} onSaveWatermark={saveWatermark}
            onUpgrade={(p) => setShowUpgradeFeature({ feature: "Custom themes & branding", plan: p })}
            onClose={() => setShowThemes(false)} />
        )}
        {showUpgradeFeature && (
          <UpgradeModal feature={showUpgradeFeature.feature} requiredPlan={showUpgradeFeature.plan} onClose={() => setShowUpgradeFeature(null)} />
        )}
        <OnboardingCoach user={user} objects={objects} showAI={showAI} />

        {showConvertModal && (
          <ConvertModal
            objects={objects.filter(o => selectedIds.includes(o.id))}
            onConvert={(target, handling) => { setShowConvertModal(false); handleConvert(target, handling); }}
            onClose={() => setShowConvertModal(false)}
          />
        )}

        {showLinkModal && selectedIds.length === 2 && (
          <LinkObjectsModal
            a={objects.find(o => o.id === selectedIds[0])}
            b={objects.find(o => o.id === selectedIds[1])}
            onCreate={(link) => { setShowLinkModal(false); handleCreateLink(link); }}
            onClose={() => setShowLinkModal(false)}
          />
        )}
        {showSaveTemplate && <SaveTemplateModal projectId={projectId} objects={objects} onClose={() => setShowSaveTemplate(false)} />}

        {showAI && (
          <ValentaraAIPanelV2
            project={project}
            objects={objects}
            selectedIds={selectedIds}
            onClose={() => setShowAI(false)}
            userPlan={project?.plan_id || user?.subscription_plan || "free"}
            onAddObject={addObject}
            onUpdateObject={updateObject}
            onApplyBulkPositions={applyBulkPositions}
            centerCoords={centerCoords}
            user={user}
            projectId={projectId}
            pan={pan}
            zoom={zoom}
            activeTool={tool}
            comments={allComments}
            meetingMessages={meetingApi.joined ? meetingApi.messages : []}
            onTransaction={applyAITransaction}
            onHighlight={flashAIHighlight}
            bgStyle={settings.bgStyle}
          />
        )}

        {objects.some((object) => object.type === "pdf") && (
          <PdfReaderHost
            objects={objects}
            projectId={projectId}
            user={user}
            myRole={myRole}
            onAddObject={addObject}
          />
        )}

        {taskDetailsId && (
          <TaskDetailsPanel
            task={objects.find(o => o.id === taskDetailsId && o.type === "task")}
            allObjects={objects}
            collaborators={presenceUsers}
            onUpdate={updateObject}
            onDelete={(id) => { deleteObject(id); setTaskDetailsId(null); }}
            onAddObject={addObject}
            onClose={() => setTaskDetailsId(null)}
          />
        )}
        </Suspense>


      </div>
        <FrameStrip
          frames={frames}
          activeFrameId={activeFrameId}
          onSwitchFrame={handleSwitchFrame}
          onAddFrame={handleAddFrame}
          onDeleteFrame={handleDeleteFrame}
          onRenameFrame={handleRenameFrame}
        />
      </div>

      <Suspense fallback={<OverlayFallback />}>
      {showTutorial && (
        <CanvasTutorial onFinish={() => setShowTutorial(false)} />
      )}

      {showExport && (
        <ExportModal
          projectId={independentBackend ? projectId : undefined}
          selectedIds={selectedIds}
          onClose={() => setShowExport(false)}
          onExport={handleExport}
          onPreparePackage={handleManualSave}
          onSelectArea={handleSelectAreaForExport}
          exportRegion={exportRegion}
          userPlan={project?.plan_id || user?.subscription_plan || "free"}
        />
      )}

      {driveSave && (
        <DriveSaveModal
          blob={driveSave.blob}
          fileName={driveSave.fileName}
          mimeType={driveSave.mimeType}
          user={user}
          onClose={() => setDriveSave(null)}
        />
      )}

      {showVoiceRecorder && (
        <VoiceNoteRecorder
          isOpen={showVoiceRecorder}
          onClose={() => setShowVoiceRecorder(false)}
          onSave={async (voiceData) => {
            const record = await base44.entities.VoiceNote.create({
              ...voiceData,
              project_id: projectId,
              recorded_by: user?.email || "",
            });
            const voiceNote = {
              id: Date.now().toString(),
              type: "voicenote",
              ...voiceData,
              project_id: projectId,
              voice_note_id: record?.id || null,
              w: 300,
              h: 120,
            };
            addObject(voiceNote);
          }}
          projectId={projectId}
          user={user}
          userPlan={project?.plan_id || user?.subscription_plan || "free"}
          canvasCoords={voiceRecorderCoords}
        />
      )}
      </Suspense>
    </div>
    </ThemeScope>
  );
}
