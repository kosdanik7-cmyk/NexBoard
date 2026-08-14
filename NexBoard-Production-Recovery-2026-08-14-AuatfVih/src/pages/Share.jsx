import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, Loader, LockKeyhole, Maximize2, MessageSquare, Send, ShieldCheck, XCircle, ZoomIn, ZoomOut } from "lucide-react";
import CanvasBoard from "@/components/canvas/CanvasBoard.jsx";
import WatermarkOverlay from "@/components/canvas/themes/WatermarkOverlay.jsx";
import ErrorBoundary from "@/components/ErrorBoundary";
import { shareClient } from "@/api/backend/shareClient";
import { useNavigate, useParams } from "react-router-dom";

const noop = () => {};
const CODE_LENGTH = 6;
const CODE_PATTERN = /[23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g;

function cleanCode(value) {
  return (String(value).toUpperCase().match(CODE_PATTERN) || []).join("").slice(0, CODE_LENGTH);
}

function AccessScreen({ share, busy, error, cooldown, onSubmit }) {
  const [code, setCode] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const inputs = useRef([]);
  const accent = share?.portalBranding?.accentColor || "#6d28d9";
  /** @type {React.CSSProperties & Record<string, string>} */
  const pageStyle = { "--guest-accent": accent };

  const updateCell = (index, value) => {
    const incoming = cleanCode(value);
    if (incoming.length > 1) {
      setCode(incoming);
      inputs.current[Math.min(incoming.length, CODE_LENGTH) - 1]?.focus();
      return;
    }
    const cells = code.padEnd(CODE_LENGTH, " ").split("");
    cells[index] = incoming || " ";
    const next = cells.join("").replaceAll(" ", "");
    setCode(next);
    if (incoming && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  };

  const onKeyDown = (index, event) => {
    if (event.key === "Backspace" && !code[index] && index > 0) inputs.current[index - 1]?.focus();
    if (event.key === "ArrowLeft" && index > 0) inputs.current[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
    if (event.key === "Enter") onSubmit({ code, guestName, guestEmail });
  };

  const onPaste = (event) => {
    const pasted = cleanCode(event.clipboardData.getData("text"));
    if (!pasted) return;
    event.preventDefault();
    setCode(pasted);
    inputs.current[Math.min(pasted.length, CODE_LENGTH) - 1]?.focus();
  };

  const identityReady = !share?.requestGuestIdentity || guestName.trim();
  const codeReady = !share?.requiresCode || code.length === CODE_LENGTH;

  return (
    <main className="guest-access-page min-h-[100dvh] flex items-center justify-center px-4 py-10 bg-slate-950 text-slate-100" style={pageStyle}>
      <div className="guest-access-ambient" aria-hidden="true" />
      <section className={`guest-access-card relative w-full max-w-md rounded-[28px] border border-white/10 bg-slate-900/90 p-6 sm:p-8 shadow-2xl backdrop-blur-xl ${error ? "guest-access-shake" : ""}`}>
        <div className="flex items-center justify-between gap-4">
          <a href="/" aria-label="NexBoard home" className="flex items-center gap-2.5">
            <img src="/nexboard-logo-192.png" alt="" className="h-9 w-9 rounded-xl object-contain" />
            <span className="font-black tracking-tight">NexBoard</span>
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Secure link
          </span>
        </div>

        <div className="mt-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
            <LockKeyhole className="h-5 w-5" style={{ color: accent }} />
          </div>
          <h1 className="mt-5 text-2xl font-black tracking-tight">{share?.title || "Open a shared board"}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-400">{share?.collaborationMessage || "A secure NexBoard guest workspace"}</p>
        </div>

        {share?.requiresCode && (
          <fieldset className="mt-8">
            <legend className="mb-3 w-full text-center text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">Six-character access code</legend>
            <div className="grid grid-cols-6 gap-2" onPaste={onPaste}>
              {Array.from({ length: CODE_LENGTH }, (_, index) => (
                <input key={index} ref={(element) => { inputs.current[index] = element; }} value={code[index] || ""}
                  onChange={(event) => updateCell(index, event.target.value)} onKeyDown={(event) => onKeyDown(index, event)}
                  autoFocus={index === 0} autoCapitalize="characters" autoComplete="off" inputMode="text" maxLength={1}
                  aria-label={`Access code character ${index + 1}`}
                  className="aspect-square min-w-0 rounded-xl border border-white/10 bg-white/[0.06] text-center text-lg font-black uppercase outline-none transition focus:-translate-y-0.5 focus:border-[var(--guest-accent)] focus:ring-4 focus:ring-purple-500/15" />
              ))}
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">Paste the complete code or type each character.</p>
          </fieldset>
        )}

        {share?.requestGuestIdentity && (
          <div className="mt-6 grid gap-3">
            <label className="grid gap-1.5 text-xs font-semibold text-slate-300">Your name
              <input value={guestName} onChange={(event) => setGuestName(event.target.value)} maxLength={120} autoComplete="name"
                className="rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-sm text-white outline-none transition focus:border-[var(--guest-accent)] focus:ring-4 focus:ring-purple-500/15" />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-300">Email address <span className="font-normal text-slate-500">(when required by the owner)</span>
              <input value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} type="email" autoComplete="email"
                className="rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-sm text-white outline-none transition focus:border-[var(--guest-accent)] focus:ring-4 focus:ring-purple-500/15" />
            </label>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-400/20 bg-rose-400/10 px-3.5 py-3 text-xs leading-5 text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
            <span>{error}{cooldown > 0 ? ` Try again in ${cooldown}s.` : ""}</span>
          </div>
        )}

        <button type="button" disabled={busy || cooldown > 0 || !identityReady || !codeReady}
          onClick={() => onSubmit({ code, guestName, guestEmail })}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: `linear-gradient(135deg, ${accent}, #2563eb)` }}>
          {busy ? <><Loader className="h-4 w-4 animate-spin" /> Verifying securely…</> : <>Open shared board <Eye className="h-4 w-4" /></>}
        </button>

        {share?.contactOwnerMessage && <p className="mt-4 text-center text-[11px] leading-5 text-slate-500">{share.contactOwnerMessage}</p>}
      </section>
    </main>
  );
}

