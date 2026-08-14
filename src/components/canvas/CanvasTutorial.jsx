import React, { useState, useEffect, useRef } from "react";
import { X, ArrowRight, CheckCircle2, Lightbulb } from "lucide-react";

const TUTORIAL_KEY = "nexboard_tutorial_done";

const STEPS = [
  {
    toolIndex: 0, // Select
    title: "Select Tool",
    tip: "Use this to click, move, resize, and interact with any object on the canvas.",
    quickTip: "Press V to activate anytime.",
  },
  {
    toolIndex: 1, // Pan
    title: "Pan Tool",
    tip: "Click and drag to move around the infinite canvas without selecting anything.",
    quickTip: "Press H or hold Space to pan quickly.",
  },
  {
    toolIndex: 2, // Pencil
    title: "Pencil",
    tip: "Draw freehand strokes — great for quick sketches and annotations.",
    quickTip: "Press P to activate.",
  },
  {
    toolIndex: 3, // Pen
    title: "Pen",
    tip: "A smoother, pressure-sensitive pen for clean freehand lines.",
    quickTip: "Press B to activate.",
  },
  {
    toolIndex: 4, // Marker
    title: "Marker",
    tip: "Bold, opaque strokes — perfect for writing or emphasis.",
    quickTip: "Press M to activate.",
  },
  {
    toolIndex: 5, // Highlighter
    title: "Highlighter",
    tip: "Semi-transparent strokes to highlight existing content on the board.",
    quickTip: "Press I to activate.",
  },
  {
    toolIndex: 6, // Eraser
    title: "Eraser",
    tip: "Remove drawings — choose immediate (click to delete whole stroke) or brush mode.",
    quickTip: "Press E to activate.",
  },
  {
    toolIndex: 7, // Shapes
    title: "Shapes",
    tip: "Draw rectangles, ellipses, arrows, lines, and 20+ other shapes.",
    quickTip: "Press R for rect, O for ellipse, A for arrow.",
  },
  {
    toolIndex: 8, // Sticky
    title: "Sticky Note",
    tip: "Drop a colorful sticky note anywhere — great for brainstorming and capturing ideas.",
    quickTip: "Double-click anywhere on the canvas to add one instantly.",
  },
  {
    toolIndex: 9, // Text
    title: "Text Box",
    tip: "Add styled text labels, headings, or notes directly on the canvas.",
    quickTip: null,
  },
  {
    toolIndex: 10, // Document
    title: "Document",
    tip: "A rich-text document embedded right on the canvas — write meeting notes, specs, and more.",
    quickTip: null,
  },
  {
    toolIndex: 11, // Sheet
    title: "Spreadsheet",
    tip: "Add a lightweight spreadsheet to track data, tasks, or attendees inline.",
    quickTip: null,
  },
  {
    toolIndex: 12, // Checklist
    title: "Checklist",
    tip: "Create interactive checklists and action item lists that your whole team can check off.",
    quickTip: null,
  },
  {
    toolIndex: 13, // Timeline
    title: "Project Plan",
    tip: "Visualize phases, owners, dependencies, milestones, and deadlines on one time axis.",
    quickTip: null,
  },
  {
    toolIndex: 14, // Graph
    title: "Chart / Graph",
    tip: "Insert bar charts, line graphs, and pie charts to visualize data directly on the board.",
    quickTip: null,
  },
  {
    toolIndex: 15, // Code
    title: "Code Block",
    tip: "Add a runnable code snippet with syntax highlighting for multiple languages.",
    quickTip: null,
  },
  {
    toolIndex: 16, // Timer widget
    title: "Timer Widget",
    tip: "A live countdown or stopwatch widget — perfect for keeping meetings on track.",
    quickTip: null,
  },
  {
    toolIndex: 17, // Poll widget
    title: "Poll Widget",
    tip: "Create live polls your collaborators can vote on in real time.",
    quickTip: null,
  },
  {
    toolIndex: 18, // Upload
    title: "Upload Media",
    tip: "Drag and drop or upload images and videos directly onto the canvas.",
    quickTip: "You can also paste images with Ctrl+V.",
  },
];

export function isTutorialDone() {
  return localStorage.getItem(TUTORIAL_KEY) === "true";
}

export function markTutorialDone() {
  localStorage.setItem(TUTORIAL_KEY, "true");
}

export function resetTutorial() {
  localStorage.removeItem(TUTORIAL_KEY);
}

