import React from "react";
import { X, Keyboard, GraduationCap, Moon, Sun, Palette } from "lucide-react";
import { resetTutorial } from "./CanvasTutorial";
import { useTheme } from "@/lib/ThemeContext";

function Toggle({ value, onChange }) {
  return (
    <button onClick={(e) => { e.stopPropagation(); onChange(!value); }}
      className={`w-10 h-6 rounded-full transition-all duration-200 flex-shrink-0 ${value ? "bg-purple-500" : "bg-gray-200"}`}
      style={{ padding: "2px" }}>
      <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${value ? "translate-x-4" : "translate-x-0"}`} />
    </button>
  );
}

function SettingRow({ label, desc, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-700">{label}</p>
        {desc && <p className="text-xs text-gray-400 mt-0.5">{desc}</p>}
      </div>
      <Toggle value={value} onChange={onChange} />
    </div>
  );
}

export default function SettingsPanel({ settings, onChange, onClose, onShowShortcuts, onRestartTutorial, onOpenBranding }) {
  const set = (key, val) => onChange({ ...settings, [key]: val });
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="absolute right-4 top-full mt-2 bg-white dark:bg-[hsl(var(--app-surface))] rounded-2xl border border-gray-200 dark:border-[hsl(var(--app-border))] shadow-2xl w-72 z-50 overflow-hidden"
      style={{ animation: "popIn 0.18s cubic-bezier(0.34,1.56,0.64,1)" }}>
      <style>{`@keyframes popIn { from { opacity:0; transform:scale(0.92) translateY(-8px) } to { opacity:1; transform:scale(1) translateY(0) } }`}</style>

      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-800">Canvas Settings</h3>
        <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition-colors"><X className="w-3.5 h-3.5" /></button>
      </div>

      <div className="p-4 space-y-4">
        {/* Appearance / Dark mode */}
        <div>
          <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 block">Appearance</label>
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-amber-100 text-amber-600"}`}>
                {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <div className="text-left min-w-0">
                <p className="text-xs font-semibold text-gray-700">{isDark ? "Dark Mode" : "Light Mode"}</p>
                <p className="text-[11px] text-gray-400">Switch workspace theme</p>
              </div>
            </div>
            <Toggle value={isDark} onChange={toggleTheme} />
          </button>
        </div>

        {/* Background */}
        <div>
          <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 block">Background</label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "dots",  label: "Dot Grid",   preview: { backgroundImage: "radial-gradient(circle, #cbd5e1 1.2px, transparent 1px)", backgroundSize: "12px 12px", background: "white" } },
              { id: "grid",  label: "Square Grid", preview: { backgroundImage: "linear-gradient(#e2e8f0 1px, transparent 1px), linear-gradient(90deg, #e2e8f0 1px, transparent 1px)", backgroundSize: "12px 12px", background: "white" } },
              { id: "lines", label: "Lines",       preview: { backgroundImage: "linear-gradient(#e2e8f0 1px, transparent 1px)", backgroundSize: "12px 12px", background: "white" } },
              { id: "plain", label: "Plain White", preview: { background: "white" } },
            ].map(opt => (
              <button key={opt.id} onClick={() => set("bgStyle", opt.id)}
                className={`p-2.5 rounded-xl border-2 transition-all ${settings.bgStyle === opt.id || (opt.id === "dots" && !settings.bgStyle) ? "border-purple-400 bg-purple-50" : "border-gray-200 hover:border-gray-300"}`}>
                <div className="w-full h-10 rounded-lg mb-1.5 border border-gray-100" style={opt.preview} />
                <p className="text-xs font-medium text-gray-700 text-center">{opt.label}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <SettingRow label="Snap to Grid" desc="Snap objects to nearest 24px grid point" value={!!settings.snapToGrid} onChange={v => set("snapToGrid", v)} />
          <SettingRow label="Collaborator Cursors" desc="Show real-time cursors" value={settings.showCursors !== false} onChange={v => set("showCursors", v)} />
          <SettingRow label="Auto-Save" desc="Save changes automatically" value={settings.autoSave !== false} onChange={v => set("autoSave", v)} />
          <SettingRow label="Smooth Animations" desc="Transitions and effects" value={settings.animations !== false} onChange={v => set("animations", v)} />
        </div>

        <div>
          <label htmlFor="canvas-performance-mode" className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-500">Performance</label>
          <select id="canvas-performance-mode" value={settings.performanceMode || "auto"} onChange={(event) => set("performanceMode", event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs font-semibold text-gray-700 outline-none focus:border-purple-300 focus:ring-2 focus:ring-purple-100">
            <option value="auto">Automatic</option>
            <option value="full">Full visual quality</option>
            <option value="reduced">Reduced effects</option>
          </select>
          <p className="mt-1.5 text-[11px] leading-4 text-gray-400">Automatic responds to board size, device capability, battery, frame rate and reduced-motion settings.</p>
        </div>

        <div className="pt-2 border-t border-gray-100 space-y-2">
          {onOpenBranding && (
            <button onClick={onOpenBranding} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 hover:bg-purple-50 text-sm text-gray-700 hover:text-purple-700 transition-colors">
              <Palette className="w-3.5 h-3.5" />
              Appearance &amp; branding
            </button>
          )}
          {onShowShortcuts && (
            <button onClick={onShowShortcuts} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 hover:bg-purple-50 text-sm text-gray-700 hover:text-purple-700 transition-colors">
              <Keyboard className="w-3.5 h-3.5" />
              View & customize shortcuts
            </button>
          )}
          {onRestartTutorial && (
            <button onClick={() => { resetTutorial(); onRestartTutorial(); onClose(); }} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 hover:bg-purple-50 text-sm text-gray-700 hover:text-purple-700 transition-colors">
              <GraduationCap className="w-3.5 h-3.5" />
              Replay tutorial
            </button>
          )}
          <p className="text-xs text-gray-400 text-center">Settings are saved to this workspace</p>
        </div>
      </div>
    </div>
  );
}
