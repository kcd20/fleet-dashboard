import type { AlertMessage } from "@fleet/shared";
import { SIM } from "./config";
import { releaseDock, reserveNearestDock } from "./docks";
import { getWaypoint, shortestPath } from "./graph";
import { between, pick } from "./random";
import type { Goal, SimRobot, Simulation } from "./types";

/**
 * Advances one robot by dtMs. Order matters: faults override everything,
 * then pause, then charging, then the low-battery check, then normal work.
 */
export function stepRobot(sim: Simulation, r: SimRobot, dtMs: number): void {
  if (r.fault) {
    if (sim.now < r.faultUntil) return;
    clearFault(sim, r);
  }
  r.state.lastSeen = sim.now;
  const dt = dtMs / 1000;

  if (r.state.status !== "charging" && sim.rng() < SIM.faultRate * dt) {
    startFault(sim, r);
  } else if (r.paused) {
    holdStill(r, dt);
  } else if (r.state.status === "charging") {
    charge(sim, r, dt);
  } else {
    if (r.battery < SIM.lowBattery) handleLowBattery(sim, r);
    if (r.path.length > 0) drive(sim, r, dt);
    else if (r.goal) arrive(sim, r, dt);
    else if (sim.now >= r.holdUntil) assignTask(sim, r);
    else holdStill(r, dt);
  }
}

/** Points the robot at a new goal and plans a route to it. */
export function setGoal(sim: Simulation, r: SimRobot, goal: Goal): void {
  if (r.goal?.kind === "dock" && goal.kind !== "dock") releaseDock(sim, r);
  r.goal = goal;
  r.state.task = describeGoal(sim, goal);
  if (goal.kind === "wait-dock") {
    // Finish the current segment so the robot stops on a waypoint, not mid-aisle.
    r.path = r.path.slice(0, 1);
  } else {
    // Plan from the waypoint the robot is heading to (or standing on), so it
    // never leaves the graph. That can mean finishing a segment before turning.
    const start = r.path[0] ?? r.at;
    r.path = shortestPath(sim.graph, start, goal.waypointId);
  }
}

export function startFault(sim: Simulation, r: SimRobot): void {
  const roll = sim.rng();
  r.fault = roll < 0.4 ? "stuck" : roll < 0.8 ? "sensor" : "offline";
  r.state.speed = 0;
  const name = r.state.name;
  if (r.fault === "offline") {
    r.faultUntil = sim.now + between(sim.rng, SIM.offlineDurationMs);
    r.state.status = "offline";
    // The robot goes silent, so clients never get this as a delta (they see
    // lastSeen go stale). Marking it as sent makes the recovery delta always
    // include status, even for clients that joined during the outage.
    r.sent.status = "offline";
    raiseAlert(sim, r, "critical", `Lost contact with ${name}`);
  } else {
    r.faultUntil = sim.now + between(sim.rng, SIM.faultDurationMs);
    r.state.status = "error";
    r.state.task = r.fault === "stuck" ? "Fault: stuck" : "Fault: sensor error";
    const message = r.fault === "stuck" ? `${name} is stuck` : `${name} reported a sensor error`;
    raiseAlert(sim, r, "critical", message);
  }
}

export function clearFault(sim: Simulation, r: SimRobot): void {
  r.fault = null;
  r.state.status = "idle";
  r.state.task = r.goal ? describeGoal(sim, r.goal) : "Idle";
}

function drive(sim: Simulation, r: SimRobot, dt: number): void {
  // Small speed jitter so the live speed chart (Phase 3) isn't a flat line.
  r.state.speed = r.maxSpeed * (0.9 + 0.1 * sim.rng());
  r.state.status = "moving";
  drain(r, SIM.drainMoving * dt);

  let budget = r.state.speed * dt;
  while (budget > 0 && r.path[0] !== undefined) {
    const target = getWaypoint(sim.graph, r.path[0]);
    const dx = target.x - r.x;
    const dy = target.y - r.y;
    const d = Math.hypot(dx, dy);
    if (d > 1e-9) r.heading = Math.atan2(dy, dx);
    if (d <= budget) {
      r.x = target.x;
      r.y = target.y;
      r.at = target.id;
      r.path.shift();
      budget -= d;
    } else {
      r.x += (dx / d) * budget;
      r.y += (dy / d) * budget;
      budget = 0;
    }
  }
}

function arrive(sim: Simulation, r: SimRobot, dt: number): void {
  const goal = r.goal;
  if (!goal) return;
  if (goal.kind === "wait-dock") {
    holdStill(r, dt);
    return;
  }
  const label = labelOf(sim, goal.waypointId);
  r.state.speed = 0;
  if (goal.kind === "dock") {
    r.state.status = "charging";
    r.state.task = `Charging at ${label}`;
    return;
  }
  r.goal = null;
  r.state.status = "idle";
  if (goal.kind === "task") {
    r.state.task = `Delivered to ${label}`;
    r.holdUntil = sim.now + between(sim.rng, SIM.dwellMs);
  } else {
    r.state.task = `Holding at ${label}`;
    r.holdUntil = sim.now + SIM.gotoHoldMs;
  }
}

function charge(sim: Simulation, r: SimRobot, dt: number): void {
  r.battery = Math.min(100, r.battery + SIM.chargeRate * dt);
  if (r.battery < 100) return;
  releaseDock(sim, r);
  r.goal = null;
  r.lowBatteryAlerted = false;
  r.state.status = "idle";
  r.state.task = "Idle";
  r.holdUntil = sim.now;
}

function handleLowBattery(sim: Simulation, r: SimRobot): void {
  if (!r.lowBatteryAlerted) {
    r.lowBatteryAlerted = true;
    raiseAlert(sim, r, "warn", `${r.state.name} battery low (${Math.round(r.battery)}%)`);
  }
  if (r.goal?.kind === "dock") return;
  // Retried every tick while waiting, so the robot moves as soon as a dock frees up.
  const dockId = reserveNearestDock(sim, r);
  if (dockId) setGoal(sim, r, { kind: "dock", waypointId: dockId });
  else if (r.goal?.kind !== "wait-dock") setGoal(sim, r, { kind: "wait-dock" });
}

function assignTask(sim: Simulation, r: SimRobot): void {
  const choices = sim.bays.filter((b) => b.id !== r.at);
  setGoal(sim, r, { kind: "task", waypointId: pick(sim.rng, choices).id });
}

function holdStill(r: SimRobot, dt: number): void {
  r.state.speed = 0;
  r.state.status = "idle";
  drain(r, SIM.drainIdle * dt);
}

function drain(r: SimRobot, amount: number): void {
  r.battery = Math.max(0, r.battery - amount);
}

function describeGoal(sim: Simulation, goal: Goal): string {
  if (goal.kind === "wait-dock") return "Waiting for a free dock";
  const label = labelOf(sim, goal.waypointId);
  if (goal.kind === "task") return `Deliver to ${label}`;
  if (goal.kind === "dock") return `Going to charge at ${label}`;
  return `Go to ${label}`;
}

/** Bays and docks have names; junctions fall back to their coordinates. */
function labelOf(sim: Simulation, waypointId: string): string {
  const w = getWaypoint(sim.graph, waypointId);
  return w.label ?? `(${w.x}, ${w.y})`;
}

function raiseAlert(sim: Simulation, r: SimRobot, level: AlertMessage["level"], message: string) {
  sim.alertSeq++;
  sim.pendingAlerts.push({
    type: "alert",
    id: `alert-${sim.runId}-${sim.alertSeq}`,
    robotId: r.state.id,
    level,
    message,
    t: sim.now,
  });
}
