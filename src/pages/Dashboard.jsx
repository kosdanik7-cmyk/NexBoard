import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { authClient, backendConfig, billingClient, projectClient, syncClient } from "@/api/backend";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Plus, Clock, Star, Search, Grid3X3, List, Layers, Bell, Mic, Sparkles, ShieldCheck, Trash2, Upload } from "lucide-react";
import { format } from "date-fns";
import CreateProjectModal from "@/components/dashboard/CreateProjectModal";
import AITemplateMaker from "@/components/dashboard/AITemplateMaker";
import ProjectCard from "@/components/dashboard/ProjectCard";
import RecycleBin from "@/components/dashboard/RecycleBin";

import TemplatesModal from "@/components/dashboard/TemplatesModal";
import UpgradeModal from "@/components/canvas/UpgradeModal";
import SharedWithMe from "@/components/dashboard/SharedWithMe";
import { TEMPLATE_DATA } from "@/components/canvas/templateData";
import { invitationClient } from "@/api/backend/invitationClient";
import { getPlan } from "@nexboard/contracts";
import BoardPackageImportModal from "@/components/dashboard/BoardPackageImportModal";

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [requestedTemplate, setRequestedTemplate] = useState({ id: "blank", name: "" });
  const [showTemplates, setShowTemplates] = useState(false);
  const [showPackageImport, setShowPackageImport] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("grid");
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("mine"); // "mine" | "shared"
  const [pendingInviteCount, setPendingInviteCount] = useState(0);
  const [dataError, setDataError] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [sharedProjects, setSharedProjects] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [dashboardNotice, setDashboardNotice] = useState("");
  const navigate = useNavigate();
  const independentBackend = backendConfig.provider === "nexboard";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("openTemplates") === "1") {
      setShowTemplates(true);
      params.delete("openTemplates");
      window.history.replaceState({}, "", `${window.location.pathname}${params.toString() ? `?${params}` : ""}`);
      return;
    }
    const template = params.get("template");
    if (!template) return;
    const templateId = TEMPLATE_DATA[template] ? template : "blank";
    setRequestedTemplate({
      id: templateId,
      name: (params.get("name") || TEMPLATE_DATA[templateId]?.label || "New Workspace").slice(0, 100),
    });
    setShowCreateModal(true);
    params.delete("template");
    params.delete("name");
    window.history.replaceState({}, "", `${window.location.pathname}${params.toString() ? `?${params}` : ""}`);
  }, []);

  useEffect(() => {
    loadData();
    // Real-time project updates — debounced to avoid rate limits
    let timer;
    if (independentBackend) {
      const onFocus = () => document.visibilityState === "visible" && loadData();
      window.addEventListener("focus", onFocus);
      return () => window.removeEventListener("focus", onFocus);
    }
    const unsub = base44.entities.Project.subscribe(() => { clearTimeout(timer); timer = setTimeout(() => loadData(), 2000); });
    return () => { if (typeof unsub === "function") unsub(); clearTimeout(timer); };
  }, []);

  const loadData = async () => {
    setLoading(true);
    setDataError("");
    try {
      const u = independentBackend ? await authClient.getUser() : await base44.auth.me();
      setUser(u);
      if (independentBackend) {
        const inviteToken = new URLSearchParams(window.location.search).get("invite");
        if (inviteToken) {
          try { await invitationClient.acceptToken(inviteToken); }
          catch (inviteError) { setDataError(inviteError?.message || "This invitation is unavailable for the signed-in account."); }
          window.history.replaceState({}, "", "/Dashboard");
        }
        const workspaceResult = await projectClient.listWorkspaces();
        const activeWorkspace = workspaceResult.workspaces?.find((item) => item.id === u.default_workspace_id) || workspaceResult.workspaces?.[0];
        setWorkspace(activeWorkspace || null);
        const result = await projectClient.list(activeWorkspace?.id);
        const normalized = (result.projects || []).map((project) => ({
          ...project,
          updated_date: project.updated_at,
          created_date: project.created_at,
          owner_email: project.owner_id === u.id ? u.email : "Shared project",
          is_starred: Boolean(project.settings?.isStarred),
        }));
        setProjects(normalized.filter((project) => project.owner_id === u.id));
        setSharedProjects(normalized.filter((project) => project.owner_id !== u.id));
        setPendingInviteCount(0);
        return;
      }
      const all = await base44.entities.Project.list("-updated_date", 100);
      // "My Projects" shows only projects the user owns — shared ones live in "Shared with me"
      setProjects((all || []).filter(p => p.owner_email === u.email));
      base44.entities.ProjectInvitation.filter({ invited_email: u.email, status: "pending" })
        .then(inv => setPendingInviteCount((inv || []).length)).catch(() => {});
    } catch (error) {
      setDataError(error?.response?.data?.message || error?.message || "Your workspaces could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  // Live invitation badge
  useEffect(() => {
    if (independentBackend) return undefined;
    let timer;
    const un = base44.entities.ProjectInvitation.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const u = user;
        if (!u?.email) return;
        const inv = await base44.entities.ProjectInvitation.filter({ invited_email: u.email, status: "pending" }).catch(() => []);
        setPendingInviteCount((inv || []).length);
      }, 800);
    });
    return () => { if (typeof un === "function") un(); clearTimeout(timer); };
  }, [user]);

  const handleCreate = async (name, template, objects = null) => {
    const plan = independentBackend ? (workspace?.plan_id || "free") : (user?.subscription_plan || "free");
    const limit = getPlan(plan).projectLimit ?? Infinity;
    if (projects.length >= limit) {
      setShowCreateModal(false);
      setShowAIMaker(false);
      setShowUpgrade({ feature: `More than ${limit} workspaces`, plan: "pro" });
      return;
    }
    // Template objects are applied on first open in Canvas page;
    // AI-generated templates ship their objects directly.
    if (independentBackend) {
      if (!workspace?.id) throw new Error("Your default workspace is not ready yet.");
      const { project: proj } = await projectClient.createProject({ workspaceId: workspace.id, name });
      const initialObjects = objects || TEMPLATE_DATA[template || "blank"]?.objects || [];
      if (initialObjects.length) {
        await syncClient.queueCanvas(proj.id, [], initialObjects.map((object) => ({ ...object, id: object.id || crypto.randomUUID() })), 0);
        await syncClient.flush(proj.id);
      }
      setShowCreateModal(false); setShowAIMaker(false);
      navigate(createPageUrl("Canvas") + `?id=${proj.id}`);
      return;
    }
    const proj = await base44.entities.Project.create({
      name,
      template: objects ? "custom" : (template || "blank"),
      owner_email: user?.email,
      canvas_data: JSON.stringify({ objects: objects || [], version: 1 })
    });
    setShowCreateModal(false);
    setShowAIMaker(false);
    navigate(createPageUrl("Canvas") + `?id=${proj.id}`);
  };
  const [showAIMaker, setShowAIMaker] = useState(false);

  const handleDelete = async (id) => {
    const target = projects.find((project) => project.id === id);
    if (!target) return;
    setDeleteError("");
    setDeleteTarget(target);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      if (independentBackend) await projectClient.deleteProject(deleteTarget.id);
      else await base44.entities.Project.delete(deleteTarget.id);
      setProjects((current) => current.filter((project) => project.id !== deleteTarget.id));
      setDashboardNotice(`“${deleteTarget.name}” was moved to the Recycle Bin.`);
      setDeleteTarget(null);
      window.setTimeout(() => setDashboardNotice(""), 5000);
    } catch (failure) {
      setDeleteError(`${failure?.message || "This workspace could not be moved to the Recycle Bin."}${failure?.requestId ? ` Request ${failure.requestId}.` : ""}`);
    } finally { setDeleteBusy(false); }
  };

  const handleStar = async (proj) => {
    if (independentBackend) await projectClient.updateProject(proj.id, { isStarred: !proj.is_starred });
    else await base44.entities.Project.update(proj.id, { is_starred: !proj.is_starred });
    setProjects(p => p.map(x => x.id === proj.id ? { ...x, is_starred: !x.is_starred } : x));
  };

  const handleRename = async (id, name) => {
    if (independentBackend) await projectClient.updateProject(id, { name });
    else await base44.entities.Project.update(id, { name });
    setProjects(p => p.map(x => x.id === id ? { ...x, name } : x));
  };

  // Handle successful checkout redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      // Sync subscription info after successful checkout
      if (independentBackend && workspace?.id) {
        billingClient.subscription(workspace.id).then((subscription) => setWorkspace((current) => current ? { ...current, plan_id: subscription.plan_id } : current)).catch(() => {});
      } else {
        base44.functions.invoke("getSubscriptionInfo", {}).then(res => {
          if (res.data?.plan && res.data.plan !== "free") setUser(u => u ? { ...u, subscription_plan: res.data.plan, subscription_status: res.data.status } : u);
        }).catch(() => {});
      }
      // Clean URL
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [independentBackend, workspace?.id]);

  const [showUpgrade, setShowUpgrade] = useState(null);
  const [showNotifications, setShowNotifications] = useState(false);

  const filtered = projects.filter(p => p.name?.toLowerCase().includes(searchQuery.toLowerCase()));
  const starred = filtered.filter(p => p.is_starred);
  const recent = filtered.filter(p => !p.is_starred);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top nav */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-shrink-0">
            <img src="/nexboard-logo-192.png" alt="NexBoard" className="w-7 h-7 object-contain" />
            <span className="font-bold text-gray-900">NexBoard</span>
          </div>
          <div className="hidden sm:block flex-1 max-w-sm mx-4 lg:mx-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search workspaces..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-300"
              />
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button onClick={() => setShowTemplates(true)} className="flex items-center gap-1.5 p-2 lg:px-3 lg:py-1.5 rounded-lg hover:bg-gray-100 text-gray-500 text-sm font-medium transition-colors" title="Templates">
              <Layers className="w-4 h-4" /> <span className="hidden lg:inline">Templates</span>
            </button>
            {independentBackend && workspace?.id && <button onClick={() => setShowPackageImport(true)} className="flex items-center gap-1.5 rounded-lg p-2 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100" title="Import a Board Package"><Upload className="h-4 w-4" /><span className="hidden lg:inline">Import</span></button>}
            {user?.role === "admin" && import.meta.env.VITE_ADMIN_URL && <a href={import.meta.env.VITE_ADMIN_URL} className="p-2 rounded-lg hover:bg-violet-50 text-violet-600 transition-colors" title="Admin control center" aria-label="Open NexBoard Control"><ShieldCheck className="w-4 h-4" /></a>}
            <button onClick={() => setViewMode(viewMode === "grid" ? "list" : "grid")} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
              {viewMode === "grid" ? <List className="w-4 h-4" /> : <Grid3X3 className="w-4 h-4" />}
            </button>
            <div className="relative">
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors" 
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
              </button>
              {showNotifications && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 mt-2 sm:w-80 bg-white rounded-xl border border-gray-200 shadow-lg z-50">
                  <div className="p-4 border-b border-gray-100">
                    <h3 className="text-sm font-bold text-gray-900">Notifications</h3>
                  </div>
                  <div className="max-h-96 overflow-y-auto p-3 space-y-3">
                    <div className="p-3 rounded-lg bg-violet-50 border border-violet-100">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 flex-1">
                          <Sparkles className="w-4 h-4 text-violet-600 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-xs font-semibold text-violet-900">Valentara AI is a lot smarter</p>
                            <p className="text-xs text-violet-700 mt-1">Valentara AI got a major upgrade — it now builds clean, well-organized, connected layouts instead of clumping things together. Plus a new dedicated Organization Agent can group and tidy your existing canvas on command.</p>
                          </div>
                        </div>
                        <p className="text-xs text-violet-600 font-medium flex-shrink-0 whitespace-nowrap">{format(new Date('2026-06-27T09:00:00'), 'MMM d, yyyy')}</p>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 flex-1">
                          <Mic className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-xs font-semibold text-blue-900">New Feature: Voice Notes</p>
                            <p className="text-xs text-blue-700 mt-1">Record voice notes directly on your canvas. Record up to 5 minutes on free plan, unlimited on Pro & Ultra.</p>
                          </div>
                        </div>
                        <p className="text-xs text-blue-600 font-medium flex-shrink-0 whitespace-nowrap">{format(new Date('2026-03-26T14:30:00'), 'MMM d, yyyy')}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => navigate(createPageUrl("Profile"))}
              className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold overflow-hidden hover:ring-2 hover:ring-purple-300 transition-all"
              style={{ background: user?.profile_picture ? undefined : `linear-gradient(135deg, ${user?.profile_color || "#8b5cf6"}, #1e3a5f)` }}
              title="Profile Settings"
            >
              {user?.profile_picture
                ? <img src={user.profile_picture} className="w-full h-full object-cover" alt="" />
                : (user?.full_name?.[0] || "U")}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="relative mb-5 sm:hidden">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search workspaces..." className="w-full pl-9 pr-4 py-3 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-200" />
        </div>
        {dataError && <div role="alert" className="mb-5 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center"><span className="flex-1">{dataError}</span><button onClick={loadData} className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white">Try again</button></div>}
        {dashboardNotice && <div role="status" className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"><span>{dashboardNotice}</span><button type="button" onClick={() => { setDashboardNotice(""); setActiveTab("recycle"); }} className="rounded-xl border border-emerald-300 px-3 py-2 text-xs font-bold">Open Recycle Bin</button></div>}
        {/* Tabs: My Projects / Shared with me */}
        <div className="flex items-center gap-1 mb-8 bg-gray-100 rounded-2xl p-1 w-fit">
          <button onClick={() => setActiveTab("mine")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === "mine" ? "bg-white text-purple-700 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
            My Projects
          </button>
          <button onClick={() => setActiveTab("shared")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-1.5 ${activeTab === "shared" ? "bg-white text-purple-700 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
            Shared with me
            {pendingInviteCount > 0 && (
              <span className="w-4.5 h-4.5 min-w-[18px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">{pendingInviteCount}</span>
            )}
          </button>
          {independentBackend && <button onClick={() => setActiveTab("recycle")}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-all ${activeTab === "recycle" ? "bg-white text-purple-700 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
            <Trash2 className="h-3.5 w-3.5" /> Recycle bin
          </button>}
        </div>

        {activeTab === "recycle" && independentBackend ? <RecycleBin workspaceId={workspace?.id} onProjectRestored={loadData} /> : activeTab === "shared" ? (
          independentBackend ? <div className={viewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" : "space-y-2"}>{sharedProjects.map((project) => <ProjectCard key={project.id} project={project} viewMode={viewMode} onDelete={() => {}} onStar={handleStar} onRename={handleRename} />)}{!sharedProjects.length && <p className="text-sm text-gray-400">No projects have been shared with you yet.</p>}</div> : <SharedWithMe user={user} onOpen={(p) => navigate(createPageUrl("Canvas") + `?id=${p.id}`)} />
        ) : (
        <>
        {/* Create new */}
        <div className="mb-10">
          <h1 className="text-2xl font-bold text-gray-900 mb-6">My Workspaces</h1>
          <button
            onClick={() => { setRequestedTemplate({ id: "blank", name: "" }); setShowCreateModal(true); }}
            className="flex flex-col items-center justify-center w-full sm:w-48 h-28 sm:h-36 rounded-2xl border-2 border-dashed border-gray-200 hover:border-purple-300 hover:bg-purple-50 transition-all duration-200 group"
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" style={{background: "linear-gradient(135deg, #1e3a5f, #7c3aed)"}}>
              <Plus className="w-5 h-5 text-white" />
            </div>
            <span className="text-sm font-semibold text-gray-600 group-hover:text-purple-700">New Workspace</span>
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1,2,3,4,5,6].map(i => <div key={i} className="h-36 bg-gray-100 rounded-2xl animate-pulse" />)}
          </div>
        ) : (
          <>
            {starred.length > 0 && (
              <div className="mb-10">
                <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Star className="w-4 h-4" /> Starred
                </h2>
                <div className={viewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" : "space-y-2"}>
                  {starred.map(p => <ProjectCard key={p.id} project={p} viewMode={viewMode} onDelete={handleDelete} onStar={handleStar} onRename={handleRename} />)}
                </div>
              </div>
            )}

            <div>
              <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4" /> Recent
              </h2>
              {recent.length === 0 && !starred.length ? (
                <div className="text-center py-20 text-gray-400">
                  <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
                    <Plus className="w-7 h-7 text-gray-300" />
                  </div>
                  <p className="text-sm">No workspaces yet. Create your first one!</p>
                </div>
              ) : (
                <div className={viewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" : "space-y-2"}>
                  {recent.map(p => <ProjectCard key={p.id} project={p} viewMode={viewMode} onDelete={handleDelete} onStar={handleStar} onRename={handleRename} />)}
                </div>
              )}
            </div>
          </>
        )}
        </>
        )}
      </main>

      {showUpgrade && (
        <UpgradeModal feature={showUpgrade.feature} requiredPlan={showUpgrade.plan} onClose={() => setShowUpgrade(null)} />
      )}
      {showCreateModal && (
        <CreateProjectModal onClose={() => setShowCreateModal(false)} onCreate={handleCreate}
          initialName={requestedTemplate.name} initialTemplate={requestedTemplate.id}
          onOpenAIMaker={() => { setShowCreateModal(false); setShowAIMaker(true); }} />
      )}
      {showAIMaker && (
        <AITemplateMaker user={user} onClose={() => setShowAIMaker(false)}
          onCreateProject={(name, objects) => handleCreate(name, null, objects)} />
      )}
      {showTemplates && (
        <TemplatesModal
          workspaceId={workspace?.id || user?.default_workspace_id}
          userId={user?.id}
          onClose={() => setShowTemplates(false)}
          onInstalled={(projectId) => navigate(`/Canvas?id=${encodeURIComponent(projectId)}`)}
        />
      )}
      {showPackageImport && workspace?.id && <BoardPackageImportModal workspaceId={workspace.id} onClose={() => setShowPackageImport(false)} onImported={(id) => navigate(`/Canvas?id=${encodeURIComponent(id)}`)} />}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/45 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteBusy) setDeleteTarget(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-project-title" className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl" onKeyDown={(event) => { if (event.key === "Escape" && !deleteBusy) setDeleteTarget(null); }}>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600"><Trash2 className="h-5 w-5" /></div>
            <h2 id="delete-project-title" className="mt-4 text-xl font-black text-slate-900">Move workspace to Recycle Bin?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">“{deleteTarget.name}” will be hidden from the Dashboard. Guest links and active meetings are revoked immediately, while board data and assets remain recoverable during the retention period.</p>
            {deleteError && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700">{deleteError}</div>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={deleteBusy} onClick={() => { setDeleteTarget(null); setDeleteError(""); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={deleteBusy} onClick={confirmDelete} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{deleteBusy ? "Moving…" : deleteError ? "Retry" : "Move to Recycle Bin"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
