import { describe, expect, it } from "vitest";
import { readConfig } from "./config";

describe("readConfig", () => {
  it("uses defaults when nothing is set", () => {
    expect(readConfig({})).toEqual({ port: 8080, robotCount: 50, chaos: false, devControls: true });
  });

  it("reads every variable", () => {
    expect(
      readConfig({
        PORT: "9000",
        ROBOT_COUNT: "1000",
        CHAOS: "true",
        DEV_CONTROLS: "false",
        SEED: "42",
      }),
    ).toEqual({ port: 9000, robotCount: 1000, chaos: true, devControls: false, seed: 42 });
  });

  it("treats anything but true/1 as chaos off", () => {
    expect(readConfig({ CHAOS: "false" }).chaos).toBe(false);
    expect(readConfig({ CHAOS: "1" }).chaos).toBe(true);
  });

  it("rejects bad numbers with a clear message", () => {
    expect(() => readConfig({ ROBOT_COUNT: "lots" })).toThrow(
      'ROBOT_COUNT must be a whole number from 1 to 5000, got "lots"',
    );
    expect(() => readConfig({ ROBOT_COUNT: "0" })).toThrow();
    expect(() => readConfig({ PORT: "8080.5" })).toThrow();
  });
});
