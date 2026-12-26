/** A frame longer than this is visible jank (Chrome's "long animation frame" threshold). */
export const LONG_FRAME_MS = 50;

export interface FrameSample {
  fps: number;
  /** Longest gap between two frames in the window. */
  worstMs: number;
  /** Frames longer than LONG_FRAME_MS in the window. */
  longFrames: number;
}

export interface FrameStats {
  /** Call from requestAnimationFrame with its timestamp. */
  frame(t: number): void;
  /** Stats since the last take(), then starts a new window. Null before any frames. */
  take(t: number): FrameSample | null;
}

/**
 * Frame timing for the FPS overlay. Worst frame matters more than average
 * fps: 59 fps with one 200 ms stall still feels broken.
 */
export function createFrameStats(): FrameStats {
  let windowStart: number | null = null;
  let last: number | null = null;
  let frames = 0;
  let worstMs = 0;
  let longFrames = 0;

  return {
    frame(t) {
      if (last === null) {
        windowStart = t;
      } else {
        const dt = t - last;
        frames++;
        worstMs = Math.max(worstMs, dt);
        if (dt > LONG_FRAME_MS) longFrames++;
      }
      last = t;
    },

    take(t) {
      if (windowStart === null) return null;
      const elapsed = t - windowStart;
      if (elapsed <= 0) return null;
      const sample = { fps: (frames * 1000) / elapsed, worstMs, longFrames };
      windowStart = t;
      frames = 0;
      worstMs = 0;
      longFrames = 0;
      return sample;
    },
  };
}
