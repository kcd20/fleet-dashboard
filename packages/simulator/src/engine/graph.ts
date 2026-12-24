import type { Waypoint, WaypointKind, WarehouseLayout } from "@fleet/shared";

export interface Graph {
  waypoints: Map<string, Waypoint>;
  neighbours: Map<string, { id: string; dist: number }[]>;
}

export function buildGraph(layout: WarehouseLayout): Graph {
  const waypoints = new Map(layout.waypoints.map((w) => [w.id, w]));
  const neighbours = new Map<string, { id: string; dist: number }[]>();
  for (const w of layout.waypoints) neighbours.set(w.id, []);
  for (const [a, b] of layout.edges) {
    const from = waypoints.get(a);
    const to = waypoints.get(b);
    if (!from || !to) throw new Error(`Edge ${a}–${b} references an unknown waypoint`);
    const dist = distance(from, to);
    neighbours.get(a)?.push({ id: b, dist });
    neighbours.get(b)?.push({ id: a, dist });
  }
  return { waypoints, neighbours };
}

export function getWaypoint(graph: Graph, id: string): Waypoint {
  const w = graph.waypoints.get(id);
  if (!w) throw new Error(`Unknown waypoint: ${id}`);
  return w;
}

/**
 * Waypoint ids from `from` to `to`, both included. Empty if unreachable.
 * Dijkstra with a linear scan instead of a priority queue: the graph has
 * ~55 nodes, so that is simpler and just as fast.
 */
export function shortestPath(graph: Graph, from: string, to: string): string[] {
  const dist = new Map([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();

  for (;;) {
    let current: string | undefined;
    let best = Infinity;
    for (const [id, d] of dist) {
      if (!done.has(id) && d < best) {
        best = d;
        current = id;
      }
    }
    if (current === undefined) return [];
    if (current === to) break;
    done.add(current);
    for (const n of graph.neighbours.get(current) ?? []) {
      const candidate = best + n.dist;
      if (candidate < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, candidate);
        prev.set(n.id, current);
      }
    }
  }

  const path = [to];
  for (let id = to; id !== from;) {
    const p = prev.get(id);
    if (p === undefined) return [];
    path.unshift(p);
    id = p;
  }
  return path;
}

export function nearestWaypoint(graph: Graph, x: number, y: number, kind?: WaypointKind): Waypoint {
  let best: Waypoint | undefined;
  let bestDist = Infinity;
  for (const w of graph.waypoints.values()) {
    if (kind && w.kind !== kind) continue;
    const d = distance(w, { x, y });
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  if (!best) throw new Error("Graph has no matching waypoints");
  return best;
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
