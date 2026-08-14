import React, { useMemo, useState } from "react";
import { Box, Check, Terminal, Trash2, X } from "lucide-react";

function parsePackage(spec) {
  const value = spec.trim().replace(/^npm\s+(?:i|install)\s+/, "");
  if (!value) return null;
  if (value.startsWith("@")) {
    const marker = value.indexOf("@", 1);
    return { name: marker > 0 ? value.slice(0, marker) : value, version: marker > 0 ? value.slice(marker + 1) : "latest" };
  }
  const [name, version = "latest"] = value.split("@");
  return { name, version };
}

export default function CodeWorkspaceTools({ packages, onChange, onClose }) {
  const [command, setCommand] = useState("");
  const [lines, setLines] = useState(["NexBoard browser workspace", "Type help for supported commands."]);
  const names = useMemo(() => new Set(packages.map((item) => item.name)), [packages]);
  const run = () => {
    const value = command.trim();
    setCommand("");
    if (!value) return;
    if (value === "clear") return setLines([]);
    if (value === "help") return setLines((current) => [...current, `$ ${value}`, "npm install <package>@<version> · npm uninstall <package> · npm list · clear"]);
    if (value === "npm list" || value === "npm ls") return setLines((current) => [...current, `$ ${value}`, ...(packages.length ? packages.map((item) => `${item.name}@${item.version || "latest"}`) : ["(no packages installed)"])]);
    if (/^npm\s+(?:uninstall|remove|rm)\s+/.test(value)) {
      const name = value.replace(/^npm\s+(?:uninstall|remove|rm)\s+/, "").trim();
      onChange(packages.filter((item) => item.name !== name));
      return setLines((current) => [...current, `$ ${value}`, names.has(name) ? `removed ${name}` : `${name} was not installed`]);
    }
    if (/^npm\s+(?:i|install)\s+/.test(value)) {
      const parsed = parsePackage(value);
      if (!parsed?.name || !/^(?:@?[a-z0-9._-]+\/?)+$/i.test(parsed.name)) return setLines((current) => [...current, `$ ${value}`, "Invalid package name."]);
      onChange([...packages.filter((item) => item.name !== parsed.name), { ...parsed, url: `https://esm.sh/${parsed.name}${parsed.version && parsed.version !== "latest" ? `@${parsed.version}` : ""}` }]);
      return setLines((current) => [...current, `$ ${value}`, `installed ${parsed.name}@${parsed.version}`]);
    }
    setLines((current) => [...current, `$ ${value}`, "Command not available in the secure browser workspace. Type help."]);
  };
  return <div data-code-interactive="true" className="absolute inset-3 z-50 flex flex-col overflow-hidden rounded-xl border border-slate-600 bg-slate-950 shadow-2xl"><header className="flex items-center gap-2 border-b border-slate-700 bg-slate-900 px-3 py-2"><Box className="h-3.5 w-3.5 text-violet-400" /><b className="flex-1 text-[11px] text-slate-200">Packages & terminal</b><button type="button" onClick={onClose} className="text-slate-400 hover:text-white"><X className="h-4 w-4" /></button></header><div className="grid min-h-0 flex-1 grid-cols-[150px_1fr]"><aside className="overflow-y-auto border-r border-slate-800 p-2"><p className="mb-2 text-[9px] font-bold uppercase tracking-wider text-slate-500">Import map</p>{packages.length ? packages.map((item) => <div key={item.name} className="mb-1 flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[9px] text-slate-300"><Check className="h-2.5 w-2.5 text-emerald-400" /><span className="min-w-0 flex-1 truncate">{item.name}</span><button type="button" onClick={() => onChange(packages.filter((value) => value.name !== item.name))} className="text-slate-500 hover:text-red-400"><Trash2 className="h-2.5 w-2.5" /></button></div>) : <p className="text-[9px] leading-4 text-slate-600">Install packages from the terminal. Imports resolve through esm.sh.</p>}</aside><section className="flex min-w-0 flex-col"><div className="flex-1 overflow-y-auto whitespace-pre-wrap p-3 font-mono text-[10px] leading-5 text-emerald-300">{lines.join("\n")}</div><div className="flex items-center border-t border-slate-800 px-3"><Terminal className="h-3 w-3 text-violet-400" /><span className="ml-2 font-mono text-[10px] text-slate-500">$</span><input autoFocus value={command} onChange={(event) => setCommand(event.target.value)} onKeyDown={(event) => event.key === "Enter" && run()} placeholder="npm install lodash@latest" className="min-w-0 flex-1 bg-transparent px-2 py-2 font-mono text-[10px] text-white outline-none" /></div></section></div></div>;
}