function ReviewToolbar({ token, board, onBoardChange }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const permission = board?.guest?.permission;
  if (!permission || permission === "view") return null;

  const sendComment = async () => {
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      const { comment } = await shareClient.addGuestComment(token, { body: message.trim(), position: {} });
      onBoardChange((current) => ({ ...current, comments: [...(current.comments || []), comment] }));
      setMessage("");
    } finally { setBusy(false); }
  };

  const decide = async (status) => {
    if (busy) return;
    setBusy(true);
    try {
      const { review } = await shareClient.updateGuestReview(token, { status, message: message.trim(), checklist: [] });
      onBoardChange((current) => ({ ...current, review }));
      setMessage("");
    } finally { setBusy(false); }
  };

  return (
    <aside aria-label="Guest review toolbar" className="absolute bottom-4 left-1/2 z-30 flex w-[min(720px,calc(100%-24px))] -translate-x-1/2 items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-2xl backdrop-blur">
      <MessageSquare className="ml-1 h-4 w-4 flex-none text-violet-600" />
      <input value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void sendComment(); }}
        placeholder="Leave review feedback…" aria-label="Guest review feedback"
        className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-violet-200" />
      <button onClick={sendComment} disabled={busy || !message.trim()} className="rounded-xl bg-violet-600 p-2 text-white disabled:opacity-40" aria-label="Send comment"><Send className="h-4 w-4" /></button>
      {permission === "approval" && <>
        <button onClick={() => decide("approved")} disabled={busy} className="hidden items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700 sm:flex"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>
        <button onClick={() => decide("changes_requested")} disabled={busy} className="hidden items-center gap-1 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-700 sm:flex"><AlertTriangle className="h-3.5 w-3.5" /> Changes</button>
        <button onClick={() => decide("rejected")} disabled={busy} className="hidden items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 sm:flex"><XCircle className="h-3.5 w-3.5" /> Reject</button>
      </>}
    </aside>
  );
}

