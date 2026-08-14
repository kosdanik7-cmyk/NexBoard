// One source of truth for canvas object geometry. Creation surfaces should use
// defaultSizeFor; resize surfaces use minSizeFor/aspectPolicyFor.
export const OBJECT_SIZE_REGISTRY = Object.freeze({
  sticky:       { default: [220, 180], min: [120, 100], resize: "free" },
  textbox:      { default: [280, 100], min: [80, 40], resize: "free" },
  checklist:    { default: [300, 260], min: [200, 160], resize: "free" },
  image:        { default: [420, 280], min: [60, 40], resize: "aspect" },
  video:        { default: [480, 270], min: [240, 135], resize: "aspect" },
  widget:       { default: [320, 300], min: [200, 220], resize: "free" },
  "widget:timer": { default: [300, 260], min: [240, 220], resize: "free" },
  "widget:poll":  { default: [340, 320], min: [260, 220], resize: "free" },
  timeline:     { default: [960, 540], min: [720, 360], resize: "free", editMin: [820, 440] },
  planner:      { default: [960, 540], min: [720, 360], resize: "free", editMin: [820, 440] },
  graph:        { default: [520, 340], min: [280, 200], resize: "free" },
  code:         { default: [640, 420], min: [320, 220], resize: "free" },
  codepreview:  { default: [640, 420], min: [320, 220], resize: "free" },
  doc:          { default: [620, 760], min: [320, 300], resize: "free" },
  sheet:        { default: [760, 480], min: [420, 260], resize: "free" },
  voicenote:    { default: [320, 180], min: [240, 140], resize: "free" },
  audio:        { default: [360, 160], min: [240, 120], resize: "free" },
  task:         { default: [300, 190], min: [220, 120], resize: "free" },
  table:        { default: [560, 340], min: [300, 180], resize: "free" },
  pdf:          { default: [620, 760], min: [320, 300], resize: "free" },
  office:       { default: [680, 440], min: [360, 240], resize: "free" },
  "office:document": { default: [680, 520], min: [400, 300], resize: "free" },
  "office:spreadsheet": { default: [760, 480], min: [440, 280], resize: "free" },
  "office:presentation": { default: [720, 405], min: [400, 225], resize: "aspect" },
  presentation: { default: [720, 405], min: [400, 225], resize: "aspect" },
  poll:         { default: [340, 300], min: [240, 180], resize: "free" },
  timer:        { default: [300, 240], min: [220, 170], resize: "free" },
  frame:        { default: [960, 540], min: [320, 180], resize: "free" },
  group:        { default: [320, 240], min: [80, 60], resize: "free" },
  shape:        { default: [240, 160], min: [12, 12], resize: "free" },
  drawing:      { default: [240, 160], min: [6, 6], resize: "free" },
});

const recordFor = (type, subtype) => OBJECT_SIZE_REGISTRY[subtype ? `${type}:${subtype}` : type] || OBJECT_SIZE_REGISTRY[type] || { default: [240, 160], min: [60, 40], resize: "free" };

export function defaultSizeFor(type, subtype) {
  const [w, h] = recordFor(type, subtype).default;
  return { w, h };
}

export function minSizeFor(type, subtype) {
  const [w, h] = recordFor(type, subtype).min;
  return { w, h };
}

export function aspectPolicyFor(type, subtype) {
  return recordFor(type, subtype).resize === "aspect";
}
