import { describe, expect, it } from "vitest";
import { slotsPerDock } from "./docks";

describe("slotsPerDock", () => {
  it("gives about 1 charging slot per 7 robots across 6 docks", () => {
    expect(slotsPerDock(1, 6)).toBe(1);
    expect(slotsPerDock(50, 6)).toBe(2);
    expect(slotsPerDock(200, 6)).toBe(5);
    expect(slotsPerDock(500, 6)).toBe(12);
    expect(slotsPerDock(1000, 6)).toBe(24);
  });
});
