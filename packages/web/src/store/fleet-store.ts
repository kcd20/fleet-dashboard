import type { AlertMessage, RobotState } from "@fleet/shared";
import { create } from "zustand";
import type { ConnectionStatus, SourceMode } from "../fleet-source/types";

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
  /** The server's settings, once it has sent them. Kept through reconnects. */
  settings: ServerSettings | null;
  /** Real server or in-browser demo, and why. */
  mode: SourceMode;
}

export interface ServerSettings {
  chaos: boolean;
  devControls: boolean;
}

export const initialFleetState: FleetState = {
  robots: new Map(),
  connection: "offline",
  alerts: [],
  clockOffset: 0,
  settings: null,
  mode: { kind: "server" },
};

/**
 * The store holds data only; it is written by connectFleet(). The canvas map
 * reads useFleet.getState() in its own loop, and React components subscribe
 * to small, throttled slices of it.
 */
export const useFleet = create<FleetState>()(() => initialFleetState);
