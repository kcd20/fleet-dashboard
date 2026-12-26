import type { CommandMessage } from "@fleet/shared";
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands";
import { createSimulation, tick } from "./simulation";
import type { Simulation } from "./types";

function setup() {
  const sim = createSimulation({ robotCount: 3, seed: 11, now: 1_000_000 });
  sim.rng = () => 0.5; // no random faults or "busy" rejections
  const r = sim.robots[0];
  if (!r) throw new Error("no robot");
  return { sim, r };
}

function run(sim: Simulation, count: number) {
  for (let i = 0; i < count; i++) tick(sim, sim.now + 100);
}

const cmd = (
  action: CommandMessage["action"],
  extra: Partial<CommandMessage> = {},
): CommandMessage => ({
  type: "command",
  commandId: "c1",
  robotId: "robot-1",
  action,
  ...extra,
});

describe("applyCommand", () => {
  it("rejects unknown robots", () => {
    const { sim } = setup();
    expect(applyCommand(sim, cmd("pause", { robotId: "robot-99" }))).toEqual({
      ok: false,
      reason: "Unknown robot",
    });
  });

  it("pause stops the robot and resume gets it moving again", () => {
    const { sim, r } = setup();
    run(sim, 5);
    expect(applyCommand(sim, cmd("pause"))).toEqual({ ok: true });
    run(sim, 1);
    expect(r.state).toMatchObject({ status: "idle", speed: 0 });
    expect(applyCommand(sim, cmd("pause")).ok).toBe(false);

    expect(applyCommand(sim, cmd("resume"))).toEqual({ ok: true });
    run(sim, 1);
    expect(r.state.status).toBe("moving");
  });

  it("dock sends the robot to charge", () => {
    const { sim, r } = setup();
    expect(applyCommand(sim, cmd("dock"))).toEqual({ ok: true });
    expect(r.state.task).toMatch(/^Going to charge at Dock \d$/);
    let ticks = 0;
    while (r.state.status !== "charging" && ticks++ < 600) run(sim, 1);
    expect(r.state.status).toBe("charging");
    expect(r.state.task).toMatch(/^Charging at Dock \d$/);
  });

  it("dock clears a fault, but goto does not", () => {
    const { sim, r } = setup();
    r.fault = "stuck";
    r.faultUntil = Infinity;
    r.state.status = "error";
    expect(applyCommand(sim, cmd("goto", { target: { x: 6, y: 12 } })).ok).toBe(false);
    expect(applyCommand(sim, cmd("dock"))).toEqual({ ok: true });
    expect(r.fault).toBeNull();
  });

  it("goto snaps to the nearest waypoint and the robot holds there", () => {
    const { sim, r } = setup();
    expect(applyCommand(sim, cmd("goto", { target: { x: 6.3, y: 18.6 } }))).toEqual({ ok: true });
    expect(r.state.task).toBe("Go to Bay 2");
    run(sim, 600);
    expect(r.state).toMatchObject({ x: 6, y: 19 });
  });

  it("rejects goto targets outside the warehouse", () => {
    const { sim } = setup();
    const result = applyCommand(sim, cmd("goto", { target: { x: 100, y: 5 } }));
    expect(result).toEqual({ ok: false, reason: "Target is outside the warehouse" });
  });

  it("rejects commands to an offline robot", () => {
    const { sim, r } = setup();
    r.fault = "offline";
    expect(applyCommand(sim, cmd("dock"))).toEqual({ ok: false, reason: "Robot is offline" });
  });

  it("occasionally rejects a command as busy", () => {
    const { sim } = setup();
    sim.rng = () => 0.01;
    expect(applyCommand(sim, cmd("pause"))).toEqual({ ok: false, reason: "Robot busy, try again" });
  });
});
