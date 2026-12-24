import { describe, expect, it } from "vitest";
import { hitTest } from "./hit-test";
import type { DrawnRobot } from "./motion";

const at = (id: string, x: number, y: number): DrawnRobot => ({
  id,
  x,
  y,
  heading: 0,
  status: "moving",
  stale: false,
});

describe("hitTest", () => {
  const robots = [at("a", 0, 0), at("b", 1, 0), at("c", 10, 10)];

  it("returns the closest robot within the radius", () => {
    expect(hitTest(robots, { x: 0.3, y: 0 }, 0.6)?.id).toBe("a");
    expect(hitTest(robots, { x: 0.7, y: 0 }, 0.6)?.id).toBe("b");
  });

  it("returns null when nothing is close enough", () => {
    expect(hitTest(robots, { x: 5, y: 5 }, 0.6)).toBeNull();
  });
});
