import type { RobotState, RobotStatus } from "@fleet/shared";
import { isStale } from "./stale";

/** Robots per status. Stale robots count as offline: we can't trust their last status. */
export type FleetSummary = Record<RobotStatus, number> & { total: number };

export function summarize(
  robots: Map<string, RobotState>,
  clockOffset: number,
  now: number,
): FleetSummary {
  const summary: FleetSummary = { moving: 0, idle: 0, charging: 0, error: 0, offline: 0, total: 0 };
  for (const robot of robots.values()) {
    summary[isStale(robot, clockOffset, now) ? "offline" : robot.status]++;
    summary.total++;
  }
  return summary;
}

export function sameSummary(a: FleetSummary, b: FleetSummary): boolean {
  return (
    a.total === b.total &&
    a.moving === b.moving &&
    a.idle === b.idle &&
    a.charging === b.charging &&
    a.error === b.error &&
    a.offline === b.offline
  );
}
