import React, { useState, useCallback, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Copy, Check, Play, Terminal, Sparkles, Globe, Upload, Download, Plus, FileCode2, PackageOpen } from "lucide-react";
import { base44 } from "@/api/base44Client";
import HtmlPreviewModal from "./HtmlPreviewModal";
import useBufferedValue from "@/hooks/useBufferedValue";
import CodeWorkspaceTools from "./CodeWorkspaceTools";

const LANGUAGES = [
  "javascript","typescript","python","java","cpp","c","go","rust",
  "ruby","php","swift","kotlin","scala","r","bash","sql",
  "html","css","react","json","yaml","toml","dockerfile","graphql","markdown",
];

// Sandboxed browser runtimes: web, React, Python (Pyodide), and SQL (sql.js).
const PREVIEW_LANGS = ["html", "css", "javascript", "typescript", "react", "python", "sql", "markdown", "json"];

const EXTENSION_LANGUAGE = {
  js: "javascript", jsx: "react", ts: "typescript", tsx: "react", py: "python", html: "html", htm: "html", css: "css",
  java: "java", cpp: "cpp", cc: "cpp", c: "c", go: "go", rs: "rust", rb: "ruby", php: "php", swift: "swift",
  kt: "kotlin", scala: "scala", r: "r", sh: "bash", sql: "sql", json: "json", yaml: "yaml", yml: "yaml",
  toml: "toml", graphql: "graphql", gql: "graphql", md: "markdown",
};
const DEFAULT_EXTENSION = { javascript: "js", typescript: "ts", python: "py", react: "jsx", markdown: "md", cpp: "cpp", bash: "sh", graphql: "graphql", dockerfile: "Dockerfile" };
const languageForName = (name) => EXTENSION_LANGUAGE[(name.split(".").pop() || "").toLowerCase()] || (name.toLowerCase() === "dockerfile" ? "dockerfile" : "javascript");
const defaultFileName = (language, index = 1) => language === "html" ? "index.html" : language === "css" ? "styles.css" : language === "react" ? "App.jsx" : `main${index > 1 ? index : ""}.${DEFAULT_EXTENSION[language] || language}`;

// ── Syntax tokenizer ────────────────────────────────────────────────────────
const TOKEN_RULES = {
  javascript: {
    keywords: /\b(const|let|var|function|return|if|else|for|while|do|class|extends|import|export|from|default|async|await|new|this|typeof|instanceof|null|undefined|true|false|throw|try|catch|finally|switch|case|break|continue|delete|in|of|void|yield|static|get|set|super)\b/g,
    strings: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g,
    comments: /(\/\/.*$|\/\*[\s\S]*?\*\/)/gm,
    numbers: /\b(\d+\.?\d*)\b/g,
    builtins: /\b(console|Math|Array|Object|String|Number|Boolean|Promise|setTimeout|setInterval|fetch|document|window)\b/g,
  },
  typescript: {
    keywords: /\b(const|let|var|function|return|if|else|for|while|do|class|extends|import|export|from|default|async|await|new|this|type|interface|enum|implements|declare|abstract|readonly|private|public|protected|null|undefined|true|false|throw|try|catch|finally|switch|case|break|continue|void|never|any|unknown|string|number|boolean)\b/g,
    strings: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g,
    comments: /(\/\/.*$|\/\*[\s\S]*?\*\/)/gm,
    numbers: /\b(\d+\.?\d*)\b/g,
  },
  python: {
    keywords: /\b(def|class|return|if|elif|else|for|while|import|from|as|and|or|not|True|False|None|lambda|yield|with|pass|break|continue|try|except|finally|raise|in|is|global|nonlocal|assert|del|async|await)\b/g,
    strings: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|"""[\s\S]*?"""|'''[\s\S]*?''')/g,
    comments: /(#.*$)/gm,
    numbers: /\b(\d+\.?\d*)\b/g,
    builtins: /\b(print|len|range|input|int|str|float|list|dict|set|tuple|type|isinstance|enumerate|zip|map|filter|sorted|sum|min|max|abs)\b/g,
  },
  html: {
    tags: /(<\/?)([a-zA-Z][a-zA-Z0-9-]*)/g,
    attrs: /\s([a-zA-Z-]+)=/g,
    strings: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g,
    comments: /(<!--[\s\S]*?-->)/g,
  },
  css: {
    properties: /\b([a-z-]+)(?=\s*:)/g,
    strings: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g,
    comments: /(\/\*[\s\S]*?\*\/)/g,
    numbers: /\b(\d+\.?\d*(px|em|rem|%|vh|vw|pt|s|ms)?)\b/g,
  },
};

