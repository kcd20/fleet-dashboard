import { describe, expect, it } from "vitest";
import { SIM } from "./config";
import { startFault } from "./robot";
import { createSimulation, getSnapshot, tick } from "./simulation";
import type { Simulation } from "./types";

const T0 = 1_000_000;

/** Runs `count` 100 ms ticks and returns everything they produced. */
function run(sim: Simulation, count: number) {
  const results = [];
  for (let i = 0; i < count; i++) results.push(tick(sim, sim.now + 100));
  return results;
}

/** An Rng that never triggers faults or command rejections. */
const calm = () => 0.5;

function robot(sim: Simulation, index = 0) {
  const r = sim.robots[index];
  if (!r) throw new Error(`no robot ${index}`);
  return r;
}

describe("createSimulation", () => {
  it("creates the requested robots with unique ids and names", () => {
    const sim = createSimulation({ robotCount: 50, seed: 1, now: T0 });
    const snap = getSnapshot(sim);
    expect(snap).toHaveLength(50);
    expect(new Set(snap.map((r) => r.id)).size).toBe(50);
    expect(snap[0]?.name).toBe("R-001");
  });

  it("returns snapshot copies, not live objects", () => {
    const sim = createSimulation({ robotCount: 1, seed: 1, now: T0 });
    const first = getSnapshot(sim)[0];
    if (first) first.x = -999;
    expect(getSnapshot(sim)[0]?.x).not.toBe(-999);
  });

  it("is deterministic for a given seed", () => {
    const a = createSimulation({ robotCount: 20, seed: 42, now: T0 });
    const b = createSimulation({ robotCount: 20, seed: 42, now: T0 });
    run(a, 300);
    run(b, 300);
    expect(getSnapshot(a)).toEqual(getSnapshot(b));
  });
});

describe("alert ids", () => {
  it("stay unique across runs, even with the same seed", () => {
    const ids = [1, 2].map(() => {
      const sim = createSimulation({ robotCount: 1, seed: 1, now: T0 });
      startFault(sim, robot(sim));
      return tick(sim, T0 + 100).alerts[0]?.id;
    });
    expect(ids[0]).toMatch(/^alert-\w+-1$/);
    expect(ids[0]).not.toBe(ids[1]);
  });
});

