import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createThrottle } from "./throttle";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createThrottle", () => {
  it("runs immediately the first time, then at most once per interval", () => {
    const fn = vi.fn();
    const throttle = createThrottle(fn, 250, () => Date.now());

    throttle.request();
    expect(fn).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 20; i++) throttle.request(); // a burst inside the interval
    expect(fn).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(250);
    expect(fn).toHaveBeenCalledTimes(2); // one trailing run for the whole burst
  });

  it("caps 60 requests a second at about 4 runs", () => {
    const fn = vi.fn();
    const throttle = createThrottle(fn, 250, () => Date.now());
    for (let frame = 0; frame < 60; frame++) {
      throttle.request();
      vi.advanceTimersByTime(1000 / 60);
    }
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(fn.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it("does nothing after cancel", () => {
    const fn = vi.fn();
    const throttle = createThrottle(fn, 250, () => Date.now());
    throttle.request();
    throttle.request();
    throttle.cancel();
    vi.advanceTimersByTime(1000);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
