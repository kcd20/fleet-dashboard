import { describe, expect, it } from "vitest";
import { formatHeading, formatSeen } from "./format";

describe("formatHeading", () => {
  it("converts radians to 0–359°", () => {
    expect(formatHeading(0)).toBe("0°");
    expect(formatHeading(Math.PI / 2)).toBe("90°");
    expect(formatHeading(-Math.PI / 2)).toBe("270°");
    expect(formatHeading(2 * Math.PI)).toBe("0°");
  });
});

describe("formatSeen", () => {
  it("says live while fresh, then counts up", () => {
    expect(formatSeen(400)).toBe("live");
    expect(formatSeen(4000)).toBe("4s ago");
    expect(formatSeen(125_000)).toBe("2m ago");
  });
});
