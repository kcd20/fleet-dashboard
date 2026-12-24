// Warehouse layout as a waypoint graph. The simulator routes robots over it
// and the web app draws the same data, so both sides always agree on the map.
// The concrete floor plan lives in @fleet/simulator/engine (this package is types only).

export type WaypointKind = "junction" | "bay" | "dock";

export interface Waypoint {
  id: string;
  kind: WaypointKind;
  x: number;
  y: number;
  /** Human label, e.g. "Bay 12" or "Dock 3". */
  label?: string;
}

/** Undirected edge between two waypoint ids. */
export type Edge = [from: string, to: string];

export interface Aisle {
  id: string;
  /** Axis-aligned rectangle in metres, used for drawing shelving. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WarehouseLayout {
  /** Floor size in metres. */
  width: number;
  height: number;
  aisles: Aisle[];
  waypoints: Waypoint[];
  edges: Edge[];
}
