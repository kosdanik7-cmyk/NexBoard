const STORAGE_KEY = "nexboard_motion";

export function getMotionPreference() {
  if (typeof window === "undefined") return "full";
  return window.localStorage.getItem(STORAGE_KEY) === "reduce" ? "reduce" : "full";
}

export function applyMotionPreference(preference = getMotionPreference()) {
  if (typeof document === "undefined") return preference;
  document.documentElement.dataset.motion = preference;
  return preference;
}

export function setMotionPreference(preference) {
  const normalized = preference === "reduce" ? "reduce" : "full";
  window.localStorage.setItem(STORAGE_KEY, normalized);
  applyMotionPreference(normalized);
  window.dispatchEvent(new CustomEvent("nexboard-motion-change", { detail: normalized }));
  return normalized;
}

