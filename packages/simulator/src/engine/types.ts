import type { AlertMessage, RobotState, Waypoint, WarehouseLayout } from "@fleet/shared";
import type { Graph } from "./graph";
import type { Rng } from "./random";

/** What a robot is trying to do. `wait-dock` = battery low but every dock is taken. */
export type Goal = { kind: "task" | "dock" | "goto"; waypointId: string } | { kind: "wait-dock" };

export type Fault = "stuck" | "sensor" | "offline";

/** Engine-side robot: the public state plus the private bookkeeping behind it. */
export interface SimRobot {
  /** What clients see. Numbers are rounded to keep messages small. */
  state: RobotState;
  /** The state as of the last delta, used to work out what changed. */
  sent: RobotState;
  /** Exact values; `state` holds rounded copies. */
  x: number;
  y: number;
  heading: number;
  battery: number;
  maxSpeed: number;
  /** The waypoint the robot last reached. */
  at: string;
  /** Waypoints still to visit; path[0] is the one it's driving towards. */
  path: string[];
  goal: Goal | null;
  /** While idle, don't pick a new task before this time (ms). */
  holdUntil: number;
  paused: boolean;
  fault: Fault | null;
  faultUntil: number;
  lowBatteryAlerted: boolean;
}

export interface Simulation {
  layout: WarehouseLayout;
  graph: Graph;
  bays: Waypoint[];
  docks: Waypoint[];
  rng: Rng;
  robots: SimRobot[];
  byId: Map<string, SimRobot>;
  /** robot id → id of the dock it has a charging slot at (reserved on the way, held while charging). */
  dockAssignments: Map<string, string>;
  /** How many robots one dock can charge at once (scales with fleet size). */
  slotsPerDock: number;
  /** Simulation clock (ms timestamp of the last tick). */
  now: number;
  alertSeq: number;
  /** Prefix for alert ids; see SimulationOptions.runId. */
  runId: string;
  /** Ticks so far; picks which robots get a full refresh this tick. */
  tickCount: number;
  /** Alerts raised since the last tick() returned. */
  pendingAlerts: AlertMessage[];
}
