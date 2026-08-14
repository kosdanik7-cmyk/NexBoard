import React, { useState, useEffect, useCallback } from "react";
import { Users, X, Check, Copy, Trash2, Link2, Plus, Globe, Clock, Loader, Eye, ExternalLink, KeyRound, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { sendInvites, revokeInvite as revokeInviteApi, changeCollaboratorRole, removeCollaborator as removeCollaboratorApi } from "@/lib/inviteClient";
import { publicShareUrl } from "@/lib/appOrigin";
import { backendConfig } from "@/api/backend/config";
import { invitationClient } from "@/api/backend/invitationClient";
import { shareClient } from "@/api/backend/shareClient";
import { EMPTY_SHARE_SETTINGS, shareDtoToEditableSettings } from "@/api/backend/shareContracts";
import { getPublicCapabilities } from "@/api/backend/capabilityClient";

const ROLES = ["Viewer", "Commenter", "Editor", "Admin"];
const ROLE_DESC = {
  Viewer: "Can view only",
  Commenter: "Can view & comment",
  Editor: "Can edit content",
  Admin: "Can edit & manage people",
};

export default function ShareMenu({ project, onClose }) {
  const independentBackend = backendConfig.provider === "nexboard";
  const [emailInput, setEmailInput] = useState("");
  const [pending, setPending] = useState([]); // emails staged in the input
  const [role, setRole] = useState("Editor");
  const [message, setMessage] = useState("");
  const [inviting, setInviting] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [inviteError, setInviteError] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");
  const [emailDeliveryAvailable, setEmailDeliveryAvailable] = useState(null);
  const [oneTimeInviteLinks, setOneTimeInviteLinks] = useState([]);
  const [copied, setCopied] = useState(false);
  const [invitations, setInvitations] = useState([]); // pending invitation records
  const [publicEnabled, setPublicEnabled] = useState(!!project?.public_share_enabled);
  const [publicCopied, setPublicCopied] = useState(false);
  const [publicBusy, setPublicBusy] = useState(false);
  const [shareConfig, setShareConfig] = useState(null);
  const [shareDraft, setShareDraft] = useState(() => shareDtoToEditableSettings(EMPTY_SHARE_SETTINGS));
  const [shareError, setShareError] = useState("");
  const [codeVisible, setCodeVisible] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [roles, setRoles] = useState(() => {
    try { return JSON.parse(project?.collaborator_roles || "{}"); } catch { return {}; }
  });
  const [collaborators, setCollaborators] = useState(
    (project?.collaborators || []).map(c => String(c).split(":")[0])
  );
  const [memberProfiles, setMemberProfiles] = useState({});

  useEffect(() => {
    if (!independentBackend) return;
    getPublicCapabilities().then((capabilities) => setEmailDeliveryAvailable(capabilities?.providers?.email?.available !== false)).catch(() => setEmailDeliveryAvailable(null));
  }, [independentBackend]);

  // Live pending invitations for this project
  const loadInvites = useCallback(() => {
    if (!project?.id) return;
    if (independentBackend) {
      invitationClient.members(project.id).then(({ members = [], invitations: pendingInvitations = [] }) => {
        setInvitations(pendingInvitations);
        const ownerId = project.owner_id;
        const guests = members.filter((member) => member.user_id !== ownerId);
        setCollaborators(guests.map((member) => member.email));
        setRoles(Object.fromEntries(guests.map((member) => [member.email, member.role[0].toUpperCase() + member.role.slice(1)])));
        setMemberProfiles(Object.fromEntries(guests.map((member) => [member.email, member])));
      }).catch((failure) => setInviteError(failure?.message || "People with access could not be loaded."));
      return;
    }
    base44.entities.ProjectInvitation.filter({ project_id: project.id, status: "pending" }, "-created_date")
      .then(list => setInvitations(list || [])).catch(() => {});
  }, [independentBackend, project?.id, project?.owner_id]);

  useEffect(() => {
    loadInvites();
    if (independentBackend) return undefined;
    let timer;
    const un = base44.entities.ProjectInvitation.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        loadInvites();
        // Refresh access list too — an accept adds a collaborator
        base44.entities.Project.filter({ id: project.id }).then(list => {
          const p = list?.[0];
          if (!p) return;
          setCollaborators((p.collaborators || []).map(c => String(c).split(":")[0]));
          try { setRoles(JSON.parse(p.collaborator_roles || "{}")); } catch {}
        }).catch(() => {});
      }, 600);
    });
    return () => { un(); clearTimeout(timer); };
  }, [independentBackend, loadInvites, project?.id]);

  useEffect(() => {
    if (!independentBackend || !project?.id) return;
    const refresh = ({ invalidateSecrets = false } = {}) => shareClient.get(project.id).then(({ share }) => {
      const next = { ...share, code: invalidateSecrets ? null : (share?.code || shareConfig?.code || null) };
      setShareConfig(next);
      setCodeVisible((visible) => invalidateSecrets ? false : visible);
      setPublicEnabled(Boolean(share?.enabled));
      setShareDraft(shareDtoToEditableSettings(share));
    }).catch((failure) => setShareError(failure?.message || "Sharing settings could not be loaded."));
    void refresh();
    const unsubscribe = shareClient.subscribe(project.id, () => void refresh({ invalidateSecrets: true }));
    return unsubscribe;
    // The realtime callback deliberately invalidates any code revealed in this panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [independentBackend, project?.id]);

  const emailValid = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const addPending = () => {
    const parts = emailInput.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
    const valid = parts.filter(p => emailValid(p) && !pending.includes(p));
    if (valid.length) setPending(prev => [...prev, ...valid]);
    setEmailInput("");
  };
  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === "," || e.key === " ") { e.preventDefault(); addPending(); }
    else if (e.key === "Backspace" && !emailInput && pending.length) setPending(prev => prev.slice(0, -1));
  };

  const handleInvite = async () => {
    const staged = [...pending];
    const trailing = emailInput.trim();
    if (trailing && emailValid(trailing) && !staged.includes(trailing)) staged.push(trailing);
    if (!staged.length || !project?.id) return;
    setInviting(true);
    setInviteError("");
    setInviteNotice("");
    let res = null;
    try {
      res = await sendInvites({ project, emails: staged, role, message: message.trim() });
    } catch (err) {
      setInviting(false);
      setInviteError(err?.message || "Could not send the invitation. Please try again.");
      return;
    }
    setInviting(false);
    setPending([]);
    setEmailInput("");
    setMessage("");
    const sent = res?.sent || [];
    const skipped = res?.skipped || [];
    if (sent.length) {
      const links = sent.filter((invitation) => invitation.invite_url).map((invitation) => ({ id: invitation.id, email: invitation.invited_email, url: invitation.invite_url }));
      if (links.length) { setOneTimeInviteLinks(links); setInviteNotice("Email delivery is not configured. Copy these secure links now and send them to the invited people yourself."); }
      setSentCount(sent.length);
      setTimeout(() => setSentCount(0), 2500);
    }
    if (!sent.length && skipped.length) {
      setInviteError("Not sent — " + skipped.map(s => `${s.email}: ${s.reason}`).join("; "));
    }
    loadInvites();
  };

  const resendInvite = async (invitation) => {
    setInviteError(""); setInviteNotice("");
    try {
      const result = await invitationClient.resend(project.id, invitation.id);
      if (result.inviteUrl) {
        setOneTimeInviteLinks((current) => [...current.filter((item) => item.id !== invitation.id), { id: invitation.id, email: invitation.invited_email, url: result.inviteUrl }]);
        setInviteNotice("Email delivery is not configured. The old link is invalid; copy and send the new secure link.");
      } else setInviteNotice("Invitation email queued with a new secure link. The old link is now invalid.");
      loadInvites();
    } catch (failure) { setInviteError(`${failure?.message || "The invitation could not be resent."}${failure?.requestId ? ` Request ${failure.requestId}.` : ""}`); }
  };

  const copyInviteLink = async (item) => {
    try { await navigator.clipboard.writeText(item.url); setOneTimeInviteLinks((current) => current.filter((candidate) => candidate.id !== item.id)); setInviteNotice(`Secure invitation link copied for ${item.email}. It is hidden here after copying.`); }
    catch (failure) { setInviteError(failure?.message || "The secure invitation link could not be copied."); }
  };

  const revokeInvite = async (inv) => {
    setInviteError("");
    try {
      await revokeInviteApi(inv);
      setInvitations(prev => prev.filter(i => i.id !== inv.id));
    } catch (failure) {
      setInviteError(failure?.message || "The invitation could not be revoked.");
    }
  };

  const changeRole = async (email, newRole) => {
    setInviteError("");
    try {
      await changeCollaboratorRole(project, email, newRole);
      setRoles(r => ({ ...r, [email]: newRole }));
    } catch (failure) {
      setInviteError(failure?.message || "That member's role could not be changed.");
    }
  };

  const removeCollaborator = async (email) => {
    setInviteError("");
    try {
      await removeCollaboratorApi(project, email);
      setCollaborators(prev => prev.filter(e => e !== email));
    } catch (failure) {
      setInviteError(failure?.message || "That member could not be removed.");
    }
  };

  const copyLink = async () => {
    setInviteError("");
    try {
      if (!navigator.clipboard) throw new Error("Clipboard access is not available in this browser.");
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (failure) {
      setInviteError(failure?.message || "The link could not be copied.");
    }
  };

  // ── Public view-only link ──
  const publicUrl = independentBackend ? (shareConfig?.url || "") : (project?.public_share_id ? publicShareUrl(project.public_share_id) : "");
  const previewUrl = publicUrl;
  const togglePublic = async () => {
    if (!project?.id || publicBusy) return;
    setPublicBusy(true);
    const next = !publicEnabled;
    if (independentBackend) {
      try {
        if (next) {
          const { share } = await shareClient.configure(project.id, shareDraft);
          const remembered = { ...share, code: share.code || shareConfig?.code || null };
          setShareConfig(remembered); setShareDraft(shareDtoToEditableSettings(share));
          setPublicEnabled(true);
          if (share.code) setCodeVisible(true);
        } else {
          await shareClient.revoke(project.id);
          setPublicEnabled(false); setShareConfig(null);
        }
      } catch (failure) { setShareError(failure?.message || "Sharing could not be updated."); }
      finally { setPublicBusy(false); }
      return;
    }
    let sid = project.public_share_id;
    if (next && !sid) sid = crypto.randomUUID().replace(/-/g, "");
    try {
      await base44.functions.invoke("projectActions", {
        action: "updatePublicShare",
        project_id: project.id,
        public_share_enabled: next,
        public_share_id: sid,
      });
      project.public_share_enabled = next;
      if (sid) project.public_share_id = sid;
      setPublicEnabled(next);
    } finally {
      setPublicBusy(false);
    }
  };
  const saveShareSettings = async () => {
    if (!project?.id || publicBusy) return;
    setPublicBusy(true); setShareError("");
    try {
      const { share } = await shareClient.configure(project.id, shareDraft);
      const remembered = { ...share, code: share.code || shareConfig?.code || null };
      setShareConfig(remembered); setShareDraft(shareDtoToEditableSettings(share));
      setPublicEnabled(true);
      if (share.code) setCodeVisible(true);
    } catch (failure) { setShareError(failure?.message || "Sharing settings could not be saved."); }
    finally { setPublicBusy(false); }
  };
  const regenerateCode = async () => {
    setPublicBusy(true); setShareError("");
    try {
      const { share } = await shareClient.regenerateCode(project.id);
      setShareConfig(share); setShareDraft(shareDtoToEditableSettings(share));
      setCodeVisible(true); setConfirmRegenerate(false);
    } catch (failure) { setShareError(failure?.message || "The access code could not be regenerated."); }
    finally { setPublicBusy(false); }
  };
  const copyPublicLink = async () => {
    setShareError("");
    try {
      if (!navigator.clipboard) throw new Error("Clipboard access is not available in this browser.");
      await navigator.clipboard.writeText(publicUrl);
      setPublicCopied(true);
      setTimeout(() => setPublicCopied(false), 2000);
    } catch (failure) {
      setShareError(failure?.message || "The guest link could not be copied.");
    }
  };

  const canInvite = pending.length > 0 || (emailInput.trim() && emailValid(emailInput.trim()));

  return (
    <div className="absolute right-0 top-full mt-2 bg-white rounded-2xl border border-gray-200 shadow-2xl w-[420px] max-w-[calc(100vw-16px)] z-50 overflow-hidden flex flex-col"
      style={{ animation: "sharePop 0.18s cubic-bezier(0.34,1.56,0.64,1)", maxHeight: "80vh" }}>
      <style>{`@keyframes sharePop { from { opacity:0; transform:scale(0.94) translateY(-8px) } to { opacity:1; transform:scale(1) translateY(0) } }`}</style>

      <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 flex-shrink-0" style={{ background: "linear-gradient(135deg, #faf5ff, #eff6ff)" }}>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-purple-100 flex items-center justify-center">
            <Users className="w-4 h-4 text-purple-600" />
          </div>
          <h3 className="text-sm font-bold text-gray-800">Share “{project?.name || "workspace"}”</h3>
        </div>
        <button type="button" onClick={onClose} aria-label="Close sharing" className="p-1.5 hover:bg-white/60 rounded-lg text-gray-400 transition-colors"><X className="w-4 h-4" /></button>
      </div>

      <div className="p-5 space-y-4 overflow-y-auto">
        {/* Invite people */}
        <div>
          <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-2 block">Invite people</label>
          <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-purple-200 focus-within:border-purple-300 transition-all min-h-[42px]">
            {pending.map(email => (
              <span key={email} className="flex items-center gap-1 bg-purple-100 text-purple-700 text-xs font-medium pl-2.5 pr-1.5 py-1 rounded-full">
                {email}
                <button onClick={() => setPending(prev => prev.filter(p => p !== email))} className="hover:bg-purple-200 rounded-full p-0.5"><X className="w-3 h-3" /></button>
              </span>
            ))}
            <input value={emailInput} onChange={e => setEmailInput(e.target.value)} onKeyDown={handleKeyDown} onBlur={addPending}
              placeholder={pending.length ? "Add another…" : "name@company.com"}
              className="flex-1 min-w-[140px] px-1.5 py-1 text-xs bg-transparent focus:outline-none" />
          </div>
          <p className="text-[10px] text-gray-400 mt-1.5">{emailDeliveryAvailable === false ? "The invitation will appear in Shared with me. Email is not configured, so NexBoard will provide a secure link for you to copy." : "They'll get an email and an invitation in their Shared with me tab to accept or decline."}</p>
        </div>

        {/* Role selector */}
        <div className="grid grid-cols-4 gap-1.5">
          {ROLES.map(r => (
            <button key={r} onClick={() => setRole(r)}
              className={`py-2 px-1 rounded-xl text-[11px] font-semibold transition-all border ${role === r ? "bg-purple-50 border-purple-300 text-purple-700 shadow-sm" : "bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100"}`}>
              <span className="block">{r}</span>
              <span className="block text-[8px] font-normal opacity-70 mt-0.5 leading-tight">{ROLE_DESC[r]}</span>
            </button>
          ))}
        </div>

        <input value={message} onChange={e => setMessage(e.target.value)} placeholder="Optional message (included in the invite)…"
          className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-200" />

        <button onClick={handleInvite} disabled={inviting || !canInvite}
          className="w-full py-2.5 rounded-xl text-sm font-bold text-white transition-all disabled:opacity-40 flex items-center justify-center gap-2 hover:opacity-90"
          style={{ background: sentCount > 0 ? "#22c55e" : "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
          {sentCount > 0 ? <><Check className="w-4 h-4" /> {sentCount} invitation{sentCount > 1 ? "s" : ""} {emailDeliveryAvailable === false ? "created" : "sent"}!</>
            : inviting ? <><Loader className="w-4 h-4 animate-spin" /> Sending…</>
            : <><Plus className="w-4 h-4" /> Send invitation{pending.length > 1 ? "s" : ""}</>}
        </button>

        {inviteError && (
          <p className="text-[11px] text-red-500 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{inviteError}</p>
        )}
        {inviteNotice && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{inviteNotice}</p>}
        {oneTimeInviteLinks.length > 0 && <div className="space-y-2 rounded-xl border border-violet-100 bg-violet-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">One-time secure links</p>{oneTimeInviteLinks.map((item) => <div key={item.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-[10px] text-gray-600">{item.email}</span><button onClick={() => copyInviteLink(item)} className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-violet-700 shadow-sm"><Copy className="h-3 w-3" />Copy link</button></div>)}</div>}

        {/* Pending invitations */}
        {invitations.length > 0 && (
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1"><Clock className="w-3 h-3" /> Pending invitations</p>
            <div className="space-y-1">
              {invitations.map(inv => (
                <div key={inv.id} className="flex items-center justify-between py-1.5 px-2 rounded-xl bg-amber-50/60 border border-amber-100 group">
                  <div className="min-w-0">
                    <p className="text-xs text-gray-700 truncate font-medium">{inv.invited_email}</p>
                    <p className="text-[9px] text-amber-600 font-semibold">Invited as {inv.role} · {inv.email_delivery_status === "sent" ? "email sent" : inv.email_delivery_status === "sending" ? "email sending" : inv.email_delivery_status === "queued" ? "email queued" : inv.email_delivery_status === "retrying" ? "email retrying" : inv.email_delivery_status === "failed" ? "email delivery failed" : "awaiting response"}</p>
                  </div>
                  <div className="flex flex-shrink-0 items-center"><button onClick={() => resendInvite(inv)} title="Rotate link and resend invitation" className="px-2 py-1 text-[10px] font-semibold text-violet-600 hover:bg-white rounded-lg">Resend</button><button onClick={() => revokeInvite(inv)} title="Revoke invitation" className="text-[10px] font-semibold text-gray-400 hover:text-red-500 px-2 py-1 rounded-lg hover:bg-white transition-all">Revoke</button></div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* People with access */}
        <div>
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-2">People with access</p>
          <div className="space-y-1 max-h-44 overflow-y-auto">
            <div className="flex items-center justify-between py-1.5 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-gray-700 to-gray-900 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                  {(project?.owner_email?.[0] || "?").toUpperCase()}
                </div>
                <span className="text-xs text-gray-700 truncate">{project?.owner_email}</span>
              </div>
              <span className="text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full flex-shrink-0">Owner</span>
            </div>
            {collaborators.map(email => {
              const profile = memberProfiles[email] || {};
              return (
              <div key={email} className="flex items-center justify-between py-1.5 px-1 group">
                <div className="flex items-center gap-2 min-w-0">
                  {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-7 w-7 flex-shrink-0 rounded-full object-cover" /> : <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0" style={{ background: profile.profile_colour || "#7c3aed" }}>
                    {(profile.full_name?.[0] || email[0] || "?").toUpperCase()}
                  </div>}
                  <div className="min-w-0"><span className="block truncate text-xs text-gray-700">{profile.full_name || email}</span>{profile.full_name && <span className="block truncate text-[9px] text-gray-400">{email}</span>}</div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <select value={roles[email] || "Editor"} onChange={e => changeRole(email, e.target.value)}
                    className="text-[10px] text-gray-600 bg-gray-100 rounded-full px-1.5 py-0.5 focus:outline-none cursor-pointer">
                    {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <button onClick={() => removeCollaborator(email)} className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-red-50 text-gray-300 hover:text-red-500 transition-all">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );})}
          </div>
        </div>

        {/* Copy link */}
        <button onClick={copyLink}
          className="w-full py-2 rounded-xl text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2">
          {copied ? <><Check className="w-3.5 h-3.5 text-green-600" /> Link copied!</> : <><Link2 className="w-3.5 h-3.5" /> Copy workspace link (collaborators only)</>}
        </button>

        {/* Access and protected guest sharing */}
        <div className="pt-3 border-t border-gray-100 space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-white"><Globe className="h-4 w-4 text-blue-500" /></div>
              <div className="min-w-0"><p className="text-xs font-bold text-gray-700">Guest link</p><p className="text-[10px] text-gray-400">Internal member access stays separate. This link is for guests.</p></div>
            </div>
            <button onClick={togglePublic} disabled={publicBusy} aria-label={publicEnabled ? "Disable guest link" : "Enable guest link"} aria-pressed={publicEnabled}
              className={`relative h-5 w-9 flex-none rounded-full transition-colors ${publicEnabled ? "bg-blue-500" : "bg-gray-200"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${publicEnabled ? "left-[18px]" : "left-0.5"}`} />
            </button>
          </div>

          {publicEnabled && independentBackend && (
            <div className="space-y-3 rounded-xl border border-gray-200 p-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] font-bold text-gray-500">Guest permission
                  <select value={shareDraft.permission} onChange={(event) => setShareDraft((current) => ({ ...current, permission: event.target.value }))}
                    className="rounded-lg border border-gray-200 bg-white px-2 py-2 text-[11px] text-gray-700 outline-none focus:ring-2 focus:ring-purple-200">
                    <option value="view">View only</option><option value="comment">Comment</option><option value="review">Review</option><option value="approval">Approve or reject</option>
                  </select>
                </label>
                <label className="grid gap-1 text-[10px] font-bold text-gray-500">Expires
                  <input type="datetime-local" value={shareDraft.expiresAt ? new Date(shareDraft.expiresAt).toISOString().slice(0, 16) : ""}
                    onChange={(event) => setShareDraft((current) => ({ ...current, expiresAt: event.target.value ? new Date(event.target.value).toISOString() : null }))}
                    className="rounded-lg border border-gray-200 px-2 py-2 text-[10px] font-normal text-gray-700 outline-none focus:ring-2 focus:ring-purple-200" />
                </label>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-purple-50/70 px-3 py-2.5">
                <span className="flex items-center gap-2 text-[11px] font-bold text-purple-800"><KeyRound className="h-3.5 w-3.5" /> Protect with a six-character code</span>
                <input type="checkbox" checked={Boolean(shareDraft.protectWithCode)} onChange={(event) => setShareDraft((current) => ({ ...current, protectWithCode: event.target.checked }))} className="h-4 w-4 accent-purple-600" />
              </label>

              {shareConfig?.protected && (
                <div className="rounded-xl border border-purple-100 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-gray-400">Current access code</p>
                      <p className="mt-1 font-mono text-xl font-black tracking-[0.28em] text-purple-800">{codeVisible && shareConfig.code ? shareConfig.code : "••••••"}</p>
                    </div>
                    {shareConfig.code && <button onClick={() => setCodeVisible((value) => !value)} className="rounded-lg border border-gray-200 px-2 py-1.5 text-[10px] font-bold text-gray-500">{codeVisible ? "Hide" : "Reveal"}</button>}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    {shareConfig.code && <button onClick={() => navigator.clipboard?.writeText(shareConfig.code)} className="flex-1 rounded-lg bg-gray-100 px-2 py-1.5 text-[10px] font-bold text-gray-600"><Copy className="mr-1 inline h-3 w-3" />Copy code</button>}
                    <button onClick={() => setConfirmRegenerate(true)} className="flex-1 rounded-lg bg-purple-50 px-2 py-1.5 text-[10px] font-bold text-purple-700"><RefreshCw className="mr-1 inline h-3 w-3" />Regenerate</button>
                  </div>
                  {confirmRegenerate && <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] leading-4 text-amber-800">
                    The old code and every active guest session will stop working immediately.
                    <div className="mt-2 flex gap-1.5"><button onClick={regenerateCode} disabled={publicBusy} className="rounded-md bg-amber-600 px-2 py-1 font-bold text-white">Regenerate now</button><button onClick={() => setConfirmRegenerate(false)} className="rounded-md bg-white px-2 py-1 font-bold">Cancel</button></div>
                  </div>}
                </div>
              )}

              <label className="grid gap-1 text-[10px] font-bold text-gray-500">Allowed email domains <span className="font-normal text-gray-400">Optional, separated by commas</span>
                <input value={(shareDraft.allowedEmailDomains || []).join(", ")} onChange={(event) => setShareDraft((current) => ({ ...current, allowedEmailDomains: event.target.value.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean) }))}
                  placeholder="client.com, partner.org" className="rounded-lg border border-gray-200 px-2.5 py-2 text-[11px] font-normal text-gray-700 outline-none focus:ring-2 focus:ring-purple-200" />
              </label>

              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {[['requestGuestIdentity','Ask for guest name'],['discloseTitleBeforeAuth','Show title before entry'],['allowDownload','Allow downloads'],['allowCopy','Allow copy/export'],['allowPrint','Allow printing'],['presentationOnly','Presentation only']].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-[10px] font-medium text-gray-600"><input type="checkbox" checked={Boolean(shareDraft[key])} onChange={(event) => setShareDraft((current) => ({ ...current, [key]: event.target.checked }))} className="h-3.5 w-3.5 accent-purple-600" />{label}</label>
                ))}
              </div>

              <button onClick={saveShareSettings} disabled={publicBusy} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-slate-800 to-purple-700 py-2.5 text-[11px] font-bold text-white disabled:opacity-50">
                {publicBusy ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save guest settings
              </button>
            </div>
          )}

          {publicEnabled && publicUrl && <>
            <div className="flex items-center gap-1.5">
              <input readOnly value={publicUrl} onFocus={(event) => event.target.select()} aria-label="Guest link" className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-2 py-2 text-[10px] text-gray-500 outline-none" />
              <button onClick={copyPublicLink} className="flex flex-none items-center gap-1 rounded-lg px-2.5 py-2 text-[10px] font-bold text-white" style={{ background: publicCopied ? "#22c55e" : "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                {publicCopied ? <><Check className="h-3 w-3" />Copied</> : <><Copy className="h-3 w-3" />Copy</>}
              </button>
            </div>
            <button onClick={() => navigator.clipboard?.writeText(`${project?.name || "A NexBoard project"}\n${publicUrl}${shareConfig?.code ? `\nAccess code: ${shareConfig.code}` : ""}`)} className="w-full rounded-lg border border-purple-100 py-1.5 text-[10px] font-semibold text-purple-700 hover:bg-purple-50"><ShieldCheck className="mr-1 inline h-3 w-3" />Copy formatted share message</button>
            <a href={previewUrl} target="_blank" rel="noreferrer" className="flex w-full items-center justify-center gap-1 rounded-lg border border-blue-100 py-1.5 text-[10px] font-semibold text-blue-600 hover:bg-blue-50"><Eye className="h-3 w-3" />Preview as guest <ExternalLink className="h-2.5 w-2.5" /></a>
          </>}

          {shareError && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[10px] leading-4 text-red-600">{shareError}</p>}
        </div>
      </div>
    </div>
  );
}
