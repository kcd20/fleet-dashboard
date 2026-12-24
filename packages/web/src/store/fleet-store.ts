import type { AlertMessage, RobotState } from "@fleet/shared";
import { create } from "zustand";
import type { ConnectionStatus } from "../fleet-source/types";

export interface FleetState {
  /** Keyed by robot id. Replaced (not mutated) on every flush. */
  robots: Map<string, RobotState>;
  connection: ConnectionStatus;
  /** Newest first, capped at MAX_ALERTS. */
  alerts: AlertMessage[];
  /**
   * Browser clock minus server clock (ms), including network latency.
   * Compare `lastSeen + clockOffset` with Date.now() to find stale robots,
   * so a skewed server clock doesn't make every robot look stale.
   */
  clockOffset: number;
}

export const initialFleetState: FleetState = {
  robots: new Map(),
  connection: "offline",
  alerts: [],
  clockOffset: 0,
};

/**
 * The store holds data only; it is written by connectFleet(). The canvas map
 * reads useFleet.getState() in its own loop, and React components subscribe
 * to small, throttled slices of it.
 */
export const useFleet = create<FleetState>()(() => initialFleetState);
