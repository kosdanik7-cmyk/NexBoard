import React, { useState } from "react";
import { AlertTriangle, ChevronLeft, CloudOff, Save, Users, ZoomIn, ZoomOut, Layers, Download, Maximize2, Settings, Image, Clock, MessageCircle, Monitor, Bookmark, RotateCcw, RotateCw, MoreHorizontal, X, Keyboard, Bot, MessageSquare, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import SettingsPanel from "./SettingsPanel";
import NotificationBell from "./NotificationBell";
import ClickUpMenu from "./clickup/ClickUpMenu";
import CollaboratorAvatars from "./CollaboratorAvatars";
import ShareMenu from "./ShareMenu";

export default function CanvasHeader({
  project, onSave, onBack, user, zoom, onZoomChange,
  showSidebar, onToggleSidebar, presenceUsers, onExport, onZoomFit,
  showSettings, onToggleSettings, settings, onSettingsChange,
  showAssets, onToggleAssets,
  showVersionHistory, onToggleVersionHistory,
  showChat, onToggleChat,
  showComments, onToggleComments,
  commentCount,
  showTags, onToggleTags,
  showAI, onToggleAI,
  presenterMode, onTogglePresenter,
  onShowShortcuts,
  onSaveTemplate,
  onRestartTutorial,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  objects,
  onSnapToUser,
  meeting,
  meetingJoined,
  meetingParticipantCount,
  onJoinMeeting,
  onOpenBranding,
}) {
  const [saveResult, setSaveResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showClickUp, setShowClickUp] = useState(false);
  const [showMeetingPop, setShowMeetingPop] = useState(false);
  const [showMobileActions, setShowMobileActions] = useState(false);
  const navigate = useNavigate();

  const handleSave = async () => {
    setSaving(true);
    const result = await onSave();
    setSaving(false);
    setSaveResult(result?.status || "failed");
    setTimeout(() => setSaveResult(null), 2600);
  };

  const color = user?.profile_color || "#8b5cf6";
  const initials = (user?.full_name || user?.email || "U").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  const runMobileAction = (action) => {
    setShowMobileActions(false);
    action?.();
  };

  const mobileActions = [
    { label: "Undo", Icon: RotateCcw, action: onUndo, disabled: !canUndo },
    { label: "Redo", Icon: RotateCw, action: onRedo, disabled: !canRedo },
    { label: "Fit board", Icon: Maximize2, action: onZoomFit },
    { label: "Layers", Icon: Layers, action: onToggleSidebar, active: showSidebar },
    { label: "Assets", Icon: Image, action: onToggleAssets, active: showAssets },
    { label: "History", Icon: Clock, action: onToggleVersionHistory, active: showVersionHistory },
    { label: "Comments", Icon: MessageSquare, action: onToggleComments, active: showComments, badge: commentCount },
    { label: "Team chat", Icon: MessageCircle, action: onToggleChat, active: showChat },
    { label: "Valentara AI", Icon: Bot, action: onToggleAI, active: showAI },
    { label: "Present", Icon: Monitor, action: onTogglePresenter, active: presenterMode },
    { label: "Export", Icon: Download, action: onExport },
    { label: "Save template", Icon: Bookmark, action: onSaveTemplate },
    { label: "Shortcuts", Icon: Keyboard, action: onShowShortcuts },
    { label: "Settings", Icon: Settings, action: onToggleSettings, active: showSettings },
  ].filter((item) => item.action);

  return (
    <>
    <header className="bg-white border-b border-gray-100 flex items-center px-2 sm:px-4 py-2 sm:py-2.5 gap-1.5 sm:gap-3 z-30 flex-shrink-0 min-w-0">
      <button onClick={onBack} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors text-gray-500">
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="hidden sm:flex items-center gap-2">
        <img src="/nexboard-logo-192.png" alt="NexBoard" className="w-6 h-6 object-contain" />
        <span className="font-bold text-sm text-gray-900 hidden sm:block">NexBoard</span>
      </div>

      <div className="hidden sm:block w-px h-5 bg-gray-200" />
      <span className="text-xs sm:text-sm font-semibold text-gray-700 truncate max-w-[28vw] sm:max-w-xs">{project?.name || "Untitled board"}</span>

      <div className="flex-1" />

      <button onClick={() => setShowMobileActions(true)} className="md:hidden grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl bg-gray-100 text-gray-600" title="Board actions" aria-label="Open all board actions">
        <MoreHorizontal className="w-5 h-5" />
      </button>

      <div className="hidden md:flex items-center gap-1">
      {/* Undo/Redo buttons */}
      <button
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
        className="p-2 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed hover:bg-gray-100 text-gray-500"
      >
        <RotateCcw className="w-4 h-4" />
      </button>
      <button
        onClick={onRedo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z)"
        className="p-2 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed hover:bg-gray-100 text-gray-500"
      >
        <RotateCw className="w-4 h-4" />
      </button>

      {/* Presence avatars — active glow, overflow dropdown, hover cards, click-to-snap */}
      <CollaboratorAvatars users={presenceUsers} onSnap={onSnapToUser} />

      {/* Zoom controls */}
      <div className="flex items-center gap-1 bg-gray-50 rounded-lg border border-gray-200 px-2 py-1">
        <button onClick={() => onZoomChange(z => Math.max(0.15, z - 0.1))} className="p-1 hover:text-gray-900 text-gray-500 transition-colors">
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          className="text-xs font-mono text-gray-600 w-12 text-center hover:text-purple-600 transition-colors"
          onClick={() => onZoomChange(1)}
          title="Reset zoom (click for 100%)"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button onClick={() => onZoomChange(z => Math.min(4, z + 0.1))} className="p-1 hover:text-gray-900 text-gray-500 transition-colors">
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>

      <button
        onClick={onToggleSidebar}
        title="Layers"
        className={`p-2 rounded-lg transition-colors ${showSidebar ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}
      >
        <Layers className="w-4 h-4" />
      </button>

      {/* Zoom fit */}
      {onZoomFit && (
        <button onClick={onZoomFit} title="Fit all objects" className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors hover:scale-110 transition-transform">
          <Maximize2 className="w-4 h-4" />
        </button>
      )}

      {/* Assets */}
      <button onClick={onToggleAssets} title="Asset Library"
        className={`p-2 rounded-lg transition-all hover:scale-110 ${showAssets ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}>
        <Image className="w-4 h-4" />
      </button>

      {/* Version History */}
      <button onClick={onToggleVersionHistory} title="Version History"
        className={`p-2 rounded-lg transition-all hover:scale-110 ${showVersionHistory ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}>
        <Clock className="w-4 h-4" />
      </button>

      {/* Valentara AI */}
      <button onClick={onToggleAI} title="Valentara AI"
        className={`flex items-center px-3.5 py-1.5 rounded-xl transition-all text-xs font-bold text-white shadow-md hover:opacity-90 hover:scale-105 border border-white/20`}
        style={{ background: showAI ? "linear-gradient(135deg, #5b21b6, #1e3a5f)" : "linear-gradient(135deg, #7c3aed, #1e3a5f)", boxShadow: "0 2px 12px rgba(124,58,237,0.35)" }}>
        <span>Valentara AI</span>
      </button>

      {/* Save as Template */}
      {onSaveTemplate && (
        <button onClick={onSaveTemplate} title="Save as Template"
          className="p-2 rounded-lg transition-all hover:scale-110 hover:bg-amber-50 text-gray-500 hover:text-amber-600">
          <Bookmark className="w-4 h-4" />
        </button>
      )}

      {/* ClickUp Power Menu */}
      <button onClick={() => setShowClickUp(true)} title="ClickUp"
        className="group flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-xl transition-all hover:scale-105 text-xs font-bold text-gray-700 border border-pink-200/70 shadow-sm"
        style={{ background: "linear-gradient(135deg, #fff0f7 0%, #fff3e8 45%, #eef2ff 100%)", boxShadow: "0 2px 10px rgba(236,72,153,0.18)" }}>
        <span className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shadow-sm">
          <img src="/clickup-icon.svg" alt="ClickUp" className="w-4 h-4 object-contain" />
        </span>
        <span className="hidden md:block">ClickUp</span>
      </button>

      {/* Notifications */}
      <NotificationBell user={user} />

      {/* Chat */}
      <button onClick={onToggleChat} title="Team Chat"
        className={`p-2 rounded-lg transition-all hover:scale-110 ${showChat ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}>
        <MessageCircle className="w-4 h-4" />
      </button>

      {/* Export */}
      {onExport && (
        <button onClick={onExport} title="Export" className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-all hover:scale-110">
          <Download className="w-4 h-4" />
        </button>
      )}

      {/* Presenter Mode + live meeting indicator */}
      <div className="relative">
        <button
          onClick={() => {
            if (meeting && !presenterMode && !meetingJoined) { setShowMeetingPop(s => !s); return; }
            setShowMeetingPop(false);
            onTogglePresenter();
          }}
          title={meeting ? "Live meeting in progress" : "Presenter Mode"}
          className={`relative p-2 rounded-lg transition-all hover:scale-110 ${presenterMode ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}>
          <Monitor className="w-4 h-4" />
          {meeting && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white"
              style={{ animation: "livePulse 1.6s ease-in-out infinite" }} />
          )}
        </button>
        {showMeetingPop && meeting && (
          <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-gray-200 shadow-2xl z-50 p-3 space-y-2" style={{ animation: "popIn 0.15s ease" }}>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 text-[9px] font-bold text-red-500 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-full flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" style={{ animation: "livePulse 1.6s ease-in-out infinite" }} /> LIVE
              </span>
              <p className="text-xs font-bold text-gray-800 truncate">{meeting.title || "Live meeting"}</p>
            </div>
            <div className="text-[10px] text-gray-500 space-y-0.5">
              <p>Host: <span className="font-semibold text-gray-700">{meeting.host_name || meeting.host_email}</span></p>
              <p>
                Started {meeting.started_at ? new Date(meeting.started_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""}
                {" · "}{Math.max(meetingParticipantCount || 0, 1)} in meeting
              </p>
            </div>
            <div className="flex gap-1.5">
              <button onClick={() => { setShowMeetingPop(false); onJoinMeeting?.(); }}
                className="flex-1 py-1.5 rounded-xl text-white text-[11px] font-bold hover:shadow-md transition-all"
                style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                Join Meeting
              </button>
              <button onClick={() => setShowMeetingPop(false)}
                className="flex-1 py-1.5 rounded-xl border border-gray-200 text-gray-500 text-[11px] font-semibold hover:bg-gray-50 transition-colors">
                Continue Editing
              </button>
            </div>
          </div>
        )}
      </div>
      </div>

      {/* Settings */}
      <div className="relative">
        <button onClick={onToggleSettings} title="Settings"
          className={`p-2 rounded-lg transition-all hover:scale-110 ${showSettings ? "bg-purple-100 text-purple-700" : "hover:bg-gray-100 text-gray-500"}`}>
          <Settings className="w-4 h-4" />
        </button>
        {showSettings && settings && (
          <SettingsPanel settings={settings} onChange={onSettingsChange} onClose={onToggleSettings} onShowShortcuts={onShowShortcuts} onRestartTutorial={onRestartTutorial} onOpenBranding={onOpenBranding} />
        )}
      </div>

      {/* Share */}
      <div className="relative">
        <button
          onClick={() => setShowInvite(!showInvite)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-sm text-gray-600 transition-colors"
        >
          <Users className="w-3.5 h-3.5" />
          <span className="hidden sm:block">Share</span>
        </button>

        {showInvite && (
          <ShareMenu project={project} onClose={() => setShowInvite(false)} />
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-70 ${saveResult === "cloud_saved" ? "bg-green-50 text-green-700 border border-green-200" : saveResult === "saved_locally" ? "bg-amber-50 text-amber-700 border border-amber-200" : saveResult === "failed" || saveResult === "conflict" ? "bg-red-50 text-red-700 border border-red-200" : "text-white"}`}
        style={saveResult ? {} : { background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}
      >
        {saveResult === "saved_locally" ? <CloudOff className="w-3.5 h-3.5" /> : saveResult === "failed" || saveResult === "conflict" ? <AlertTriangle className="w-3.5 h-3.5" /> : <Save className={`w-3.5 h-3.5 ${saving ? "animate-pulse" : ""}`} />}
        <span className="hidden sm:block">{saving ? "Saving…" : saveResult === "cloud_saved" ? "Saved to cloud" : saveResult === "saved_locally" ? "Saved on device" : saveResult === "conflict" ? "Review conflict" : saveResult === "failed" ? "Try again" : "Save"}</span>
      </button>

      {/* User avatar → profile */}
      <button
        onClick={() => navigate(createPageUrl("Profile"))}
        title="Profile Settings"
        className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold overflow-hidden hover:ring-2 transition-all"
        style={{ background: user?.profile_picture ? undefined : `linear-gradient(135deg, ${color}, ${color}bb)` }}
      >
        {user?.profile_picture
          ? <img src={user.profile_picture} className="w-full h-full object-cover" alt="" />
          : <span>{initials}</span>}
      </button>

      {showClickUp && (
        <ClickUpMenu
          project={project}
          objects={objects}
          settings={settings}
          onClose={() => setShowClickUp(false)}
        />
      )}
    </header>

    {showMobileActions && (
      <div className="fixed inset-0 z-[100] flex items-end bg-slate-950/45 backdrop-blur-[2px] md:hidden" onClick={() => setShowMobileActions(false)}>
        <div role="dialog" aria-modal="true" aria-label="Board actions" className="mobile-action-sheet w-full max-h-[84dvh] overflow-y-auto rounded-t-3xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()} style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
          <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-gray-100 bg-white/95 px-4 py-3 backdrop-blur">
            <div><p className="text-sm font-black text-gray-900">Board controls</p><p className="text-[11px] text-gray-400">Every desktop action, available on mobile</p></div>
            <div className="flex-1" />
            <NotificationBell user={user} />
            <button onClick={() => setShowMobileActions(false)} className="grid h-10 w-10 place-items-center rounded-xl bg-gray-100 text-gray-500" aria-label="Close board actions"><X className="h-5 w-5" /></button>
          </div>

          <div className="px-4 pt-4">
            <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-gray-400">Zoom</p>
            <div className="flex items-center rounded-2xl border border-gray-200 bg-gray-50 p-1">
              <button onClick={() => onZoomChange((value) => Math.max(0.15, value - 0.1))} className="grid h-11 w-12 place-items-center rounded-xl text-gray-600 active:bg-white"><ZoomOut className="h-5 w-5" /></button>
              <button onClick={() => onZoomChange(1)} className="flex-1 text-center text-sm font-black text-gray-700">{Math.round(zoom * 100)}% <span className="font-medium text-gray-400">· reset</span></button>
              <button onClick={() => onZoomChange((value) => Math.min(4, value + 0.1))} className="grid h-11 w-12 place-items-center rounded-xl text-gray-600 active:bg-white"><ZoomIn className="h-5 w-5" /></button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 p-4">
            {mobileActions.map(({ label, Icon, action, active, disabled, badge }) => (
              <button key={label} disabled={disabled} onClick={() => runMobileAction(action)} className={`relative flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border text-[11px] font-bold transition active:scale-95 disabled:opacity-35 ${active ? "border-violet-200 bg-violet-50 text-violet-700" : "border-gray-200 bg-white text-gray-600"}`}>
                <Icon className="h-5 w-5" />{label}
                {!!badge && <span className="absolute right-2 top-2 grid min-h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[8px] text-white">{badge}</span>}
              </button>
            ))}
            <button onClick={() => { setShowMobileActions(false); setShowClickUp(true); }} className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-pink-200 bg-pink-50 text-[11px] font-bold text-pink-700 active:scale-95"><Check className="h-5 w-5" />ClickUp</button>
          </div>
        </div>
      </div>
    )}
    {showSettings && (
      <div className="fixed right-0 top-[52px] z-[90] md:hidden">
        <SettingsPanel settings={settings} onChange={onSettingsChange} onClose={onToggleSettings} onShowShortcuts={onShowShortcuts} onRestartTutorial={onRestartTutorial} onOpenBranding={onOpenBranding} />
      </div>
    )}
    </>
  );
}
