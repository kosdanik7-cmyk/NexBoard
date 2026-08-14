import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

const ThemeContext = createContext({ theme: "light", toggleTheme: () => {}, setTheme: () => {}, isDark: false });

const STORAGE_KEY = "nexboard-theme";

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    if (typeof window === "undefined") return "light";
    return localStorage.getItem(STORAGE_KEY) || "light";
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = useCallback((t) => setThemeState(t === "dark" ? "dark" : "light"), []);
  const toggleTheme = useCallback(() => setThemeState((t) => (t === "dark" ? "light" : "dark")), []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, isDark: theme === "dark" }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

// Wraps app-internal surfaces (dashboard, profile, canvas). Applies the `dark`
// class only around these — never the marketing/home/pricing pages.
export function ThemeScope({ children, className = "" }) {
  const { isDark } = useTheme();
  return <div data-theme={isDark ? "dark" : "light"} className={`protected-app-root ${isDark ? "dark" : ""} ${className}`}>{children}</div>;
}
