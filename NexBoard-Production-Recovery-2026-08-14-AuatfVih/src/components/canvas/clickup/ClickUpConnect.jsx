import React from "react";
import { CLICKUP_ICON } from "./clickupShared";

// Shown inside the menu when the user hasn't linked their ClickUp account yet.
export default function ClickUpConnect({ onConnect, authed, onSignIn }) {
  if (!authed) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <p className="text-sm text-gray-600 mb-4">Please sign in to connect ClickUp.</p>
        <button onClick={onSignIn} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-semibold">Sign in</button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-50 via-orange-50 to-indigo-50 border border-pink-100 flex items-center justify-center mb-4 shadow-sm">
        <img src={CLICKUP_ICON} alt="ClickUp" className="w-9 h-9 object-contain" />
      </div>
      <p className="text-sm font-bold text-gray-800 mb-1">Connect your ClickUp</p>
      <p className="text-xs text-gray-500 mb-5 max-w-xs">Link your account to unlock two-way milestone sync, time tracking, task management and more.</p>
      <button onClick={onConnect}
        className="px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:scale-105 shadow-md"
        style={{ background: "linear-gradient(135deg, #ec4899, #f97316 55%, #6366f1)" }}>
        Connect ClickUp
      </button>
    </div>
  );
}