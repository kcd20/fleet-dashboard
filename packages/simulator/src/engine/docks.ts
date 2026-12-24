import { SIM } from "./config";
import { distance } from "./graph";
import type { SimRobot, Simulation } from "./types";

/**
 * Charging slots per dock. The map always has 6 docks, but each one can
 * charge several robots at once, so the fleet keeps moving at any size:
 * about 1 slot per 7 robots (measured: a robot keeps a dock busy ~10% of the
 * time, so this leaves ~30% headroom).
 */
export function slotsPerDock(robotCount: number, dockCount: number): number {
  return Math.max(1, Math.ceil(robotCount / (dockCount * SIM.robotsPerSlot)));
}

/** Reserves a slot at the closest dock with room. Returns its id, or null if all are full. */
export function reserveNearestDock(sim: Simulation, robot: SimRobot): string | null {
  const used = new Map<string, number>();
  for (const [robotId, dockId] of sim.dockAssignments) {
    if (robotId !== robot.state.id) used.set(dockId, (used.get(dockId) ?? 0) + 1);
  }
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const dock of sim.docks) {
    if ((used.get(dock.id) ?? 0) >= sim.slotsPerDock) continue;
    const d = distance(dock, robot);
    if (d < bestDist) {
      bestDist = d;
      bestId = dock.id;
    }
  }
  if (bestId !== null) sim.dockAssignments.set(robot.state.id, bestId);
  return bestId;
}

export function releaseDock(sim: Simulation, robot: SimRobot): void {
  sim.dockAssignments.delete(robot.state.id);
}
