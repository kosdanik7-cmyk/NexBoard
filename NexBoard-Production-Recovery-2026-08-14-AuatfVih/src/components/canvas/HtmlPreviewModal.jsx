import React, { useState, useRef, useMemo, useEffect } from "react";
import { X, Maximize2, Minimize2, RotateCw, Pin } from "lucide-react";

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const safeScript = (value) => String(value || "").replace(/<\/script/gi, "<\\/script");

// Build a runnable, sandboxed document from a single file or a multi-file web project.
function importMapScript(packages = []) {
  const imports = Object.fromEntries((packages || []).filter((item) => item?.name).map((item) => [item.name, item.url || `https://esm.sh/${item.name}${item.version ? `@${item.version}` : ""}`]));
  return Object.keys(imports).length ? `<script type="importmap">${safeScript(JSON.stringify({ imports }))}<\/script>` : "";
}

function injectImportMap(documentSource, packages) {
  const map = importMapScript(packages);
  if (!map) return documentSource;
  return /<head[^>]*>/i.test(documentSource) ? documentSource.replace(/<head([^>]*)>/i, `<head$1>${map}`) : `${map}${documentSource}`;
}

export function buildDoc(code, language, files = [], packages = []) {
  const lang = (language || "html").toLowerCase();
  const byLanguage = (wanted) => files.filter(file => wanted.includes(file.language)).map(file => file.code || "").join("\n\n");

  if (lang === "html" && files.length > 1) {
    const html = code || byLanguage(["html"]);
    const css = byLanguage(["css"]);
    const js = byLanguage(["javascript", "typescript"]);
    const additions = `${css ? `<style>${css}</style>` : ""}${js ? `<script type="module">${safeScript(js)}<\/script>` : ""}`;
    if (/<\/body>/i.test(html)) return injectImportMap(html.replace(/<\/body>/i, `${additions}</body>`), packages);
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${importMapScript(packages)}${css ? `<style>${css}</style>` : ""}</head><body>${html}${js ? `<script type="module">${safeScript(js)}<\/script>` : ""}</body></html>`;
  }

  if (lang === "css") {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${code}</style></head><body style="margin:0;font-family:system-ui,sans-serif;padding:16px;">
      <h1>CSS Preview</h1>
      <p>This is a paragraph. Your styles are applied to this sample document.</p>
      <button>Button</button>
      <div class="box" style="margin-top:12px;">A div with class "box"</div>
      <ul><li>List item one</li><li>List item two</li></ul>
    </body></html>`;
  }

  if (lang === "javascript" || lang === "typescript") {
    // Strip basic TS type annotations so it runs in the browser
    const js = lang === "typescript"
      ? code.replace(/:\s*[A-Za-z_$][\w$<>\[\]., |&]*(?=[=,)\n;])/g, "").replace(/\b(interface|type)\s+[\s\S]*?\}\s*/g, "")
      : code;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${importMapScript(packages)}
      <style>
        body{margin:0;font-family:ui-monospace,Menlo,Consolas,monospace;background:#0f172a;color:#e2e8f0;padding:14px;font-size:13px;line-height:1.6}
        .log{padding:2px 0;border-bottom:1px solid #1e293b;white-space:pre-wrap;word-break:break-word}
        .err{color:#f87171}.warn{color:#fbbf24}.info{color:#93c5fd}
      </style></head><body><div id="__c"></div>
      <script>
        const out=document.getElementById('__c');
        const fmt=a=>a.map(x=>{try{return typeof x==='object'?JSON.stringify(x,null,2):String(x)}catch(e){return String(x)}}).join(' ');
        const put=(t,c)=>{const d=document.createElement('div');d.className='log '+(c||'');d.textContent=t;out.appendChild(d)};
        console.log=(...a)=>put(fmt(a));
        console.error=(...a)=>put('❌ '+fmt(a),'err');
        console.warn=(...a)=>put('⚠️ '+fmt(a),'warn');
        console.info=(...a)=>put(fmt(a),'info');
        window.onerror=(m)=>{put('❌ '+m,'err');return true};
      <\/script><script type="module">${safeScript(js)}<\/script></body></html>`;
  }

  if (lang === "react") {
    const source = safeScript(code);
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${importMapScript(packages)}<style>body{margin:0;font-family:Inter,system-ui,sans-serif}#root{min-height:100vh}</style></head><body><div id="root"></div><script src="https://cdn.jsdelivr.net/npm/@babel/standalone@7/babel.min.js"><\/script><script type="text/babel" data-type="module" data-presets="react,typescript">${source}<\/script></body></html>`;
  }

  if (lang === "python") {
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#0f172a;color:#d1fae5;font:13px/1.6 ui-monospace,monospace;white-space:pre-wrap}.muted{color:#94a3b8}.err{color:#fca5a5}</style></head><body><div id="out" class="muted">Loading the Python runtime…</div><script src="https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js"><\/script><script>const out=document.getElementById('out');(async()=>{try{const py=await loadPyodide();let text='';py.setStdout({batched:s=>{text+=s+'\\n';out.textContent=text}});py.setStderr({batched:s=>{text+=s+'\\n';out.textContent=text;out.className='err'}});const result=await py.runPythonAsync(${JSON.stringify(code)});if(result!==undefined&&result!==null)text+=String(result);out.className='';out.textContent=text||'(program finished with no output)'}catch(e){out.className='err';out.textContent=e.stack||e.message}})();<\/script></body></html>`;
  }

  if (lang === "sql") {
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#0f172a;color:#e2e8f0;font:13px/1.5 ui-monospace,monospace}table{border-collapse:collapse;margin:10px 0}th,td{border:1px solid #475569;padding:6px 9px;text-align:left}th{background:#1e293b}.err{color:#fca5a5}</style></head><body><div id="out">Loading the SQL runtime…</div><script src="https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/sql-wasm.js"><\/script><script>(async()=>{const out=document.getElementById('out');try{const SQL=await initSqlJs({locateFile:f=>'https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/'+f});const db=new SQL.Database();const results=db.exec(${JSON.stringify(code)});out.innerHTML=results.length?results.map(r=>'<table><thead><tr>'+r.columns.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+r.values.map(row=>'<tr>'+row.map(v=>'<td>'+String(v??'NULL').replace(/[&<>]/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[s]))+'</td>').join('')+'</tr>').join('')+'</tbody></table>').join(''):'Query completed. No rows returned.'}catch(e){out.className='err';out.textContent=e.message}})();<\/script></body></html>`;
  }

  if (lang === "markdown") {
    const rendered = escapeHtml(code)
      .replace(/^### (.+)$/gm, "<h3>$1</h3>").replace(/^## (.+)$/gm, "<h2>$1</h2>").replace(/^# (.+)$/gm, "<h1>$1</h1>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`(.+?)`/g, "<code>$1</code>")
      .replace(/^- (.+)$/gm, "<li>$1</li>").replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br>");
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{max-width:780px;margin:40px auto;padding:0 24px;font:16px/1.65 system-ui;color:#172033}code{background:#eef2ff;padding:2px 5px;border-radius:5px}h1,h2,h3{line-height:1.2}</style></head><body><p>${rendered}</p></body></html>`;
  }

  if (lang === "json") {
    let formatted;
    try { formatted = JSON.stringify(JSON.parse(code), null, 2); } catch (error) { formatted = `Invalid JSON: ${error.message}\n\n${code}`; }
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#0f172a;color:#c4b5fd;font:13px/1.55 ui-monospace,monospace;white-space:pre-wrap}</style></head><body>${escapeHtml(formatted)}</body></html>`;
  }

  // HTML — use as-is, or wrap a fragment
  return code.includes("<html")
    ? injectImportMap(code, packages)
    : `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:system-ui,sans-serif;">${code}</body></html>`;
}

export default function HtmlPreviewModal({ code, language = "html", files = [], packages = [], onPin, onClose }) {
  const [pos, setPos] = useState({ x: window.innerWidth / 2 - 360, y: window.innerHeight / 2 - 280 });
  const [size, setSize] = useState({ w: 720, h: 540 });
  const [maximized, setMaximized] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const dragData = useRef(null);

  const doc = useMemo(() => buildDoc(code, language, files, packages), [code, language, files, packages, reloadKey]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const startDrag = (e) => {
    if (maximized) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, ox = pos.x, oy = pos.y;
    const mv = (e2) => setPos({ x: ox + (e2.clientX - sx), y: oy + (e2.clientY - sy) });
    const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
  };

  const startResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, sw = size.w, sh = size.h;
    const mv = (e2) => setSize({ w: Math.max(360, sw + (e2.clientX - sx)), h: Math.max(260, sh + (e2.clientY - sy)) });
    const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
  };

  const box = maximized
    ? { left: 24, top: 24, width: window.innerWidth - 48, height: window.innerHeight - 48 }
    : { left: pos.x, top: pos.y, width: size.w, height: size.h };

  return (
    <div className="fixed inset-0 z-[300]" style={{ pointerEvents: "none" }}>
      <div
        className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col absolute"
        style={{
          ...box, pointerEvents: "all",
          animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)",
          boxShadow: "0 24px 70px rgba(0,0,0,0.35)",
        }}
      >
        <style>{`@keyframes popIn{from{opacity:0;transform:scale(0.9)}to{opacity:1;transform:scale(1)}}`}</style>

        {/* Title bar (draggable) */}
        <div onMouseDown={startDrag}
          className="flex items-center justify-between px-3 py-2 bg-[#1e293b] border-b border-white/10 flex-shrink-0 select-none"
          style={{ cursor: maximized ? "default" : "grab" }}>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-red-500/80 hover:bg-red-500 cursor-pointer" onClick={onClose} />
            <div className="w-3 h-3 rounded-full bg-yellow-500/80 hover:bg-yellow-500 cursor-pointer" onClick={() => setMaximized(false)} />
            <div className="w-3 h-3 rounded-full bg-green-500/80 hover:bg-green-500 cursor-pointer" onClick={() => setMaximized(m => !m)} />
          </div>
          <span className="text-slate-300 text-[11px] font-semibold capitalize">{language} Preview</span>
          <div className="flex items-center gap-1">
            {onPin && <button onClick={() => onPin({ srcDoc: doc })} className="p-1 rounded hover:bg-white/10 text-slate-400 transition-colors" title="Pin interactive preview to canvas"><Pin className="w-3.5 h-3.5" /></button>}
            <button onClick={() => setReloadKey(k => k + 1)} className="p-1 rounded hover:bg-white/10 text-slate-400 transition-colors" title="Reload">
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setMaximized(m => !m)} title={maximized ? "Restore preview" : "Maximize preview"} aria-label={maximized ? "Restore preview" : "Maximize preview"} className="p-1 rounded hover:bg-white/10 text-slate-400 transition-colors">
              {maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button onClick={onClose} title="Close preview" aria-label="Close preview" className="p-1 rounded hover:bg-white/10 text-slate-400 transition-colors">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <iframe
          key={reloadKey}
          srcDoc={doc}
          className="flex-1 w-full border-none bg-white"
          sandbox="allow-scripts allow-forms allow-popups allow-modals"
          title="Live Preview"
        />

        {!maximized && (
          <div onMouseDown={startResize}
            className="absolute bottom-0 right-0 w-8 h-8 cursor-se-resize flex items-end justify-end p-2"
            style={{ zIndex: 10 }}>
            <div className="w-3 h-3 border-r-2 border-b-2 border-gray-400 rounded-br opacity-70" />
          </div>
        )}
      </div>
    </div>
  );
}