describe("tick", () => {
  it("moves robots, and keeps them on the waypoint graph", () => {
    const sim = createSimulation({ robotCount: 50, seed: 7, now: T0 });
    const before = getSnapshot(sim);
    run(sim, 100);
    const after = getSnapshot(sim);
    const moved = after.filter((r, i) => r.x !== before[i]?.x || r.y !== before[i]?.y);
    expect(moved.length).toBeGreaterThan(40);

    const segments = sim.layout.edges.map(([a, b]) => [
      sim.graph.waypoints.get(a),
      sim.graph.waypoints.get(b),
    ]);
    for (const r of after) {
      const onEdge = segments.some(([p, q]) => p && q && onSegment(r, p, q));
      expect(onEdge, `${r.name} at (${r.x}, ${r.y})`).toBe(true);
    }
  });

  it("sends only changed fields, plus id and lastSeen", () => {
    const sim = createSimulation({ robotCount: 1, seed: 3, now: T0 });
    sim.rng = calm;
    robot(sim).paused = true;
    run(sim, 20); // let it come to rest
    tick(sim, sim.now + 100); // flush a heartbeat if one happens to be due

    const { updates } = tick(sim, sim.now + 100);
    expect(updates).toEqual([]); // nothing changed, heartbeat not yet due
  });

  it("sends a lastSeen heartbeat about once a second for a robot that isn't changing", () => {
    const sim = createSimulation({ robotCount: 1, seed: 3, now: T0 });
    sim.rng = calm;
    robot(sim).paused = true;
    run(sim, 20);
    const updates = run(sim, 30).flatMap((r) => r.updates);
    expect(updates.length).toBeGreaterThanOrEqual(2);
    expect(updates.length).toBeLessThanOrEqual(4);
    for (const u of updates) expect(Object.keys(u).sort()).toEqual(["id", "lastSeen"]);
  });

  it("resends every robot's full state over a rolling window, so missed deltas heal", () => {
    const sim = createSimulation({ robotCount: 120, seed: 3, now: T0 });
    sim.rng = calm;
    for (const r of sim.robots) r.paused = true;
    run(sim, 20); // come to rest: from here on, plain diffs would carry no status or task

    const refreshed = new Set<string>();
    for (const { updates } of run(sim, SIM.fullRefreshTicks)) {
      for (const u of updates)
        if (u.status !== undefined && u.task !== undefined) refreshed.add(u.id);
    }
    expect(refreshed.size).toBe(120);
  });

  it("sends a low-battery robot to a dock, charges it, then puts it back to work", () => {
    const sim = createSimulation({ robotCount: 1, seed: 5, now: T0 });
    sim.rng = calm;
    const r = robot(sim);
    r.battery = 14;

    const results = run(sim, 600);
    const alerts = results.flatMap((x) => x.alerts);
    expect(alerts[0]).toMatchObject({ level: "warn", robotId: r.state.id });

    const statuses = results.flatMap((x) => x.updates.map((u) => u.status)).filter(Boolean);
    expect(statuses).toContain("charging");
    const chargedAt = statuses.indexOf("charging");
    expect(statuses.slice(chargedAt)).toContain("moving");
    expect(r.state.battery).toBeGreaterThan(90);
  });

  it("never charges more robots at a dock than it has slots", () => {
    const sim = createSimulation({ robotCount: 60, seed: 9, now: T0 });
    expect(sim.slotsPerDock).toBe(2);
    for (const r of sim.robots) r.battery = 16;
    let peak = 0;
    for (let i = 0; i < 1200; i++) {
      tick(sim, sim.now + 100);
      const perDock = new Map<string, number>();
      for (const r of sim.robots) {
        if (r.state.status !== "charging") continue;
        const spot = `${r.x},${r.y}`;
        perDock.set(spot, (perDock.get(spot) ?? 0) + 1);
      }
      for (const n of perDock.values()) peak = Math.max(peak, n);
    }
    expect(peak).toBe(2); // slots get shared, but never overfilled
  });

  it("keeps a 1,000-robot fleet moving", () => {
    const sim = createSimulation({ robotCount: 1000, seed: 1, now: T0 });
    run(sim, 6000); // 10 simulated minutes
    const waiting = sim.robots.filter((r) => r.goal?.kind === "wait-dock").length;
    const moving = sim.robots.filter((r) => r.state.status === "moving").length;
    expect(waiting).toBeLessThan(20);
    expect(moving).toBeGreaterThan(700);
  });

  it("goes silent while offline and reports its status when it comes back", () => {
    const sim = createSimulation({ robotCount: 1, seed: 2, now: T0 });
    sim.rng = calm;
    const r = robot(sim);
    r.fault = "offline";
    r.faultUntil = sim.now + 2000;
    r.state.status = "offline";
    r.sent.status = "offline";

    const during = run(sim, 19).flatMap((x) => x.updates);
    expect(during).toEqual([]);
    const after = run(sim, 2).flatMap((x) => x.updates);
    expect(after[0]?.status).toBeDefined();
    expect(after[0]?.status).not.toBe("offline");
  });
});

function onSegment(
  r: { x: number; y: number },
  p: { x: number; y: number },
  q: { x: number; y: number },
) {
  const eps = 0.02; // positions are rounded to 2 decimals
  const cross = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  if (Math.abs(cross) / len > eps) return false;
  const dot = (r.x - p.x) * (q.x - p.x) + (r.y - p.y) * (q.y - p.y);
  return dot >= -eps * len && dot <= len * len + eps * len;
}
