import { describe, expect, it } from "vitest";
import { createWarehouseLayout } from "./layout";

const layout = createWarehouseLayout();
const count = (kind: string) => layout.waypoints.filter((w) => w.kind === kind).length;

describe("createWarehouseLayout", () => {
  it("matches the spec's rough sizes", () => {
    expect(layout.aisles).toHaveLength(6);
    expect(count("bay")).toBe(21);
    expect(count("dock")).toBe(6);
  });

  it("has unique waypoint ids", () => {
    const ids = layout.waypoints.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only has edges between existing waypoints", () => {
    const ids = new Set(layout.waypoints.map((w) => w.id));
    for (const [a, b] of layout.edges) {
      expect(ids.has(a), a).toBe(true);
      expect(ids.has(b), b).toBe(true);
    }
  });

  it("keeps every waypoint on the floor and out of the shelving", () => {
    for (const w of layout.waypoints) {
      expect(w.x).toBeGreaterThan(0);
      expect(w.x).toBeLessThan(layout.width);
      expect(w.y).toBeGreaterThan(0);
      expect(w.y).toBeLessThan(layout.height);
      for (const a of layout.aisles) {
        const inside = w.x >= a.x && w.x <= a.x + a.width && w.y >= a.y && w.y <= a.y + a.height;
        expect(inside, `${w.id} inside ${a.id}`).toBe(false);
      }
    }
  });

  it("is fully connected, so a robot can reach any waypoint", () => {
    const neighbours = new Map<string, string[]>();
    for (const [a, b] of layout.edges) {
      neighbours.set(a, [...(neighbours.get(a) ?? []), b]);
      neighbours.set(b, [...(neighbours.get(b) ?? []), a]);
    }
    const start = layout.waypoints[0]?.id ?? "";
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      for (const next of neighbours.get(queue.shift() ?? "") ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(layout.waypoints.length);
  });
});
