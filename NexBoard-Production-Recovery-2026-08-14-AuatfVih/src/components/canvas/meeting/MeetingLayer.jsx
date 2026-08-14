import React from "react";
import MeetingPanel from "./MeetingPanel";
import MeetingNotification from "./MeetingNotification";
import ParticipantOverlay from "./ParticipantOverlay";
import FloatingReactions from "./FloatingReactions";

// All live-meeting UI rendered on top of the canvas (normal + presenter mode):
// meeting panel, start-notification popup, participant overlay, reactions.
export default function MeetingLayer({ meetingApi, user, canEditSharedNotes = false, showPanel, onClosePanel, onJoin, onAddRecordingToCanvas }) {
  return (
    <>
      {meetingApi.error && (
        <div role="alert" className="fixed left-1/2 top-16 z-[90] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-red-200 bg-white px-4 py-3 text-xs font-medium text-red-700 shadow-2xl">
          <span>{meetingApi.error}</span>
          <button type="button" onClick={meetingApi.clearError} className="shrink-0 rounded-lg border border-red-200 px-2 py-1 font-semibold hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400">Dismiss</button>
        </div>
      )}
      {showPanel && (
        <MeetingPanel
          meeting={meetingApi.meeting}
          messages={meetingApi.messages}
          participants={meetingApi.participants}
          user={user}
          isHost={meetingApi.isHost}
          canEditSharedNotes={canEditSharedNotes}
          api={meetingApi}
          onClose={onClosePanel}
          onAddRecordingToCanvas={onAddRecordingToCanvas}
        />
      )}
      <MeetingNotification meeting={meetingApi.meeting} joined={meetingApi.joined} user={user} onJoin={onJoin} />
      <ParticipantOverlay participants={meetingApi.participants} meeting={meetingApi.meeting} joined={meetingApi.joined} hostReconnecting={meetingApi.hostReconnecting} />
      {meetingApi.meeting && <FloatingReactions messages={meetingApi.messages} />}
      {meetingApi.endedNotice && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[80] bg-gray-900/95 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-xl backdrop-blur-sm"
          style={{ animation: "popIn 0.18s ease" }}>
          The meeting {meetingApi.endedNotice.title ? `"${meetingApi.endedNotice.title}" ` : ""}has ended
        </div>
      )}
    </>
  );
}
