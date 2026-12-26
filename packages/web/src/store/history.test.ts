import type { RobotState } from "@fleet/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFleetHistory, startHistorySampler } from "./history";

const robot = (id: string, battery: number, speed: number, lastSeen: number): RobotState =>
  ({ id, battery, speed, lastSeen }) as RobotState;

const fleet = (...robots: RobotState[]) => new Map(robots.map((r) => [r.id, r]));

describe("createFleetHistory", () => {
  it("returns samples oldest first with x in seconds before now", () => {
    const history = createFleetHistory(10);
    history.record(1_000, fleet(robot("a", 90, 1, 1_000)), 0);
    history.record(2_000, fleet(robot("a", 89, 1.5, 2_000)), 0);
    expect(history.series("a", 3_000)).toEqual({
      x: [-2, -1],
      battery: [90, 89],
      speed: [1, 1.5],
    });
  });

  it("keeps only the newest samples once full", () => {
    const history = createFleetHistory(3);
    for (let t = 1; t <= 5; t++) history.record(t * 1000, fleet(robot("a", t, 0, t * 1000)), 0);
    expect(history.series("a", 5_000)?.battery).toEqual([3, 4, 5]);
    expect(history.series("a", 5_000)?.x).toEqual([-2, -1, 0]);
  });

  it("pads robots that joined late with gaps", () => {
    const history = createFleetHistory(5);
    history.record(1_000, fleet(robot("a", 50, 0, 1_000)), 0);
    history.record(2_000, fleet(robot("a", 50, 0, 2_000), robot("b", 70, 1, 2_000)), 0);
    expect(history.series("b", 2_000)?.battery).toEqual([null, 70]);
  });

  it("records a gap while a robot is stale", () => {
    const history = createFleetHistory(5);
    history.record(1_000, fleet(robot("a", 50, 1, 1_000)), 0);
    history.record(9_000, fleet(robot("a", 50, 1, 1_000)), 0); // silent for 8 s
    expect(history.series("a", 9_000)?.speed).toEqual([1, null]);
  });

  it("drops robots that leave the fleet and returns null for unknown ids", () => {
    const history = createFleetHistory(5);
    history.record(1_000, fleet(robot("a", 50, 0, 1_000)), 0);
    history.record(2_000, fleet(), 0);
    expect(history.series("a", 2_000)).toBeNull();
    expect(history.series("zzz", 2_000)).toBeNull();
  });

  it("notifies subscribers after each sample", () => {
    const history = createFleetHistory(5);
    const listener = vi.fn();
    const off = history.subscribe(listener);
    history.record(1_000, fleet(), 0);
    off();
    history.record(2_000, fleet(), 0);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("startHistorySampler", () => {
  afterEach(() => vi.useRealTimers());

  it("samples on a timer and clears the history when stopped", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const history = createFleetHistory(10);
    const robots = fleet(robot("a", 80, 1, 10_000));
    const stop = startHistorySampler(history, () => ({ robots, clockOffset: 0 }), 250);

    vi.advanceTimersByTime(500);
    expect(history.series("a", Date.now())?.battery).toEqual([80, 80]);

    stop();
    expect(history.series("a", Date.now())).toBeNull();
  });
});
