import type { AlertMessage } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import { countUnread, MAX_TOASTS, selectToasts, TOAST_LIFETIME_MS } from "./alerts";

const alert = (id: string, t: number, level: AlertMessage["level"] = "critical"): AlertMessage => ({
  type: "alert",
  id,
  robotId: "r1",
  level,
  message: id,
  t,
});

describe("selectToasts", () => {
  it("pops up recent critical alerts only, newest first", () => {
    const alerts = [alert("c2", 9_000), alert("w1", 8_500, "warn"), alert("c1", 8_000)];
    const view = selectToasts(alerts, new Set(), 0, 10_000);
    expect(view.toasts.map((a) => a.id)).toEqual(["c2", "c1"]);
    expect(view.more).toBe(0);
  });

  it("drops expired and dismissed alerts, using the clock offset", () => {
    const now = 100_000;
    const offset = 5_000; // browser clock is 5 s ahead of the server
    const alerts = [
      alert("fresh", now - offset - 1_000),
      alert("dismissed", now - offset - 2_000),
      alert("old", now - offset - TOAST_LIFETIME_MS - 1),
    ];
    const view = selectToasts(alerts, new Set(["dismissed"]), offset, now);
    expect(view.toasts.map((a) => a.id)).toEqual(["fresh"]);
  });

  it("caps the toasts and counts the rest", () => {
    const alerts = Array.from({ length: MAX_TOASTS + 2 }, (_, i) => alert(`a${i}`, 10_000));
    const view = selectToasts(alerts, new Set(), 0, 10_000);
    expect(view.toasts).toHaveLength(MAX_TOASTS);
    expect(view.more).toBe(2);
  });
});

describe("countUnread", () => {
  it("counts alerts newer than the last read time", () => {
    const alerts = [alert("c", 3_000), alert("b", 2_000), alert("a", 1_000)];
    expect(countUnread(alerts, 0)).toBe(3);
    expect(countUnread(alerts, 2_000)).toBe(1);
    expect(countUnread(alerts, 3_000)).toBe(0);
  });
});
