import { useEffect, useRef, useState } from "react";
import { useFleet } from "./fleet-store";
import type { FleetState } from "./fleet-store";
import { createThrottle } from "./throttle";

/** ~4 Hz: fast enough to feel live, slow enough that 1,000 rows don't hog the main thread. */
export const UI_REFRESH_MS = 250;
/**
 * Also refresh this often even if the store is quiet: values that depend on
 * the clock (stale robots, "4s ago") keep moving when updates stop arriving,
 * which is exactly when they matter.
 */
const CLOCK_REFRESH_MS = 1000;

/**
 * Like useFleet(selector), but re-renders at most once per `intervalMs`
 * (architecture rule 3). The store itself changes every animation frame;
 * lists and stats don't need that, only the canvas map does.
 *
 * Pass `isEqual` when the selector builds a new object each time (e.g.
 * counts), so an unchanged result doesn't re-render.
 */
export function useThrottledFleet<T>(
  selector: (state: FleetState) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
  intervalMs: number = UI_REFRESH_MS,
): T {
  const [value, setValue] = useState(() => selector(useFleet.getState()));
  const selectorRef = useRef(selector);
  const isEqualRef = useRef(isEqual);
  useEffect(() => {
    selectorRef.current = selector;
    isEqualRef.current = isEqual;
  });

  useEffect(() => {
    const throttle = createThrottle(() => {
      const next = selectorRef.current(useFleet.getState());
      setValue((prev) => (isEqualRef.current(prev, next) ? prev : next));
    }, intervalMs);
    // Catch anything that changed between the first render and subscribing.
    throttle.request();
    const unsubscribe = useFleet.subscribe(() => throttle.request());
    const clock = setInterval(() => throttle.request(), CLOCK_REFRESH_MS);
    return () => {
      unsubscribe();
      clearInterval(clock);
      throttle.cancel();
    };
  }, [intervalMs]);

  return value;
}