export default function CanvasTutorial({ onFinish }) {
  const [step, setStep] = useState(0);
  const [toolButtonRects, setToolButtonRects] = useState([]);
  const [visible, setVisible] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const rafRef = useRef(null);

  // Measure all toolbar buttons
  const measureButtons = () => {
    const toolbar = document.querySelector("[data-tutorial-toolbar]");
    if (!toolbar) return;
    const buttons = toolbar.querySelectorAll("[data-tutorial-btn]");
    const rects = Array.from(buttons).map(btn => btn.getBoundingClientRect());
    setToolButtonRects(rects);
  };

  useEffect(() => {
    // Small delay so toolbar renders first
    const t = setTimeout(() => {
      measureButtons();
      setVisible(true);
    }, 400);
    return () => clearTimeout(t);
  }, []);

  // Re-measure on resize
  useEffect(() => {
    window.addEventListener("resize", measureButtons);
    return () => window.removeEventListener("resize", measureButtons);
  }, []);

  const currentRect = toolButtonRects[STEPS[step]?.toolIndex];
  const isLast = step === STEPS.length - 1;

  const handleNext = () => {
    if (transitioning) return;
    if (isLast) {
      handleFinish();
      return;
    }
    setTransitioning(true);
    setTimeout(() => {
      setStep(s => s + 1);
      setTransitioning(false);
    }, 220);
  };

  const handleFinish = () => {
    markTutorialDone();
    setVisible(false);
    setTimeout(onFinish, 300);
  };

  const handleSkip = () => {
    markTutorialDone();
    setVisible(false);
    setTimeout(onFinish, 300);
  };

  if (!visible && toolButtonRects.length === 0) return null;

  // Tooltip positioning: always to the right of the toolbar button
  const tooltipLeft = currentRect ? currentRect.right + 16 : 80;
  // Center the tooltip vertically on the button, arrow sits at 28px from top of tooltip
  const tooltipTop = currentRect ? Math.max(12, currentRect.top + currentRect.height / 2 - 28) : 200;

  // Highlight ring position
  const hlPad = 5;
  const hlStyle = currentRect ? {
    left: currentRect.left - hlPad,
    top: currentRect.top - hlPad,
    width: currentRect.width + hlPad * 2,
    height: currentRect.height + hlPad * 2,
  } : null;

  return (
    <div
      className="fixed inset-0 z-[9900] pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: "opacity 0.3s ease" }}
    >
      {/* Dim overlay */}
      <div
        className="absolute inset-0 pointer-events-auto"
        style={{ background: "rgba(15,23,42,0.45)" }}
        onClick={handleSkip}
      />

      {/* Cut-out highlight ring around current tool button */}
      {hlStyle && (
        <div
          className="absolute rounded-xl pointer-events-none"
          style={{
            ...hlStyle,
            boxShadow: "0 0 0 3px #7c3aed, 0 0 0 6px rgba(124,58,237,0.3), 0 0 24px 8px rgba(124,58,237,0.25)",
            background: "rgba(255,255,255,0.08)",
            transition: "all 0.3s cubic-bezier(0.4,0,0.2,1)",
            zIndex: 9910,
          }}
        />
      )}

      {/* Tooltip bubble */}
      {currentRect && (
        <div
          className="absolute pointer-events-auto"
          style={{
            left: tooltipLeft,
            top: tooltipTop,
            width: 300,
            opacity: transitioning ? 0 : 1,
            transform: transitioning ? "translateX(-6px)" : "translateX(0)",
            transition: "opacity 0.22s ease, transform 0.22s ease",
            zIndex: 9920,
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden"
            style={{ boxShadow: "0 20px 60px rgba(15,23,42,0.25), 0 0 0 1px rgba(124,58,237,0.1)" }}
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-white"
                    style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}
                  >
                    <span className="text-[10px] font-bold">{step + 1}</span>
                  </div>
                  <h3 className="text-sm font-bold text-gray-900">{STEPS[step].title}</h3>
                </div>
                <button
                  onClick={handleSkip}
                  className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"
                  title="Skip tutorial"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-xs text-gray-600 leading-relaxed mb-3">{STEPS[step].tip}</p>

              {STEPS[step].quickTip && (
                <div className="flex items-center gap-1.5 bg-purple-50 rounded-lg px-3 py-2 border border-purple-100">
                  <span className="inline-flex items-center gap-1 text-[10px] text-purple-600 font-semibold"><Lightbulb className="h-3 w-3" />Tip:</span>
                  <span className="text-[10px] text-purple-700">{STEPS[step].quickTip}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className="px-5 py-3 flex items-center justify-between border-t border-gray-50"
              style={{ background: "#f9fafb" }}
            >
              {/* Progress */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-gray-400 font-medium">
                  Step {step + 1} of {STEPS.length}
                </span>
                <div className="flex gap-0.5">
                  {STEPS.map((_, i) => (
                    <div
                      key={i}
                      className="rounded-full transition-all duration-300"
                      style={{
                        width: i === step ? 14 : 4,
                        height: 4,
                        background: i <= step ? "#7c3aed" : "#e2e8f0",
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSkip}
                  className="text-[11px] text-gray-400 hover:text-gray-600 font-medium transition-colors px-2 py-1"
                >
                  Skip
                </button>
                <button
                  onClick={handleNext}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-white text-xs font-semibold transition-all hover:opacity-90 active:scale-95"
                  style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}
                >
                  {isLast ? (
                    <><CheckCircle2 className="w-3.5 h-3.5" /> Finish</>
                  ) : (
                    <>Next <ArrowRight className="w-3.5 h-3.5" /></>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Arrow pointing left toward the toolbar */}
          <div
            className="absolute"
            style={{
              left: -8,
              top: 28,
              width: 0,
              height: 0,
              borderTop: "8px solid transparent",
              borderBottom: "8px solid transparent",
              borderRight: "8px solid white",
              filter: "drop-shadow(-2px 0 2px rgba(0,0,0,0.08))",
            }}
          />
        </div>
      )}
    </div>
  );
}
