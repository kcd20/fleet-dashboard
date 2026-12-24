import type { RobotState } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import { isStale, msSinceSeen } from "./stale";

const robot = { lastSeen: 10_000 } as RobotState;

describe("stale detection", () => {
  it("measures age in server time using the clock offset", () => {
    // Browser clock runs 5 s ahead of the server.
    expect(msSinceSeen(robot, 5000, 16_000)).toBe(1000);
    expect(isStale(robot, 5000, 16_000)).toBe(false);
  });

  it("is stale after more than 3 s of silence", () => {
    expect(isStale(robot, 0, 13_000)).toBe(false);
    expect(isStale(robot, 0, 13_001)).toBe(true);
  });

  it("never reports a negative age", () => {
    expect(msSinceSeen(robot, 0, 9000)).toBe(0);
  });
});
