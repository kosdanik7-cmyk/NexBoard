import React from "react";
import PageShell from "@/components/home/PageShell";
import { Sparkles, Wrench, Zap } from "lucide-react";

const entries = [
  {
    version: "2.2",
    date: "June 2026",
    label: "Latest",
    labelColor: "bg-purple-100 text-purple-700",
    changes: [
      { type: "new", text: "ClickUp integration — sync canvas milestones with ClickUp tasks, two-way, in real time" },
      { type: "new", text: "Google Drive — import files onto the canvas and save exports straight to your Drive" },
      { type: "new", text: "Voice notes — record audio directly on the canvas, with AI transcription and summaries" },
      { type: "new", text: "AI canvas control — Valentara AI can now generate, arrange, and reorganize objects for you" },
      { type: "new", text: "AI Code tool — write and run code snippets on the canvas with live output" },
      { type: "improved", text: "Collaborator avatars now show live active/idle status with click-to-snap navigation" },
      { type: "improved", text: "Copy-paste now places objects at your current viewport instead of the canvas origin" },
      { type: "fixed", text: "Presence cursors now consistently display collaborator names" },
    ],
  },
  {
    version: "2.1",
    date: "March 2026",
    label: "Feature Release",
    labelColor: "bg-blue-100 text-blue-700",
    changes: [
      { type: "new", text: "Valentara AI 2.1 — context-aware side panel with memory across sessions" },
      { type: "new", text: "Presenter Mode — bookmark canvas frames and cycle through them during meetings" },
      { type: "new", text: "Shortcuts Manager — view and customize every keyboard shortcut in NexBoard" },
      { type: "new", text: "Video objects — embed and play videos directly on the canvas" },
      { type: "improved", text: "Real-time sync speed improved by ~60% with new debounce architecture" },
      { type: "improved", text: "Canvas header redesigned with gradient AI button and new action icons" },
      { type: "fixed", text: "Ghost cursors no longer persist after collaborators disconnect" },
      { type: "fixed", text: "Dragging objects no longer triggers unwanted sync saves mid-drag" },
    ],
  },
  {
    version: "2.0",
    date: "February 2026",
    label: "Major Release",
    labelColor: "bg-blue-100 text-blue-700",
    changes: [
      { type: "new", text: "Valentara AI — write, summarize, brainstorm, and generate content on any canvas" },
      { type: "new", text: "AI Context Toolbar — select any object to get contextual AI actions instantly" },
      { type: "new", text: "Checklist objects — interactive task lists that live anywhere on the canvas" },
      { type: "new", text: "Smart alignment guides — snap-to guides while dragging for pixel-perfect layouts" },
      { type: "new", text: "Asset library — save and reuse uploaded images across projects" },
      { type: "improved", text: "Completely redesigned canvas toolbar with grouped shape tools" },
      { type: "improved", text: "Floating documents now support full rich text formatting" },
      { type: "fixed", text: "Undo/redo stack no longer clears when switching tools" },
    ],
  },
  {
    version: "1.5",
    date: "January 2026",
    changes: [
      { type: "new", text: "Version history — browse and restore any previous canvas snapshot" },
      { type: "new", text: "Tags — label and filter objects on your canvas" },
      { type: "new", text: "MiniMap — bird's-eye navigation thumbnail for large canvases" },
      { type: "new", text: "Context menu — right-click any object for quick actions" },
      { type: "improved", text: "Faster canvas load times for projects with 200+ objects" },
      { type: "fixed", text: "Eraser tool now works correctly at all zoom levels" },
    ],
  },
  {
    version: "1.0",
    date: "December 2025",
    label: "Launch",
    labelColor: "bg-green-100 text-green-700",
    changes: [
      { type: "new", text: "NexBoard publicly launches on Product Hunt — #1 Product of the Day" },
      { type: "new", text: "Sticky notes, text boxes, shapes, and freehand drawing tools" },
      { type: "new", text: "Real-time collaboration with live cursors and presence indicators" },
      { type: "new", text: "Floating documents and spreadsheets embedded on the canvas" },
      { type: "new", text: "Export to PNG, JPEG, and PDF" },
      { type: "new", text: "Template library with 8 starter templates" },
    ],
  },
];

const typeConfig = {
  new: { icon: Sparkles, color: "text-purple-600", bg: "bg-purple-50", label: "New" },
  improved: { icon: Zap, color: "text-blue-600", bg: "bg-blue-50", label: "Improved" },
  fixed: { icon: Wrench, color: "text-green-600", bg: "bg-green-50", label: "Fixed" },
};

export default function Changelog() {
  return (
    <PageShell>
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-5xl font-extrabold text-gray-900 mb-4">Changelog</h1>
          <p className="text-xl text-gray-600">Every update, feature, fix, and improvement — all in one place.</p>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-2xl mx-auto space-y-8">
          {entries.map(entry => (
            <div key={entry.version} className="bg-white border border-gray-100 rounded-3xl shadow-sm overflow-hidden">
              <div className="px-7 py-5 border-b border-gray-50 flex items-center gap-3">
                <span className="text-xl font-extrabold text-gray-900">v{entry.version}</span>
                {entry.label && (
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${entry.labelColor}`}>{entry.label}</span>
                )}
                <span className="text-sm text-gray-400 ml-auto">{entry.date}</span>
              </div>
              <div className="px-7 py-5 space-y-3">
                {entry.changes.map((change, i) => {
                  const cfg = typeConfig[change.type];
                  const Icon = cfg.icon;
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${cfg.bg}`}>
                        <Icon className={`w-3.5 h-3.5 ${cfg.color}`} />
                      </div>
                      <div>
                        <span className={`text-xs font-bold mr-2 ${cfg.color}`}>{cfg.label}</span>
                        <span className="text-sm text-gray-700">{change.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          <p className="text-center text-xs text-gray-400 pt-4">
            Want to suggest a feature?{" "}
            <a href="mailto:nexboard@valentara.ca" className="text-purple-500 hover:underline">nexboard@valentara.ca</a>
          </p>
        </div>
      </section>
    </PageShell>
  );
}