// Use JS rules as fallback for C-family languages
["java","cpp","c","go","rust","kotlin","scala","swift","php"].forEach(l => {
  TOKEN_RULES[l] = TOKEN_RULES.javascript;
});
TOKEN_RULES.bash = {
  keywords: /\b(if|then|else|elif|fi|for|while|do|done|case|esac|function|return|exit|echo|export|source|local|readonly)\b/g,
  strings: /("(?:[^"\\]|\\.)*"|'[^']*')/g,
  comments: /(#.*$)/gm,
};
TOKEN_RULES.ruby = {
  keywords: /\b(def|class|module|end|if|unless|else|elsif|then|case|when|while|until|for|in|do|begin|rescue|ensure|raise|return|true|false|nil|and|or|not|require|include|extend|attr_reader|attr_writer|attr_accessor)\b/g,
  strings: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g,
  comments: /(#.*$)/gm,
  numbers: /\b(\d+\.?\d*)\b/g,
};

const TOKEN_COLORS = {
  keyword: "#c792ea",
  string: "#f9c860",
  comment: "#546e7a",
  number: "#f78c6c",
  builtin: "#82aaff",
  tag: "#89ddff",
  attr: "#c792ea",
  property: "#89ddff",
  default: "#cdd6f4",
};

function tokenizeLine(line, lang) {
  if (!line && line !== "") return [{ type: "default", text: " " }];
  const rules = TOKEN_RULES[lang] || TOKEN_RULES.javascript;
  const tokens = [];

  const addTokens = (pattern, type) => {
    const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(line)) !== null) {
      tokens.push({ start: m.index, end: m.index + m[0].length, type });
    }
  };

  if (rules.comments) addTokens(rules.comments, "comment");
  if (rules.strings) addTokens(rules.strings, "string");
  if (rules.keywords) addTokens(rules.keywords, "keyword");
  if (rules.numbers) addTokens(rules.numbers, "number");
  if (rules.builtins) addTokens(rules.builtins, "builtin");
  if (rules.tags) addTokens(rules.tags, "tag");
  if (rules.attrs) addTokens(rules.attrs, "attr");
  if (rules.properties) addTokens(rules.properties, "property");

  tokens.sort((a, b) => a.start - b.start);
  const result = [];
  let cursor = 0;
  for (const tok of tokens) {
    if (tok.start < cursor) continue;
    if (tok.start > cursor) result.push({ type: "default", text: line.slice(cursor, tok.start) });
    result.push({ type: tok.type, text: line.slice(tok.start, tok.end) });
    cursor = tok.end;
  }
  if (cursor < line.length) result.push({ type: "default", text: line.slice(cursor) });
  return result.length ? result : [{ type: "default", text: line }];
}

