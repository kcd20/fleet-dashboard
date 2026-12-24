export interface Throttle {
  /** Ask for a run; runs now if the interval has passed, otherwise once at the end of it. */
  request(): void;
  cancel(): void;
}

/**
 * Runs `fn` at most once per `intervalMs`. Extra requests within the interval
 * collapse into one trailing run, so the latest data is always shown.
 */
export function createThrottle(
  fn: () => void,
  intervalMs: number,
  now: () => number = () => performance.now(),
): Throttle {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastRun = -Infinity;

  const run = () => {
    timer = null;
    lastRun = now();
    fn();
  };

  return {
    request() {
      if (timer !== null) return; // a run is already scheduled
      const wait = lastRun + intervalMs - now();
      if (wait <= 0) run();
      else timer = setTimeout(run, wait);
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
