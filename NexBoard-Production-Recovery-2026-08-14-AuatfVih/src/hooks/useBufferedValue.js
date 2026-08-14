import { useState, useRef, useEffect, useCallback } from "react";

/**
 * Keeps a local copy of a text value so typing stays instant, then flushes the
 * change up to the parent on a short debounce (and immediately on blur).
 *
 * This fixes dropped/reordered characters when typing fast: instead of binding
 * the input directly to a prop that round-trips through canvas/DB state on every
 * keystroke (which can revert the input mid-type), the input is driven by local
 * state and only synced upward after the user pauses.
 *
 * @param {string} externalValue   the value coming from the parent/object
 * @param {(val: string) => void} commit  called to push the value upward
 * @param {number} delay  debounce in ms (default 200)
 * @returns {[string, (eventOrValue: any) => void, () => void]} [value, onChange, flushNow]
 */
export default function useBufferedValue(externalValue, commit, delay = 200) {
  const [value, setValue] = useState(externalValue ?? "");
  const valueRef = useRef(value);
  const timer = useRef(null);
  const commitRef = useRef(commit);

  useEffect(() => { commitRef.current = commit; }, [commit]);

  // Sync down from parent only when it genuinely differs from what we have
  // locally (e.g. a collaborative update from another user), never mid-type.
  useEffect(() => {
    if ((externalValue ?? "") !== valueRef.current) {
      const next = externalValue ?? "";
      setValue(next);
      valueRef.current = next;
    }
  }, [externalValue]);

  const onChange = useCallback((e) => {
    const val = typeof e === "string" ? e : e.target.value;
    setValue(val);
    valueRef.current = val;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      commitRef.current(val);
    }, delay);
  }, [delay]);

  const flushNow = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    commitRef.current(valueRef.current);
  }, []);

  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      commitRef.current(valueRef.current);
    }
  }, []);

  return [value, onChange, flushNow];
}
