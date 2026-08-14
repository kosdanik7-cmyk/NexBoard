import { useEffect, useMemo, useState } from "react";

const COMPLEX_TYPES = new Set(["video", "image", "pdf", "office", "presentation", "sheet", "doc", "code", "codepreview", "graph"]);

export function choosePerformanceMode({ preference = "auto", objectCount = 0, complexCount = 0, mobile = false, reducedMotion = false, deviceMemory = 8, batteryLow = false, observedFps = 60 }) {
  if (preference === "full" || preference === "reduced") return preference;
  let pressure = 0;
  if (objectCount >= 5000) pressure += 5;
  else if (objectCount >= 1000) pressure += 3;
  else if (objectCount >= 400) pressure += 1;
  if (complexCount >= 80) pressure += 3;
  else if (complexCount >= 25) pressure += 1;
  if (mobile) pressure += 1;
  if (deviceMemory <= 4) pressure += 2;
  if (batteryLow) pressure += 1;
  if (reducedMotion) pressure += 2;
  if (observedFps < 42) pressure += 2;
  return pressure >= 3 ? "reduced" : "full";
}

export function useAdaptivePerformance(objects = [], preference = "auto") {
  const [device, setDevice] = useState(() => ({
    mobile: typeof matchMedia !== "undefined" && matchMedia("(max-width: 767px), (pointer: coarse)").matches,
    reducedMotion: typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches,
    deviceMemory: typeof navigator !== "undefined" ? Number(Reflect.get(navigator, "deviceMemory") || 8) : 8,
    batteryLow: false,
    observedFps: 60,
  }));

  useEffect(() => {
    let cancelled = false;
    const getBattery = Reflect.get(navigator, "getBattery");
    (typeof getBattery === "function" ? getBattery.call(navigator) : Promise.reject()).then((battery) => {
      const update = () => !cancelled && setDevice((current) => ({ ...current, batteryLow: !battery.charging && battery.level <= 0.25 }));
      update();
      battery.addEventListener?.("levelchange", update);
      battery.addEventListener?.("chargingchange", update);
    }).catch(() => {});

    let frames = 0;
    const startedAt = performance.now();
    let frameId;
    const sample = (now) => {
      frames += 1;
      if (now - startedAt >= 1200) {
        if (!cancelled) setDevice((current) => ({ ...current, observedFps: Math.min(60, (frames * 1000) / (now - startedAt)) }));
        return;
      }
      frameId = requestAnimationFrame(sample);
    };
    frameId = requestAnimationFrame(sample);
    return () => { cancelled = true; cancelAnimationFrame(frameId); };
  }, []);

  const complexCount = useMemo(() => objects.reduce((count, object) => count + (COMPLEX_TYPES.has(object.type) ? 1 : 0), 0), [objects]);
  const mode = choosePerformanceMode({ preference, objectCount: objects.length, complexCount, ...device });
  return { mode, cursorInterval: mode === "reduced" ? 180 : 80, mediaQuality: mode === "reduced" ? "low" : "auto" };
}
