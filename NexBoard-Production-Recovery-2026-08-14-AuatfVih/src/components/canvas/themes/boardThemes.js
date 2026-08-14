// Board theme definitions + helpers. A project's theme is stored on
// Project.board_theme as JSON: { themeId, custom, mode, watermark }.

export const BOARD_THEMES = [
  { id: "classic", name: "Classic", bgStyle: "dots", canvasColor: null, accent: "#7c3aed", textColor: "#111827", stickyColors: ["#fef9c3", "#dbeafe", "#dcfce7", "#fce7f3", "#ede9fe"] },
  { id: "midnight", name: "Midnight", bgStyle: "dots", canvasColor: "#0f172a", accent: "#818cf8", textColor: "#e2e8f0", stickyColors: ["#312e81", "#1e3a5f", "#3b0764", "#134e4a", "#450a0a"] },
  { id: "ocean", name: "Ocean", bgStyle: "grid", canvasColor: "#ecfeff", accent: "#0891b2", textColor: "#164e63", stickyColors: ["#cffafe", "#bae6fd", "#a5f3fc", "#e0f2fe", "#ccfbf1"] },
  { id: "forest", name: "Forest", bgStyle: "dots", canvasColor: "#f0fdf4", accent: "#16a34a", textColor: "#14532d", stickyColors: ["#dcfce7", "#d9f99d", "#bbf7d0", "#ecfccb", "#a7f3d0"] },
  { id: "sunset", name: "Sunset", bgStyle: "plain", canvasColor: "#fff7ed", accent: "#ea580c", textColor: "#7c2d12", stickyColors: ["#ffedd5", "#fef3c7", "#fde68a", "#fecaca", "#fbcfe8"] },
  { id: "blossom", name: "Blossom", bgStyle: "dots", canvasColor: "#fdf2f8", accent: "#db2777", textColor: "#831843", stickyColors: ["#fce7f3", "#fbcfe8", "#f5d0fe", "#ede9fe", "#ffe4e6"] },
  { id: "mono", name: "Monochrome", bgStyle: "lines", canvasColor: "#fafafa", accent: "#404040", textColor: "#171717", stickyColors: ["#f5f5f5", "#e5e5e5", "#d4d4d4", "#fafafa", "#e7e5e4"] },
];

const DEFAULT = BOARD_THEMES[0];
export const BOARD_THEME_VERSION = 1;

function normalizeThemeConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const themeId = BOARD_THEMES.some((theme) => theme.id === value.themeId) ? value.themeId : "classic";
  const custom = value.custom && typeof value.custom === "object" && !Array.isArray(value.custom)
    ? {
        ...( /^#[0-9a-f]{6}$/i.test(value.custom.accent || "") ? { accent: value.custom.accent } : {}),
        ...( /^#[0-9a-f]{6}$/i.test(value.custom.canvasColor || "") ? { canvasColor: value.custom.canvasColor } : {}),
      }
    : null;
  const watermark = value.watermark && typeof value.watermark === "object" && !Array.isArray(value.watermark)
    ? { ...value.watermark, text: String(value.watermark.text || "").slice(0, 160) }
    : undefined;
  return { version: BOARD_THEME_VERSION, themeId, mode: value.mode === "board" ? "board" : "background", custom, ...(watermark ? { watermark } : {}) };
}

export function parseBoardTheme(project) {
  if (!project?.board_theme) return null;
  try {
    const raw = typeof project.board_theme === "string" ? JSON.parse(project.board_theme) : project.board_theme;
    return normalizeThemeConfig(raw);
  } catch {
    return null;
  }
}

// Always returns a complete theme object (falls back to Classic).
export function resolveTheme(cfg) {
  const base = BOARD_THEMES.find(t => t.id === cfg?.themeId) || DEFAULT;
  return { ...base, ...(cfg?.custom || {}) };
}

// Restyle existing objects to match a theme (used with "Apply to board" mode).
// Only touches colors — never positions, sizes or content.
export function applyThemeToObjects(objects, theme) {
  let stickyIdx = 0;
  return objects.map(o => {
    if (o.type === "sticky") {
      const color = theme.stickyColors[stickyIdx % theme.stickyColors.length];
      stickyIdx++;
      return { ...o, color };
    }
    if (o.type === "textbox") return { ...o, color: theme.textColor };
    if (o.type === "shape") return { ...o, strokeColor: theme.accent };
    return o;
  });
}
