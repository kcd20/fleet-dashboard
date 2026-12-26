import type { FrameScheduler } from "../store/frame-buffer";

// Test helper (not used by the app).

/** A manual stand-in for requestAnimationFrame: frames only happen when the test says so. */
export function fakeFrames() {
  const callbacks = new Map<number, () => void>();
  let next = 1;
  const scheduler: FrameScheduler = {
    request: (cb) => {
      callbacks.set(next, cb);
      return next++;
    },
    cancel: (handle) => callbacks.delete(handle),
  };
  const frame = () => {
    const due = [...callbacks.values()];
    callbacks.clear();
    for (const cb of due) cb();
  };
  return { scheduler, frame, pending: () => callbacks.size };
}
