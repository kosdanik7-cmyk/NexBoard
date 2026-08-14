// One explicit export adapter for every server-supported canvas object type.
// Structural groups intentionally render no pixels; their children render in
// normal z-order. Unknown future types receive a labelled source preview.
export const EXPORT_ADAPTER_REGISTRY = Object.freeze({
  drawing: "drawing", shape: "shape", sticky: "sticky", textbox: "textbox",
  image: "image", doc: "document", office: "source-preview", file: "source-preview",
  pdf: "source-preview", checklist: "checklist", task: "task", sheet: "sheet",
  code: "code", codepreview: "code", video: "video", presentation: "presentation",
  voicenote: "audio", audio: "audio", graph: "panel", timeline: "project-plan",
  widget: "panel", group: "structural-group",
});

export const exportAdapterFor = (object) => EXPORT_ADAPTER_REGISTRY[object?.type] || "source-preview";
