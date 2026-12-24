import { describe, expect, it } from "vitest";
import { buildGraph, nearestWaypoint, shortestPath } from "./graph";
import { createWarehouseLayout } from "./layout";

const graph = buildGraph(createWarehouseLayout());

describe("shortestPath", () => {
  it("goes down the lane and along the bottom corridor from Bay 1 to Dock 2", () => {
    expect(shortestPath(graph, "bay-1", "dock-2")).toEqual([
      "bay-1",
      "bay-2",
      "bay-3",
      "L0-bot",
      "D1-in",
      "L1-bot",
      "D2-in",
      "dock-2",
    ]);
  });

  it("returns just the start when already there", () => {
    expect(shortestPath(graph, "bay-5", "bay-5")).toEqual(["bay-5"]);
  });

  it("returns an empty path for an unknown target", () => {
    expect(shortestPath(graph, "bay-1", "nowhere")).toEqual([]);
  });
});

describe("nearestWaypoint", () => {
  it("finds the closest waypoint, optionally of one kind", () => {
    expect(nearestWaypoint(graph, 6.4, 12.2).id).toBe("bay-1");
    expect(nearestWaypoint(graph, 0, 40, "dock").id).toBe("dock-1");
  });
});
