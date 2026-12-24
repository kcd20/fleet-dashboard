import type { AlertMessage, RobotState, RobotUpdate } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import {
  addAlerts,
  applyBatch,
  applyUpdates,
  emptyBatch,
  MAX_ALERTS,
  mergeUpdate,
} from "./updates";
import type { RobotsSlice } from "./updates";

const robot = (id: string, extra: Partial<RobotState> = {}): RobotState => ({
  id,
  name: id.toUpperCase(),
  x: 0,
  y: 0,
  heading: 0,
  battery: 100,
  speed: 0,
  status: "idle",
  task: "Idle",
  lastSeen: 0,
  ...extra,
});

const alert = (id: string): AlertMessage => ({
  type: "alert",
  id,
  robotId: "a",
  level: "warn",
  message: id,
  t: 0,
});

describe("applyUpdates", () => {
  const robots = new Map([
    ["a", robot("a")],
    ["b", robot("b")],
  ]);

  it("returns a new map with only the changed robots replaced", () => {
    const next = applyUpdates(robots, [{ id: "a", x: 5 }]);
    expect(next).not.toBe(robots);
    expect(next.get("a")).toEqual({ ...robot("a"), x: 5 });
    expect(next.get("b")).toBe(robots.get("b")); // same object: unchanged rows can skip re-rendering
    expect(robots.get("a")?.x).toBe(0); // original untouched
  });

  it("ignores updates for unknown robots, returning the same map if nothing changed", () => {
    expect(applyUpdates(robots, [{ id: "zzz", x: 1 }])).toBe(robots);
  });
});

describe("mergeUpdate", () => {
  it("keeps one update per robot, later fields winning", () => {
    const pending = new Map<string, RobotUpdate>();
    mergeUpdate(pending, { id: "a", x: 1, battery: 50 });
    mergeUpdate(pending, { id: "a", x: 2 });
    expect(pending.get("a")).toEqual({ id: "a", x: 2, battery: 50 });
  });
});

describe("addAlerts", () => {
  it("puts the newest first and caps the list", () => {
    expect(addAlerts([alert("1")], [alert("2"), alert("3")]).map((a) => a.id)).toEqual([
      "3",
      "2",
      "1",
    ]);
    const many = Array.from({ length: MAX_ALERTS + 10 }, (_, i) => alert(String(i)));
    expect(addAlerts([], many)).toHaveLength(MAX_ALERTS);
  });
});

describe("applyBatch", () => {
  const state: RobotsSlice = { robots: new Map([["a", robot("a")]]), alerts: [], clockOffset: 0 };

  it("replaces robots from a snapshot, then applies updates on top", () => {
    const batch = emptyBatch();
    batch.snapshot = [robot("b"), robot("c")];
    mergeUpdate(batch.updates, { id: "c", status: "moving" });
    const patch = applyBatch(state, batch);
    expect([...(patch.robots?.keys() ?? [])]).toEqual(["b", "c"]);
    expect(patch.robots?.get("c")?.status).toBe("moving");
  });

  it("records the clock offset only when a delta provided one", () => {
    expect(applyBatch(state, emptyBatch())).not.toHaveProperty("clockOffset");
    expect(applyBatch(state, { ...emptyBatch(), clockOffset: 42 }).clockOffset).toBe(42);
  });
});
