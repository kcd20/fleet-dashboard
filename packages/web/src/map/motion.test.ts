import type { RobotState } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import { GLIDE_MS, lerpAngle, MotionTracker } from "./motion";

const robot = (extra: Partial<RobotState> = {}): RobotState => ({
  id: "r1",
  name: "R-001",
  x: 0,
  y: 0,
  heading: 0,
  battery: 100,
  speed: 1,
  status: "moving",
  task: "",
  lastSeen: 10_000,
  ...extra,
});

const draw = (tracker: MotionTracker, r: RobotState, animNow: number, wallNow = 10_000) => {
  const drawn = tracker.update(new Map([[r.id, r]]), 0, animNow, wallNow)[0];
  if (!drawn) throw new Error("nothing drawn");
  return { ...drawn };
};

describe("MotionTracker", () => {
  it("draws a new robot where it is, without animating", () => {
    expect(draw(new MotionTracker(), robot({ x: 3, y: 4 }), 0)).toMatchObject({ x: 3, y: 4 });
  });

  it("glides to a new position over GLIDE_MS", () => {
    const tracker = new MotionTracker();
    draw(tracker, robot(), 0);
    const moved = robot({ x: 1 });
    expect(draw(tracker, moved, 1000).x).toBe(0);
    expect(draw(tracker, moved, 1000 + GLIDE_MS / 2).x).toBeCloseTo(0.5);
    expect(draw(tracker, moved, 1000 + GLIDE_MS).x).toBe(1);
    expect(draw(tracker, moved, 5000).x).toBe(1); // and stays there
  });

  it("starts the next glide from where the robot is drawn, so there is no jump", () => {
    const tracker = new MotionTracker();
    draw(tracker, robot(), 0);
    draw(tracker, robot({ x: 1 }), 1000);
    const mid = draw(tracker, robot({ x: 1 }), 1000 + GLIDE_MS / 2).x; // ~0.5
    expect(draw(tracker, robot({ x: 2 }), 1000 + GLIDE_MS / 2).x).toBeCloseTo(mid);
  });

  it("snaps instead of sliding across the map for big jumps", () => {
    const tracker = new MotionTracker();
    draw(tracker, robot(), 0);
    expect(draw(tracker, robot({ x: 30 }), 1000).x).toBe(30);
  });

  it("doesn't restart the glide when only non-position fields change", () => {
    const tracker = new MotionTracker();
    draw(tracker, robot(), 0);
    draw(tracker, robot({ x: 1 }), 1000);
    const later = 1000 + GLIDE_MS / 2;
    expect(draw(tracker, robot({ x: 1, battery: 99 }), later).x).toBeCloseTo(0.5);
  });

  it("marks robots stale after 3 s of silence", () => {
    const tracker = new MotionTracker();
    expect(draw(tracker, robot(), 0, 12_000).stale).toBe(false);
    expect(draw(tracker, robot(), 0, 13_500).stale).toBe(true);
  });

  it("forgets robots that are no longer in the store", () => {
    const tracker = new MotionTracker();
    tracker.update(
      new Map([
        ["r1", robot()],
        ["r2", robot({ id: "r2" })],
      ]),
      0,
      0,
      0,
    );
    expect(tracker.update(new Map([["r1", robot()]]), 0, 1, 0)).toHaveLength(1);
  });
});

describe("lerpAngle", () => {
  it("turns the short way round", () => {
    const deg = (d: number) => (d * Math.PI) / 180;
    const halfway = lerpAngle(deg(350), deg(10), 0.5);
    expect(Math.cos(halfway)).toBeCloseTo(1); // 0°, not 180°
    expect(lerpAngle(deg(10), deg(350), 0.5)).toBeCloseTo(0);
  });
});
