import type { AlertMessage, RobotState, RobotUpdate } from "@fleet/shared";

export const MAX_ALERTS = 200;

/** Everything collected between two animation frames. */
export interface PendingBatch {
  /** A snapshot replaces all robots; updates then apply on top of it. */
  snapshot: RobotState[] | null;
  /** One merged update per robot, so a busy batch is at most one entry per robot. */
  updates: Map<string, RobotUpdate>;
  alerts: AlertMessage[];
  /** Browser clock minus server clock, from the latest delta. */
  clockOffset: number | null;
}

export interface RobotsSlice {
  robots: Map<string, RobotState>;
  alerts: AlertMessage[];
  clockOffset: number;
}

export function emptyBatch(): PendingBatch {
  return { snapshot: null, updates: new Map(), alerts: [], clockOffset: null };
}

/** Folds a new update into the pending one for the same robot (later fields win). */
export function mergeUpdate(pending: Map<string, RobotUpdate>, update: RobotUpdate): void {
  const existing = pending.get(update.id);
  pending.set(update.id, existing ? { ...existing, ...update } : update);
}

export function robotsFromSnapshot(robots: RobotState[]): Map<string, RobotState> {
  return new Map(robots.map((r) => [r.id, r]));
}

/**
 * Returns a new Map with the updates applied. Only robots that changed get
 * new objects; the rest keep their identity, so memoised list rows for
 * unchanged robots don't re-render. Updates for unknown robots are ignored
 * (they can arrive just before the snapshot that introduces them).
 */
export function applyUpdates(
  robots: Map<string, RobotState>,
  updates: Iterable<RobotUpdate>,
): Map<string, RobotState> {
  let next: Map<string, RobotState> | null = null;
  for (const update of updates) {
    const current = robots.get(update.id);
    if (!current) continue;
    next ??= new Map(robots);
    next.set(update.id, { ...current, ...update });
  }
  return next ?? robots;
}

/** Newest first, capped so a long session doesn't grow without limit. */
export function addAlerts(existing: AlertMessage[], incoming: AlertMessage[]): AlertMessage[] {
  if (incoming.length === 0) return existing;
  return [...incoming.toReversed(), ...existing].slice(0, MAX_ALERTS);
}

/** Applies one frame's batch to the store state. Pure, so it is easy to test. */
export function applyBatch<S extends RobotsSlice>(state: S, batch: PendingBatch): Partial<S> {
  const base = batch.snapshot ? robotsFromSnapshot(batch.snapshot) : state.robots;
  const patch: Partial<RobotsSlice> = {
    robots: applyUpdates(base, batch.updates.values()),
    alerts: addAlerts(state.alerts, batch.alerts),
  };
  if (batch.clockOffset !== null) patch.clockOffset = batch.clockOffset;
  return patch as Partial<S>;
}