function getIndent(line) {
  const m = line.match(/^(\s*)/);
  return m ? m[1] : "";
}
function autoIndent(lang, line) {
  if (["python","yaml","toml"].includes(lang) && /:\s*$/.test(line.trimEnd())) return true;
  if (/\{\s*$/.test(line.trimEnd())) return true;
  return false;
}

export default function CodePanelObject({ object, selected, hovered, onSelect, onUpdate, onDelete, zoom, locked, onDragStart, onDragEnd }) {
  // Local code state for zero-lag typing — flush to parent on blur/debounce
  const [localCode, setLocalCode] = useState(object.code || "// Write your code here\n");
  const [showOutput, setShowOutput] = useState(false);
  const [output, setOutput] = useState(null);
  const [runError, setRunError] = useState(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [htmlPreview, setHtmlPreview] = useState(null);
  const [showWorkspaceTools, setShowWorkspaceTools] = useState(false);
  const [packages, setPackages] = useState(() => Array.isArray(object.packages) ? object.packages : []);
  const initialLanguage = object.language || "javascript";
  const [files, setFiles] = useState(() => Array.isArray(object.files) && object.files.length
    ? object.files.map((file, index) => ({ id: file.id || `file_${index}`, name: file.name || defaultFileName(file.language || initialLanguage, index + 1), language: file.language || languageForName(file.name || ""), code: file.code || "" }))
    : [{ id: "file_main", name: defaultFileName(initialLanguage), language: initialLanguage, code: object.code || "// Write your code here\n" }]);
  const [activeFileId, setActiveFileId] = useState(() => files[0]?.id || "file_main");
  const textareaRef = useRef(null);
  const importRef = useRef(null);
  const flushTimer = useRef(null);
  const localCodeRef = useRef(localCode);

  // Sync from parent only if genuinely different (e.g. collaborative update)
  useEffect(() => {
    if (object.code !== localCodeRef.current) {
      setLocalCode(object.code || "");
      localCodeRef.current = object.code || "";
    }
  }, [object.code]);

  const activeFile = files.find(file => file.id === activeFileId) || files[0];
  const language = activeFile?.language || object.language || "javascript";
  const [title, onTitleChange, flushTitle] = useBufferedValue(object.title || "Code", (val) => onUpdate({ title: val }));
  const w = expanded ? Math.max(object.w || 500, 700) : (object.w || 500);
  const h = expanded ? Math.max(object.h || 320, 480) : (object.h || 320);

  const handleCodeChange = useCallback((e) => {
    const val = e.target.value;
    setLocalCode(val);
    localCodeRef.current = val;
    // Debounce flush to parent (150ms) — keeps parent/canvas in sync without blocking typing
    clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(() => {
      const nextFiles = files.map(file => file.id === activeFileId ? { ...file, code: val } : file);
      setFiles(nextFiles);
      onUpdate({ code: val, language, files: nextFiles });
    }, 150);
  }, [onUpdate, files, activeFileId, language]);

  const flushNow = useCallback(() => {
    clearTimeout(flushTimer.current);
    const nextFiles = files.map(file => file.id === activeFileId ? { ...file, code: localCodeRef.current } : file);
    setFiles(nextFiles);
    onUpdate({ code: localCodeRef.current, language, files: nextFiles });
  }, [onUpdate, files, activeFileId, language]);

  const switchFile = (id) => {
    const currentFiles = files.map(file => file.id === activeFileId ? { ...file, code: localCodeRef.current } : file);
    const next = currentFiles.find(file => file.id === id);
    if (!next) return;
    setFiles(currentFiles);
    setActiveFileId(id);
    setLocalCode(next.code || "");
    localCodeRef.current = next.code || "";
    onUpdate({ code: next.code || "", language: next.language, files: currentFiles });
  };

  const addFile = () => {
    flushNow();
    const id = `file_${Date.now()}`;
    const file = { id, name: defaultFileName(language, files.length + 1), language, code: "" };
    const nextFiles = [...files, file];
    setFiles(nextFiles);
    setActiveFileId(id);
    setLocalCode("");
    localCodeRef.current = "";
    onUpdate({ code: "", language, files: nextFiles });
  };

  const removeFile = (id) => {
    if (files.length <= 1) return;
    const nextFiles = files.filter(file => file.id !== id);
    const next = id === activeFileId ? nextFiles[0] : nextFiles.find(file => file.id === activeFileId);
    setFiles(nextFiles);
    if (id === activeFileId && next) {
      setActiveFileId(next.id);
      setLocalCode(next.code || "");
      localCodeRef.current = next.code || "";
      onUpdate({ code: next.code || "", language: next.language, files: nextFiles });
    } else onUpdate({ files: nextFiles });
  };

  const importFiles = async (event) => {
    const incoming = await Promise.all(Array.from(event.target.files || []).slice(0, 20).map(async (file, index) => ({
      id: `file_${Date.now()}_${index}`,
      name: file.name,
      language: languageForName(file.name),
      code: await file.text(),
    })));
    event.target.value = "";
    if (!incoming.length) return;
    flushNow();
    const nextFiles = [...files, ...incoming];
    const next = incoming[0];
    setFiles(nextFiles);
    setActiveFileId(next.id);
    setLocalCode(next.code);
    localCodeRef.current = next.code;
    onUpdate({ code: next.code, language: next.language, files: nextFiles });
  };

  const downloadProject = () => {
    flushNow();
    const currentFiles = files.map(file => file.id === activeFileId ? { ...file, code: localCodeRef.current } : file);
    const single = currentFiles.length === 1;
    const blob = new Blob([single ? currentFiles[0].code : JSON.stringify({ format: "nexboard-code-workspace", version: 1, files: currentFiles }, null, 2)], { type: single ? "text/plain" : "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = single ? currentFiles[0].name : `${(title || "project").replace(/[^a-z0-9_-]+/gi, "-")}.nexboard-code.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const handleDrag = useCallback((e) => {
    const interactiveControl = e.target.closest?.("button, input, textarea, select, a, [contenteditable='true'], [data-code-interactive]");
    if (interactiveControl) {
      // Keep toolbar/editor pointer events inside the code workspace. Allowing
      // them to reach the canvas drag handler can cancel clicks on Preview,
      // import, download, AI review, and file tabs.
      e.stopPropagation();
      return;
    }
    if (locked) return;
    e.stopPropagation(); e.preventDefault(); onSelect(); onDragStart?.();
    let lx = e.clientX, ly = e.clientY, cx = object.x, cy = object.y;
    const mv = e2 => { cx += (e2.clientX - lx) / zoom; cy += (e2.clientY - ly) / zoom; lx = e2.clientX; ly = e2.clientY; onUpdate({ x: cx, y: cy }); };
    const up = () => { onDragEnd?.(); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }, [locked, zoom, object.x, object.y, onUpdate, onSelect, onDragStart, onDragEnd]);



  const handleKeyDown = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.target;
      const start = ta.selectionStart, end = ta.selectionEnd;
      const newCode = localCode.slice(0, start) + "  " + localCode.slice(end);
      setLocalCode(newCode);
      localCodeRef.current = newCode;
      clearTimeout(flushTimer.current);
      flushTimer.current = setTimeout(() => onUpdate({ code: newCode }), 150);
      setTimeout(() => { ta.selectionStart = ta.selectionEnd = start + 2; }, 0);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const ta = e.target;
      const start = ta.selectionStart;
      const lineStart = localCode.lastIndexOf("\n", start - 1) + 1;
      const currentLine = localCode.slice(lineStart, start);
      const baseIndent = getIndent(currentLine);
      const extra = autoIndent(language, currentLine) ? "  " : "";
      const insert = "\n" + baseIndent + extra;
      const newCode = localCode.slice(0, start) + insert + localCode.slice(ta.selectionEnd);
      setLocalCode(newCode);
      localCodeRef.current = newCode;
      clearTimeout(flushTimer.current);
      flushTimer.current = setTimeout(() => onUpdate({ code: newCode }), 150);
      setTimeout(() => { ta.selectionStart = ta.selectionEnd = start + insert.length; }, 0);
    }
  };

  const runCode = async () => {
    flushNow();

    // HTML / CSS / JS / TS → live preview window (handles console.log too)
    if (PREVIEW_LANGS.includes(language)) {
      setHtmlPreview({ code: localCodeRef.current, language, files: files.map(file => file.id === activeFileId ? { ...file, code: localCodeRef.current } : file), packages });
      return;
    }

    // Compiled native languages remain fully editable/importable/exportable,
    // but are not executed inside the browser security boundary.
    setRunning(true); setShowOutput(true); setOutput(null); setRunError(null); setAiResult(null);
    setRunError(`${language} projects can be edited, imported, exported, and reviewed here. Safe in-browser execution currently supports HTML, CSS, JavaScript, TypeScript, React, Python, SQL, Markdown, and JSON.`);
    setRunning(false);
  };

  const askAI = async () => {
    flushNow();
    setAiLoading(true); setShowOutput(true); setOutput(null); setRunError(null);
    try {
      const res = await base44.integrations.Core.InvokeLLM({
        prompt: `You are a senior ${language} developer. Analyze this code, explain what it does, identify any bugs or improvements, and suggest optimizations. Be concise but thorough.\n\n\`\`\`${language}\n${localCodeRef.current.slice(0, 2000)}\n\`\`\``
      });
      setAiResult(typeof res === "string" ? res : JSON.stringify(res));
    } catch (error) {
      setAiResult(`Valentara couldn't review this file: ${error?.message || "Please try again."}`);
    }
    setAiLoading(false);
  };

  const copy = () => { navigator.clipboard.writeText(localCode); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  const lines = localCode.split("\n");
  const outputH = showOutput ? Math.min(Math.max(80, h * 0.38), 180) : 0;
  const editorH = h - 64 - outputH;

  return (
    <div data-canvas-obj="true"
      style={{
        position: "absolute", left: object.x, top: object.y, width: w, height: h,
        outline: selected ? "2px solid #7c3aed" : hovered ? "1.5px solid #a78bfa" : "none",
        outlineOffset: 2, borderRadius: 12,
        boxShadow: selected ? "0 0 0 4px #7c3aed18, 0 12px 40px rgba(0,0,0,0.25)" : "0 4px 24px rgba(0,0,0,0.18)",
        background: "#0f172a", overflow: "hidden", zIndex: selected ? 10 : 2, display: "flex", flexDirection: "column",
      }}
      onClick={e => { e.stopPropagation(); onSelect(); }}
      onPointerDown={handleDrag}
    >
      {/* ── Header ── */}
      <div className="flex items-center gap-2 px-3 flex-shrink-0"
        style={{ height: 36, background: "#1e293b", borderBottom: "1px solid #334155", cursor: locked ? "default" : "grab" }}>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <div className="w-3 h-3 rounded-full bg-red-500/80 hover:bg-red-500 cursor-pointer" onClick={e => { e.stopPropagation(); onDelete(); }} />
          <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
          <div className="w-3 h-3 rounded-full bg-green-500/80 hover:bg-green-500 cursor-pointer" onClick={e => { e.stopPropagation(); setExpanded(x => !x); }} />
        </div>
        <input value={title} onChange={onTitleChange} onBlur={flushTitle}
          onMouseDown={e => e.stopPropagation()}
          className="flex-1 text-xs font-semibold text-slate-300 outline-none bg-transparent min-w-0 text-center" />
        <div className="flex items-center gap-1 flex-shrink-0" onMouseDown={e => e.stopPropagation()}>
          <select value={language} onChange={e => {
            const nextLanguage = e.target.value;
            const nextFiles = files.map(file => file.id === activeFileId ? { ...file, language: nextLanguage } : file);
            setFiles(nextFiles);
            onUpdate({ language: nextLanguage, files: nextFiles });
          }}
            className="text-[10px] bg-slate-700 text-slate-300 outline-none border border-slate-600 rounded-md px-1.5 py-0.5 cursor-pointer">
            {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
          <button onClick={e => { e.stopPropagation(); copy(); }} className="p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
            {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
          </button>
          <button onClick={e => { e.stopPropagation(); importRef.current?.click(); }} title="Import source files" className="p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
            <Upload className="w-3 h-3" />
          </button>
          <button onClick={e => { e.stopPropagation(); downloadProject(); }} title="Download project" className="p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
            <Download className="w-3 h-3" />
          </button>
          <button onClick={e => { e.stopPropagation(); setShowWorkspaceTools(true); }} title="Packages and terminal" className="p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
            <PackageOpen className="w-3 h-3" />
          </button>
          <input ref={importRef} type="file" multiple className="hidden" onChange={importFiles} />
          <button onClick={e => { e.stopPropagation(); askAI(); }} disabled={aiLoading}
            className="p-1.5 rounded-md hover:bg-purple-900/50 text-purple-400 hover:text-purple-300 transition-colors disabled:opacity-40">
            <Sparkles className="w-3 h-3" />
          </button>
          <button onClick={e => { e.stopPropagation(); runCode(); }} disabled={running}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-white text-[10px] font-bold transition-colors disabled:opacity-40 ${PREVIEW_LANGS.includes(language) ? "bg-blue-600/80 hover:bg-blue-600" : "bg-green-600/80 hover:bg-green-600"}`}>
            {PREVIEW_LANGS.includes(language) ? <Globe className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
            {PREVIEW_LANGS.includes(language) ? "Preview" : "Run"}
          </button>
        </div>
      </div>

      {/* Multi-file workspace */}
      <div className="h-7 flex items-center overflow-x-auto bg-slate-900 border-b border-slate-700/70 flex-shrink-0" onPointerDown={e => e.stopPropagation()}>
        {files.map(file => (
          <button key={file.id} onClick={() => switchFile(file.id)} className={`group h-full flex items-center gap-1.5 px-2.5 text-[10px] border-r border-slate-700/60 whitespace-nowrap ${file.id === activeFileId ? "bg-slate-800 text-slate-100 border-t-2 border-t-violet-400" : "text-slate-500 hover:text-slate-300 hover:bg-slate-800/60"}`}>
            <FileCode2 className="w-3 h-3" /> {file.name}
            {files.length > 1 && <X onClick={event => { event.stopPropagation(); removeFile(file.id); }} className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 hover:text-red-400" />}
          </button>
        ))}
        <button onClick={addFile} title="New file" className="h-full px-2 text-slate-500 hover:text-white hover:bg-slate-800"><Plus className="w-3 h-3" /></button>
      </div>

      {/* ── Editor ── */}
      <div className="relative flex flex-1 overflow-hidden" style={{ height: editorH, minHeight: 80 }}>
        <div className="flex-shrink-0 text-right select-none pt-3 pb-2 bg-slate-900/50 border-r border-slate-700/50"
          style={{ minWidth: lines.length >= 100 ? 40 : 32, paddingRight: 8, paddingLeft: 8 }}>
          {lines.map((_, i) => (
            <div key={i} className="text-slate-600 font-mono leading-6" style={{ fontSize: 10 }}>{i + 1}</div>
          ))}
        </div>
        <div className="relative flex-1 overflow-auto">
          <pre className="absolute inset-0 pt-3 pb-2 pl-3 pr-3 font-mono overflow-hidden pointer-events-none"
            style={{ fontSize: 12, lineHeight: "24px", tabSize: 2, whiteSpace: "pre", color: TOKEN_COLORS.default }}>
            {lines.map((line, i) => (
              <div key={i} style={{ whiteSpace: "pre", minHeight: 24 }}>
                {tokenizeLine(line, language).map((tok, j) => (
                  <span key={j} style={{ color: TOKEN_COLORS[tok.type] || TOKEN_COLORS.default }}>{tok.text}</span>
                ))}
              </div>
            ))}
          </pre>
          <textarea
            ref={textareaRef}
            value={localCode}
            onChange={handleCodeChange}
            onKeyDown={handleKeyDown}
            onBlur={flushNow}
            onMouseDown={e => e.stopPropagation()}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            className="absolute inset-0 w-full h-full resize-none outline-none caret-white"
            style={{
              fontSize: 12, lineHeight: "24px", fontFamily: "monospace",
              padding: "12px 12px 8px 12px",
              background: "transparent", color: "transparent", caretColor: "#e2e8f0",
              tabSize: 2, whiteSpace: "pre", overflowWrap: "normal", overflow: "auto",
            }}
          />
        </div>
      </div>

      {/* ── Output ── */}
      {showOutput && (
        <div className="flex-shrink-0 border-t border-slate-700 flex flex-col" style={{ height: outputH }}>
          <div className="flex items-center justify-between px-3 py-1 bg-slate-800 border-b border-slate-700">
            <div className="flex items-center gap-2">
              <Terminal className="w-3 h-3 text-slate-400" />
              <span className="text-[10px] text-slate-400 font-semibold">
                {aiLoading ? "AI analyzing..." : aiResult ? "AI Analysis" : running ? "Running..." : "Output"}
              </span>
            </div>
            <button onClick={() => { setShowOutput(false); setOutput(null); setRunError(null); setAiResult(null); }}
              className="text-slate-500 hover:text-slate-300"><X className="w-3 h-3" /></button>
          </div>
          <div className="flex-1 overflow-auto p-3">
            {running || aiLoading ? (
              <div className="flex items-center gap-2 text-slate-400">
                <div className="flex gap-1">{[0,80,160].map(d => <div key={d} className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />)}</div>
                <span className="text-[10px]">{aiLoading ? "Analyzing..." : "Executing..."}</span>
              </div>
            ) : runError ? (
              <pre className="text-red-400 text-[10px] font-mono whitespace-pre-wrap leading-relaxed">{runError}</pre>
            ) : aiResult ? (
              <p className="text-slate-300 text-[10px] leading-relaxed whitespace-pre-wrap">{aiResult}</p>
            ) : (
              <pre className="text-green-400 text-[10px] font-mono whitespace-pre-wrap leading-relaxed">{output || "(no output)"}</pre>
            )}
          </div>
        </div>
      )}

      {htmlPreview !== null && createPortal(
        <HtmlPreviewModal code={htmlPreview.code} language={htmlPreview.language} files={htmlPreview.files} packages={htmlPreview.packages} onPin={() => {
          window.dispatchEvent(new CustomEvent("nexboard-pin-code-preview", { detail: { title: `${title || "Code"} preview`, code: htmlPreview.code, language: htmlPreview.language, files: htmlPreview.files, packages: htmlPreview.packages } }));
          setHtmlPreview(null);
        }} onClose={() => setHtmlPreview(null)} />,
        document.body
      )}
      {showWorkspaceTools && <CodeWorkspaceTools packages={packages} onChange={(next) => { setPackages(next); onUpdate({ packages: next }); }} onClose={() => setShowWorkspaceTools(false)} />}
    </div>
  );
}
