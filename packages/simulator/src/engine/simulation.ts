import type { AlertMessage, RobotState, RobotUpdate } from "@fleet/shared";
import { SIM } from "./config";
import { slotsPerDock } from "./docks";
import { buildGraph, getWaypoint } from "./graph";
import { createWarehouseLayout } from "./layout";
import { between, createRng, pick } from "./random";
import { stepRobot } from "./robot";
import type { SimRobot, Simulation } from "./types";

export interface SimulationOptions {
  robotCount: number;
  /** Same seed → same run. Defaults to a random one. */
  seed?: number;
  /** Start time (ms). Defaults to Date.now(). */
  now?: number;
  /**
   * Prefix that makes alert ids unique across runs. A client keeps alerts
   * through a reset or a server restart, and the new run's sequence starts
   * again at 1. Random by default; separate from the seed, so a seeded run is
   * still reproducible.
   */
  runId?: string;
}

export interface TickResult {
  /** Only robots that changed (or are due a heartbeat), with only the changed fields. */
  updates: RobotUpdate[];
  alerts: AlertMessage[];
}

export function createSimulation({
  robotCount,
  seed = Math.floor(Math.random() * 2 ** 32),
  now = Date.now(),
  runId = Math.random().toString(36).slice(2, 8),
}: SimulationOptions): Simulation {
  const layout = createWarehouseLayout();
  const sim: Simulation = {
    layout,
    graph: buildGraph(layout),
    bays: layout.waypoints.filter((w) => w.kind === "bay"),
    docks: layout.waypoints.filter((w) => w.kind === "dock"),
    rng: createRng(seed),
    robots: [],
    byId: new Map(),
    dockAssignments: new Map(),
    slotsPerDock: 1,
    now,
    alertSeq: 0,
    runId,
    tickCount: 0,
    pendingAlerts: [],
  };
  sim.slotsPerDock = slotsPerDock(robotCount, sim.docks.length);
  for (let i = 0; i < robotCount; i++) {
    const robot = createRobot(sim, i);
    sim.robots.push(robot);
    sim.byId.set(robot.state.id, robot);
  }
  return sim;
}

/**
 * Advances the world to `now` and reports what changed. Deterministic for a
 * given seed and sequence of `now` values; mutates `sim` in place, because
 * copying 1,000 robots ten times a second would be wasted work.
 */
export function tick(sim: Simulation, now: number): TickResult {
  const dtMs = Math.min(Math.max(now - sim.now, 0), SIM.maxStepMs);
  sim.now = now;
  const updates: RobotUpdate[] = [];
  const refreshSlice = sim.tickCount++ % SIM.fullRefreshTicks;
  for (const [i, r] of sim.robots.entries()) {
    stepRobot(sim, r, dtMs);
    publish(r);
    const update = diff(r, now, i % SIM.fullRefreshTicks === refreshSlice);
    if (update) updates.push(update);
  }
  const alerts = sim.pendingAlerts;
  sim.pendingAlerts = [];
  return { updates, alerts };
}

/** Full copy of every robot's public state, for new clients. */
export function getSnapshot(sim: Simulation): RobotState[] {
  return sim.robots.map((r) => ({ ...r.state }));
}

function createRobot(sim: Simulation, index: number): SimRobot {
  // Start each robot somewhere along a random edge so they don't all stack on waypoints.
  const [fromId, toId] = pick(sim.rng, sim.layout.edges);
  const from = getWaypoint(sim.graph, fromId);
  const to = getWaypoint(sim.graph, toId);
  const t = sim.rng();
  const state: RobotState = {
    id: `robot-${index + 1}`,
    name: `R-${String(index + 1).padStart(3, "0")}`,
    x: 0,
    y: 0,
    heading: 0,
    battery: 0,
    speed: 0,
    status: "idle",
    // Always a string, never undefined: JSON drops undefined fields, so a
    // cleared task could never reach clients through a delta.
    task: "Idle",
    lastSeen: sim.now,
  };
  const robot: SimRobot = {
    state,
    sent: state,
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    heading: Math.atan2(to.y - from.y, to.x - from.x),
    battery: between(sim.rng, [30, 100]),
    maxSpeed: between(sim.rng, SIM.speedRange),
    at: fromId,
    path: [toId],
    goal: null,
    holdUntil: sim.now,
    paused: false,
    fault: null,
    faultUntil: 0,
    lowBatteryAlerted: false,
  };
  publish(robot);
  robot.sent = { ...state };
  return robot;
}

/** Copies exact values into the public state, rounded to what the UI needs. */
function publish(r: SimRobot): void {
  r.state.x = round(r.x, 2);
  r.state.y = round(r.y, 2);
  r.state.heading = round(r.heading, 3);
  // 0.1% steps mean battery only shows up in a delta every few ticks.
  r.state.battery = round(r.battery, 1);
  r.state.speed = round(r.state.speed, 2);
}

const DIFF_FIELDS = ["x", "y", "heading", "battery", "speed", "status", "task"] as const;

/** Changed fields only, or every field when `full` (the rolling refresh). Offline robots stay silent. */
function diff(r: SimRobot, now: number, full: boolean): RobotUpdate | null {
  if (r.fault === "offline") return null;
  const update: RobotUpdate = { id: r.state.id };
  let changed = false;
  for (const key of DIFF_FIELDS) {
    if (full || r.state[key] !== r.sent[key]) {
      setField(update, key, r.state[key]);
      changed = true;
    }
  }
  if (!changed && now - r.sent.lastSeen < SIM.heartbeatMs) return null;
  update.lastSeen = now;
  r.sent = { ...r.state };
  return update;
}

function setField<K extends keyof RobotState>(u: RobotUpdate, key: K, value: RobotState[K]) {
  (u as Partial<RobotState>)[key] = value;
}

function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}
