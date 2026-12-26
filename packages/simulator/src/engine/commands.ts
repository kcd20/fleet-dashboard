import type { CommandMessage } from "@fleet/shared";
import { SIM } from "./config";
import { reserveNearestDock } from "./docks";
import { nearestWaypoint } from "./graph";
import { clearFault, setGoal } from "./robot";
import type { Simulation } from "./types";

export type CommandResult = { ok: true } | { ok: false; reason: string };

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };

/**
 * Applies an operator command. The server decides *when* (after a simulated
 * network delay) and turns the result into an ack; this only decides *what*.
 */
export function applyCommand(sim: Simulation, cmd: CommandMessage): CommandResult {
  const r = sim.byId.get(cmd.robotId);
  if (!r) return fail("Unknown robot");
  if (r.fault === "offline") return fail("Robot is offline");
  if (sim.rng() < SIM.commandRejectChance) return fail("Robot busy, try again");

  switch (cmd.action) {
    case "pause":
      if (r.paused) return fail("Already paused");
      if (r.state.status === "charging") return fail("Robot is charging");
      if (r.fault) return fail("Robot has a fault");
      r.paused = true;
      return OK;

    case "resume":
      // Resume doubles as the operator's "reset" for stuck / sensor faults.
      if (!r.paused && !r.fault) return fail("Robot is not paused");
      r.paused = false;
      if (r.fault) clearFault(sim, r);
      return OK;

    case "dock": {
      if (r.state.status === "charging") return fail("Already charging");
      if (r.goal?.kind === "dock") return fail("Already heading to a dock");
      const dockId = reserveNearestDock(sim, r);
      if (!dockId) return fail("No free dock");
      r.paused = false;
      if (r.fault) clearFault(sim, r);
      setGoal(sim, r, { kind: "dock", waypointId: dockId });
      return OK;
    }

    case "goto": {
      if (!cmd.target) return fail("Missing target");
      const { x, y } = cmd.target;
      if (x < 0 || y < 0 || x > sim.layout.width || y > sim.layout.height) {
        return fail("Target is outside the warehouse");
      }
      if (r.fault) return fail("Robot has a fault; resume or dock it first");
      // Targets snap to the nearest waypoint so robots stay on the graph.
      const target = nearestWaypoint(sim.graph, x, y);
      r.paused = false;
      // Leaving a dock early: setGoal releases the reservation.
      if (r.state.status === "charging") r.state.status = "idle";
      setGoal(sim, r, { kind: "goto", waypointId: target.id });
      return OK;
    }
  }
}
