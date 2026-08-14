import { useState, useEffect, useCallback } from "react";
import { BOARD_THEME_VERSION, parseBoardTheme, resolveTheme, applyThemeToObjects } from "@/components/canvas/themes/boardThemes";
import { projectClient } from "@/api/backend/projectClient";

// Board theme + watermark state per project. Persisted on Project.board_theme
// so every collaborator sees the same theme (Project realtime updates deliver it).
export function useBoardTheme({ project, projectId, plan = "free", applyAITransaction, setSettings }) {
  const [themeConfig, setThemeConfig] = useState(null);

  // Load whenever the project record changes (incl. realtime theme updates from others)
  useEffect(() => {
    const cfg = parseBoardTheme(project);
    setThemeConfig(cfg);
    if (cfg) {
      const t = resolveTheme(cfg);
      setSettings(s => (s.bgStyle === t.bgStyle ? s : { ...s, bgStyle: t.bgStyle }));
    }
  }, [project?.board_theme, project?.id]);

  const persist = useCallback((cfg) => {
    const versioned = { ...cfg, version: BOARD_THEME_VERSION };
    setThemeConfig(versioned);
    projectClient.updateProject(projectId, { boardTheme: versioned }).catch((error) => console.error("Board appearance could not be saved", error));
  }, [projectId]);

  // mode: "board" (restyle existing objects, one undoable step) | "background"
  const applyTheme = useCallback((cfg, mode) => {
    const theme = resolveTheme(cfg);
    setSettings(s => ({ ...s, bgStyle: theme.bgStyle }));
    if (mode === "board") applyAITransaction(objs => applyThemeToObjects(objs, theme));
    persist({ ...(themeConfig || {}), ...cfg, mode });
  }, [themeConfig, persist, applyAITransaction, setSettings]);

  const saveWatermark = useCallback((wm) => {
    persist({ ...(themeConfig || {}), watermark: wm });
  }, [themeConfig, persist]);

  return {
    themeConfig,
    theme: resolveTheme(themeConfig),
    watermark: ["business", "enterprise"].includes(plan) ? themeConfig?.watermark : undefined,
    applyTheme,
    saveWatermark,
  };
}
