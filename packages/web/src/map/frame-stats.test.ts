import { describe, expect, it } from "vitest";
import { createFrameStats } from "./frame-stats";

describe("createFrameStats", () => {
  it("has nothing to report before the first frame", () => {
    expect(createFrameStats().take(1000)).toBeNull();
  });

  it("reports fps, the worst frame and long frames for the window", () => {
    const stats = createFrameStats();
    let t = 0;
    stats.frame(t);
    for (let i = 0; i < 58; i++) stats.frame((t += 1000 / 60));
    stats.frame(t + 100); // one stall
    const sample = stats.take(1000);
    expect(sample?.fps).toBeCloseTo(59, 0);
    expect(sample?.worstMs).toBeCloseTo(100, 5);
    expect(sample?.longFrames).toBe(1);
  });

  it("starts a fresh window after each take", () => {
    const stats = createFrameStats();
    stats.frame(0);
    stats.frame(200); // long
    stats.take(200);
    stats.frame(216);
    stats.frame(232);
    expect(stats.take(400)).toMatchObject({ fps: 10, worstMs: 16, longFrames: 0 });
  });
});
