import type { RobotState } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import { sameSummary, summarize } from "./summary";

const robot = (id: string, status: RobotState["status"], lastSeen = 10_000) =>
  [id, { id, status, lastSeen } as RobotState] as const;

describe("summarize", () => {
  it("counts robots by status, with stale robots as offline", () => {
    const robots = new Map([
      robot("a", "moving"),
      robot("b", "moving"),
      robot("c", "error"),
      robot("d", "charging", 1_000), // silent for 9 s → stale
    ]);
    expect(summarize(robots, 0, 10_500)).toEqual({
      moving: 2,
      idle: 0,
      charging: 0,
      error: 1,
      offline: 1,
      total: 4,
    });
  });

  it("compares summaries by value", () => {
    const robots = new Map([robot("a", "idle")]);
    expect(sameSummary(summarize(robots, 0, 10_000), summarize(robots, 0, 10_000))).toBe(true);
    expect(sameSummary(summarize(robots, 0, 10_000), summarize(robots, 0, 20_000))).toBe(false);
  });
});