export default function Share() {
  const navigate = useNavigate();
  const { token: pathToken = "" } = useParams();
  const legacyToken = new URLSearchParams(window.location.search).get("sid") || "";
  const token = pathToken || legacyToken;
  const [status, setStatus] = useState(null);
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!pathToken && legacyToken) navigate(`/share/${encodeURIComponent(legacyToken)}`, { replace: true });
  }, [legacyToken, navigate, pathToken]);

  const establishSession = useCallback(async (input = {}) => {
    if (!token) return;
    setVerifying(true); setError("");
    try {
      const response = await shareClient.createGuestSession(token, input);
      setBoard(response.board);
    } catch (failure) {
      setError(failure?.message || "The access details were not accepted.");
      setCooldown(Number(failure?.details?.retryAfterSeconds || 0));
    } finally { setVerifying(false); }
  }, [token]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!token) { setError("This link is missing its share token."); setLoading(false); return; }
      try {
        const response = await shareClient.publicStatus(token);
        if (!active) return;
        setStatus(response.share);
        try {
          const existing = await shareClient.getGuestBoard(token);
          if (active) setBoard(existing.board);
        } catch {
          if (!response.share.requiresCode && !response.share.requestGuestIdentity && active) await establishSession({});
        }
      } catch (failure) {
        if (active) setError(failure?.message || "This shared board is unavailable.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [token, establishSession]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!board || !token) return undefined;
    const timer = window.setInterval(async () => {
      try {
        const response = await shareClient.getGuestBoard(token);
        setBoard(response.board);
      } catch (failure) {
        if ([401, 404, 410].includes(failure?.status)) {
          setBoard(null);
          setError(failure?.message || "This guest session was revoked.");
        }
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [board, token]);

  const zoomFit = useCallback((objects) => {
    const positioned = (objects || []).filter((object) => Number.isFinite(object.x) && Number.isFinite(object.y));
    const element = document.querySelector("[data-canvas-bg]");
    if (!positioned.length || !element) { setZoom(1); setPan({ x: 0, y: 0 }); return; }
    const minX = Math.min(...positioned.map((object) => object.x));
    const minY = Math.min(...positioned.map((object) => object.y));
    const maxX = Math.max(...positioned.map((object) => object.x + Math.abs(object.w || 100)));
    const maxY = Math.max(...positioned.map((object) => object.y + Math.abs(object.h || 100)));
    const width = maxX - minX + 80;
    const height = maxY - minY + 80;
    const viewport = element.getBoundingClientRect();
    const nextZoom = Math.max(0.08, Math.min(0.9, viewport.width / width, viewport.height / height));
    setZoom(nextZoom);
    setPan({ x: (viewport.width - width * nextZoom) / 2 - (minX - 40) * nextZoom, y: (viewport.height - height * nextZoom) / 2 - (minY - 40) * nextZoom });
  }, []);

  useEffect(() => {
    if (!board?.objects) return undefined;
    const timer = window.setTimeout(() => zoomFit(board.objects), 60);
    return () => window.clearTimeout(timer);
  }, [board?.project?.id, zoomFit]);

  if (loading) return <div className="min-h-[100dvh] bg-slate-950 text-white flex items-center justify-center"><Loader className="h-6 w-6 animate-spin" aria-label="Loading shared board" /></div>;
  if (!board) return <AccessScreen share={status} busy={verifying} error={error} cooldown={cooldown} onSubmit={establishSession} />;

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-50 overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/nexboard-logo-192.png" alt="NexBoard" className="h-7 w-7 flex-none object-contain" />
          <p className="truncate text-sm font-bold text-gray-800">{board.project?.name || "Shared board"}</p>
          <span className="hidden items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600 sm:flex"><Eye className="h-3 w-3" /> {board.guest?.permission === "view" ? "View only" : "Guest review"}</span>
        </div>
        <div className="flex flex-none items-center gap-1">
          <button onClick={() => setZoom((value) => Math.max(0.1, value - 0.1))} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></button>
          <span className="w-10 text-center text-[11px] font-semibold tabular-nums text-gray-500">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((value) => Math.min(3, value + 0.1))} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></button>
          <button onClick={() => zoomFit(board.objects)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Fit board to screen"><Maximize2 className="h-4 w-4" /></button>
          <a href="/auth" className="ml-1 rounded-xl bg-violet-600 px-3 py-2 text-[11px] font-bold text-white">Create a board</a>
        </div>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <ErrorBoundary title="This board could not be displayed" message="Reload the page or ask the board owner for a new link.">
          <CanvasBoard objects={board.objects || []} selectedIds={[]} onSelectIds={noop} onUpdateObject={noop} onDeleteObject={noop} onAddObject={noop}
            tool="select" zoom={zoom} onZoomChange={setZoom} pan={pan} onPanChange={setPan} drawColor="#1e3a5f" drawSize={3}
            eraserMode="immediate" presenceUsers={[]} onCursorMove={noop} currentUserId="" bgStyle="dots" selectAreaMode={false}
            onAreaSelected={noop} snapToGrid={false} onHoveredIdsChange={noop} onDragStart={noop} onDragEnd={noop}
            onMoveGroupChildren={noop} onUngroup={noop} presenterMode isDark={false} />
        </ErrorBoundary>
        <WatermarkOverlay watermark={board.project?.boardTheme?.watermark} context="guest" />
        <ReviewToolbar token={token} board={board} onBoardChange={setBoard} />
      </div>
    </div>
  );
}
