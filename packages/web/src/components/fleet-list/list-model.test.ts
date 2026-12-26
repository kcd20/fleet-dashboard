import type { RobotState } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import { buildRows, DEFAULT_LIST_OPTIONS } from "./list-model";
import type { ListOptions } from "./list-model";

const robot = (name: string, extra: Partial<RobotState> = {}): RobotState => ({
  id: name.toLowerCase(),
  name,
  x: 0,
  y: 0,
  heading: 0,
  battery: 50,
  speed: 0,
  status: "moving",
  task: "Idle",
  lastSeen: 10_000,
  ...extra,
});

const fleet = [
  robot("R-10", { battery: 90, task: "Deliver to Bay 12" }),
  robot("R-2", { battery: 20, status: "error" }),
  robot("R-1", { battery: 55, status: "charging" }),
  robot("R-3", { battery: 20, lastSeen: 0 }), // silent → stale
];

const names = (options: Partial<ListOptions>) =>
  buildRows(fleet, { ...DEFAULT_LIST_OPTIONS, ...options }, 0, 10_000).map((r) => r.robot.name);

describe("buildRows", () => {
  it("sorts by name in natural order", () => {
    expect(names({})).toEqual(["R-1", "R-2", "R-3", "R-10"]);
    expect(names({ sortDir: "desc" })).toEqual(["R-10", "R-3", "R-2", "R-1"]);
  });

  it("sorts by battery, breaking ties by name", () => {
    expect(names({ sortKey: "battery" })).toEqual(["R-2", "R-3", "R-1", "R-10"]);
    expect(names({ sortKey: "battery", sortDir: "desc" })).toEqual(["R-10", "R-1", "R-2", "R-3"]);
  });

  it("sorts by status with problems first", () => {
    expect(names({ sortKey: "status" })).toEqual(["R-2", "R-3", "R-1", "R-10"]);
  });

  it("filters by status, treating stale robots as offline", () => {
    expect(names({ status: "offline" })).toEqual(["R-3"]);
    expect(names({ status: "moving" })).toEqual(["R-10"]); // R-3 is moving but stale
  });

  it("searches names and tasks, ignoring case", () => {
    expect(names({ query: "r-1" })).toEqual(["R-1", "R-10"]);
    expect(names({ query: "BAY 12" })).toEqual(["R-10"]);
    expect(names({ query: "  " })).toHaveLength(4);
  });

  it("marks stale rows", () => {
    const rows = buildRows(fleet, DEFAULT_LIST_OPTIONS, 0, 10_000);
    expect(rows.find((r) => r.robot.name === "R-3")).toMatchObject({
      stale: true,
      status: "offline",
    });
  });
});
