import { useEffect, useRef } from "react";
import { useFleet } from "../store/fleet-store";
import { createFrameStats, LONG_FRAME_MS } from "./frame-stats";

/** Twice a second: readable, and steady enough to compare runs. */
const REFRESH_MS = 500;

function fpsColor(fps: number): string {
  if (fps >= 55) return "#34d399"; // emerald-400
  if (fps >= 30) return "#fbbf24"; // amber-400
  return "#f87171"; // red-400
}

/**
 * Dev overlay: frame rate, worst frame, long frames, and how often the store
 * changes (should match the server's 10 Hz, thanks to per-frame batching).
 * Like the map, it runs its own rAF loop and writes to the DOM directly, so
 * measuring doesn't add React renders to what is being measured.
 */
export function FpsOverlay() {
  const fpsRef = useRef<HTMLSpanElement>(null);
  const detailRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const stats = createFrameStats();
    let storeUpdates = 0;
    const unsubscribe = useFleet.subscribe(() => storeUpdates++);
    let lastReport = performance.now();
    let frame = 0;

    const loop = (t: number) => {
      stats.frame(t);
      if (t - lastReport >= REFRESH_MS) {
        const sample = stats.take(t);
        const perSecond = (storeUpdates * 1000) / (t - lastReport);
        storeUpdates = 0;
        lastReport = t;
        if (sample && fpsRef.current && detailRef.current) {
          fpsRef.current.textContent = `${Math.round(sample.fps)} fps`;
          fpsRef.current.style.color = fpsColor(sample.fps);
          const robots = useFleet.getState().robots.size;
          detailRef.current.textContent =
            `worst ${sample.worstMs.toFixed(1)} ms · >${LONG_FRAME_MS} ms: ${sample.longFrames}\n` +
            `store ${perSecond.toFixed(1)}/s · ${robots} robots`;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-2 bottom-2 rounded border border-slate-700 bg-slate-950/90 px-2 py-1 font-mono text-[11px] leading-tight text-slate-400"
    >
      <span ref={fpsRef} className="block text-sm font-semibold">
        – fps
      </span>
      <span ref={detailRef} className="block whitespace-pre" />
    </div>
  );
}
