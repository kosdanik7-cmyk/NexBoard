import React, { useState } from "react";
import { X, Layout, Brain, Map, Calendar, FileText, Zap, Sparkles, Rocket, GraduationCap, Briefcase, PartyPopper, Users2, CalendarDays } from "lucide-react";
import { TEMPLATE_META } from "@/components/canvas/templateData";

const ICONS = {
  blank: Layout, brainstorm: Brain, roadmap: Map, meeting: Calendar, docs: FileText, retro: Zap,
  product_launch: Rocket, school_research: GraduationCap, business_strategy: Briefcase,
  content_calendar: CalendarDays, event_planning: PartyPopper, user_research: Users2,
};

export default function CreateProjectModal({ onClose, onCreate, onOpenAIMaker, initialName = "", initialTemplate = "blank" }) {
  const [name, setName] = useState(initialName);
  const [selectedTemplate, setSelectedTemplate] = useState(TEMPLATE_META.some(({ id }) => id === initialTemplate) ? initialTemplate : "blank");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setLoading(true);
    await onCreate(name.trim(), selectedTemplate);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-900">Create New Workspace</h2>
          <button onClick={onClose} aria-label="Close create workspace dialog" className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div>
            <label htmlFor="workspace-name" className="text-sm font-semibold text-gray-700 mb-2 block">Workspace name</label>
            <input
              id="workspace-name"
              autoFocus
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleCreate()}
              placeholder="e.g. Q4 Product Planning"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-300 bg-gray-50"
            />
          </div>

          {/* AI Template Maker */}
          {onOpenAIMaker && (
            <button onClick={onOpenAIMaker}
              className="w-full flex items-center gap-3 p-3.5 rounded-xl border-2 border-purple-200 bg-gradient-to-r from-purple-50 to-blue-50 hover:border-purple-300 transition-all text-left">
              <span className="w-9 h-9 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                <Sparkles className="w-4 h-4" />
              </span>
              <span>
                <span className="block text-sm font-bold text-purple-800">AI Template Maker</span>
                <span className="block text-xs text-gray-500">Answer a few questions — get a personalised workspace built for you</span>
              </span>
            </button>
          )}

          <div>
            <label className="text-sm font-semibold text-gray-700 mb-3 block">Or choose a template</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TEMPLATE_META.map(({ id, label, desc }) => {
                const Icon = ICONS[id] || Layout;
                return (
                  <button
                    key={id}
                    onClick={() => setSelectedTemplate(id)}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all ${
                      selectedTemplate === id
                        ? "border-purple-300 bg-purple-50"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${selectedTemplate === id ? "bg-purple-100" : "bg-gray-100"}`}>
                      <Icon className={`w-3.5 h-3.5 ${selectedTemplate === id ? "text-purple-600" : "text-gray-500"}`} />
                    </div>
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold ${selectedTemplate === id ? "text-purple-700" : "text-gray-700"}`}>{label}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">{desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!name.trim() || loading}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            style={{background: "linear-gradient(135deg, #1e3a5f, #7c3aed)"}}
          >
            {loading ? "Creating..." : "Create Workspace"}
          </button>
        </div>
      </div>
    </div>
  );
}
