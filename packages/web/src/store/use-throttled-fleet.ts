import { useEffect, useRef, useState } from "react";
import { useFleet } from "./fleet-store";
import type { FleetState } from "./fleet-store";
import { createThrottle } from "./throttle";

/** ~4 Hz: fast enough to feel live, slow enough that 1,000 rows don't hog the main thread. */
export const UI_REFRESH_MS = 250;

/**
 * Like useFleet(selector), but re-renders at most once per `intervalMs`
 * (architecture rule 3). The store itself changes every animation frame;
 * lists and stats don't need that, only the canvas map does.
 */
export function useThrottledFleet<T>(
  selector: (state: FleetState) => T,
  intervalMs: number = UI_REFRESH_MS,
): T {
  const [value, setValue] = useState(() => selector(useFleet.getState()));
  const selectorRef = useRef(selector);
  useEffect(() => {
    selectorRef.current = selector;
  });

  useEffect(() => {
    const throttle = createThrottle(
      () => setValue(selectorRef.current(useFleet.getState())),
      intervalMs,
    );
    // Catch anything that changed between the first render and subscribing.
    throttle.request();
    const unsubscribe = useFleet.subscribe(() => throttle.request());
    return () => {
      unsubscribe();
      throttle.cancel();
    };
  }, [intervalMs]);

  return value;
}
