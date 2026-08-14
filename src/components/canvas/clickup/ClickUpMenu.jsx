import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, LayoutDashboard, Wrench, Unplug } from "lucide-react";
import { CLICKUP_ICON } from "./clickupShared";
import { integrationClient } from "@/api/backend/integrationClient";
import ClickUpConnect from "./ClickUpConnect";
import DashboardTab from "./DashboardTab";
import ToolsTab from "./ToolsTab";

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "tools", label: "Tools", icon: Wrench },
];

// The ClickUp Power Menu — a slide-out panel that unlocks the full integration:
// live task dashboard, two-way synced milestones, and quick power-tools.
export default function ClickUpMenu({ project, objects, settings, onClose }) {
  const [connected, setConnected] = useState(false);
  const [connectionId, setConnectionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [workspaces, setWorkspaces] = useState([]);
  const [tab, setTab] = useState("dashboard");

  const fetchTargets = useCallback(async () => {
    try {
      const connections = await integrationClient.clickupConnections(project?.workspace_id);
      const connection = connections.connections?.[0];
      if (!connection) { setConnected(false); setConnectionId(""); return; }
      const res = await integrationClient.clickupTargets(connection.id);
      setConnectionId(connection.id);
      setWorkspaces(res.workspaces || []);
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }, [project?.workspace_id]);

  useEffect(() => {
    fetchTargets().finally(() => setLoading(false));
  }, [fetchTargets]);

  const handleConnect = async () => {
    const result = await integrationClient.connect("clickup", project.workspace_id, `${window.location.pathname}${window.location.search}`);
    window.location.assign(result.url);
  };

  const handleDisconnect = async () => {
    if (!connectionId) return;
    await integrationClient.clickupDisconnect(connectionId);
    setConnected(false); setConnectionId(""); setWorkspaces([]);
  };

  const teamId = workspaces[0]?.id || null;
  const listOptions = workspaces.flatMap((w) =>
    w.spaces.flatMap((s) => s.lists.map((l) => ({ id: l.id, label: `${w.name} › ${s.name} › ${l.name}` })))
  );

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/30" onClick={onClose}>
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with wordmark logo */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-pink-50 via-orange-50 to-indigo-50">
          <img src={CLICKUP_ICON} alt="ClickUp" className="h-9 object-contain" />
          <button type="button" onClick={onClose} className="p-1.5 hover:bg-white/60 rounded-lg text-gray-500" aria-label="Close ClickUp panel">
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 text-gray-400 animate-spin" /></div>
        ) : !connected ? (
          <ClickUpConnect authed onConnect={handleConnect} onSignIn={handleConnect} />
        ) : (
          <>
            {/* Tabs */}
            <div className="px-4 pt-3 flex-shrink-0">
              <button type="button" onClick={handleDisconnect} className="mb-2 ml-auto flex items-center gap-1 text-[10px] font-semibold text-gray-400 hover:text-red-500"><Unplug className="h-3 w-3" /> Disconnect</button>
              <div className="flex bg-gray-100 rounded-xl p-1 gap-1">
                {TABS.map((t) => {
                  const TIcon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button key={t.id} onClick={() => setTab(t.id)}
                      className="relative flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-colors z-10"
                      style={{ color: active ? "#db2777" : "#6b7280" }}>
                      {active && <motion.span layoutId="clickupTabPill" className="absolute inset-0 bg-white rounded-lg shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                      <span className="relative flex items-center gap-1.5"><TIcon className="w-3.5 h-3.5" /> {t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <AnimatePresence mode="wait">
                <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  {tab === "dashboard" && <DashboardTab connectionId={connectionId} teamId={teamId} listOptions={listOptions} />}
                  {tab === "tools" && <ToolsTab connectionId={connectionId} project={project} objects={objects} settings={settings} />}
                </motion.div>
              </AnimatePresence>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
